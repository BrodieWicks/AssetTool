import { afterEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultSettings, type Settings } from "../server/config";
import { SqliteStore } from "../server/store";
import { Processor } from "../server/processing";
import {
  MockProvider,
  OpenAIProvider,
  ProviderFailure,
  type AIProvider,
} from "../server/providers";
import { emptyUsage, mockSuggestion, newObservation } from "../src/domain";
import { syntheticInspection } from "../src/synthetic";

const stores: SqliteStore[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.db.close();
});
function fixture(
  settings: Partial<Settings> = {},
  provider?: AIProvider,
  path = ":memory:",
) {
  const store = new SqliteStore(path, { ...defaultSettings, ...settings });
  stores.push(store);
  const i = syntheticInspection(randomUUID);
  i.status = "finished";
  const o = i.observations[0]!;
  const mock = provider || new MockProvider();
  const spy = vi.spyOn(mock, "analyse");
  const processor = new Processor(store, () => mock);
  return {
    store,
    i,
    o,
    mock,
    spy,
    processor,
    run: () => processor.observation(i, o, { photos: [], audio: [] }),
  };
}
describe("explicit, idempotent processing and usage", () => {
  it("does not call a provider when an inspection is still capturing", async () => {
    const f = fixture();
    f.i.status = "capturing";
    await expect(f.run()).rejects.toThrow("Finish");
    expect(f.spy).not.toHaveBeenCalled();
  });
  it("returns cached results for repeated requests without additional operations", async () => {
    const f = fixture();
    expect((await f.run()).cached).toBe(false);
    expect((await f.run()).cached).toBe(true);
    expect(f.spy).toHaveBeenCalledTimes(1);
    expect(await f.store.usage(f.i.organisationId)).toHaveLength(1);
  });
  it("concurrent duplicates dispatch exactly once", async () => {
    const f = fixture();
    await Promise.allSettled([f.run(), f.run(), f.run()]);
    expect(f.spy).toHaveBeenCalledTimes(1);
  });
  it("invalidates analysis cache when configured reasoning effort changes", async () => {
    const f = fixture();
    await f.run();
    await f.store.setSettings(f.i.organisationId, {
      ...defaultSettings,
      reasoningEffort: "none",
    });
    await f.run();
    await f.run();
    expect(f.spy).toHaveBeenCalledTimes(2);
  });
  it("deduplication persists across process restarts", async () => {
    const dir = mkdtempSync(join(tmpdir(), "impulse-"));
    const path = join(dir, "jobs.db");
    const f = fixture({}, undefined, path);
    await f.run();
    f.store.db.close();
    stores.splice(stores.indexOf(f.store), 1);
    const next = new SqliteStore(path, defaultSettings);
    stores.push(next);
    const provider = new MockProvider();
    const spy = vi.spyOn(provider, "analyse");
    const result = await new Processor(next, () => provider).observation(
      f.i,
      f.o,
      { photos: [], audio: [] },
    );
    expect(result.cached).toBe(true);
    expect(spy).not.toHaveBeenCalled();
    next.db.close();
    stores.splice(stores.indexOf(next), 1);
    rmSync(dir, { recursive: true });
  });
  it("records billed usage on invalid schema responses and prevents silent retries", async () => {
    const provider: AIProvider = {
      name: "test",
      analyse: async () => ({
        value: { invented: "unsafe" },
        usage: {
          inputTokens: 100,
          outputTokens: 40,
          audioSeconds: 0,
          estimatedUsd: 0.004,
        },
      }),
      transcribe: new MockProvider().transcribe,
    };
    const f = fixture({}, provider);
    await expect(f.run()).rejects.toThrow("Processing failed");
    await expect(f.run()).rejects.toThrow("no automatic retry");
    expect(f.spy).toHaveBeenCalledTimes(1);
    expect(
      (await f.store.usage(f.i.organisationId))[0]?.usage.estimatedUsd,
    ).toBe(0.004);
  });
  it("rejects structurally valid fabricated observations", async () => {
    const f = fixture();
    f.spy.mockResolvedValue({
      value: {
        ...mockSuggestion(f.o),
        sourceQuote: "A crack measuring 23 mm is present.",
      },
      usage: emptyUsage(),
    });
    await expect(f.run()).rejects.toThrow("Processing failed");
  });
  it("rejects foreign or missing evidence references", async () => {
    const f = fixture();
    f.spy.mockResolvedValue({
      value: {
        ...mockSuggestion(f.o),
        evidenceChecks: [{ evidenceId: randomUUID(), visibility: "clear" }],
      },
      usage: emptyUsage(),
    });
    await expect(f.run()).rejects.toThrow("Processing failed");
  });
  it("holds an uncertain charge and blocks new generations after a network interruption", async () => {
    const f = fixture();
    f.spy.mockRejectedValue(new ProviderFailure("timeout", emptyUsage(), true));
    await expect(f.run()).rejects.toThrow("outcome unknown");
    f.o.generation++;
    await expect(f.run()).rejects.toThrow("Reconcile");
    expect(f.spy).toHaveBeenCalledTimes(1);
    expect((await f.store.usage(f.i.organisationId))[0]?.state).toBe(
      "uncertain",
    );
  });
  it("enforces operation limits before dispatch", async () => {
    const f = fixture({ maxOperationsPerInspection: 0 });
    await expect(f.run()).rejects.toThrow("allowance exceeded");
    expect(f.spy).not.toHaveBeenCalled();
  });
  it("enforces inspection media limits before dispatch", async () => {
    const f = fixture({ maxPhotosPerInspection: 0 });
    await expect(f.run()).rejects.toThrow("media allowance");
    expect(f.spy).not.toHaveBeenCalled();
  });
  it("enforces the total inspection audio duration before dispatch", async () => {
    const f = fixture({ maxAudioSecondsPerInspection: 2 });
    f.o.evidence[0]!.durationSeconds = 3;
    await expect(f.run()).rejects.toThrow("media allowance");
    expect(f.spy).not.toHaveBeenCalled();
  });
  it("enforces spending limits using an advance reservation", async () => {
    const f = fixture({
      provider: "openai",
      model: "configured-model",
      transcriptionModel: "configured-transcriber",
      inputUsdPerMillion: 1,
      outputUsdPerMillion: 2,
      audioUsdPerMinute: 0.01,
      inspectionBudgetUsd: 0.000001,
    });
    await expect(f.run()).rejects.toThrow("Spending limit");
    expect(f.spy).not.toHaveBeenCalled();
  });
  it("serialises org-wide reservations across inspections", async () => {
    const f = fixture({ organisationBudgetUsd: 0.1, inspectionBudgetUsd: 1 });
    const results = await Promise.allSettled([
      f.store.reserve("a", f.i.organisationId, randomUUID(), 0.08),
      f.store.reserve("b", f.i.organisationId, randomUUID(), 0.08),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
  it("regenerates one observation while reusing unchanged audio and other observation caches", async () => {
    const f = fixture();
    const second = newObservation(randomUUID());
    f.i.observations.push(second);
    const audio = {
      id: randomUUID(),
      bytes: new Uint8Array([1, 2, 3]),
      mimeType: "audio/mp4",
      seconds: 10,
    };
    const transcribe = vi.spyOn(f.mock, "transcribe");
    await f.processor.observation(f.i, f.o, { photos: [], audio: [audio] });
    await f.processor.observation(f.i, second, { photos: [], audio: [] });
    f.o.generation++;
    await f.processor.observation(f.i, f.o, { photos: [], audio: [audio] });
    await f.processor.observation(f.i, second, { photos: [], audio: [] });
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(f.spy).toHaveBeenCalledTimes(3);
  });
});
it("requires an explicit generation to retry failed audio, then reuses the successful retry", async () => {
  const f = fixture();
  const audio = {
    id: randomUUID(),
    bytes: new Uint8Array([4, 5]),
    mimeType: "audio/mp4",
    seconds: 4,
  };
  const transcribe = vi.spyOn(f.mock, "transcribe");
  transcribe.mockRejectedValueOnce(
    new ProviderFailure("invalid transcription", emptyUsage(), false),
  );
  await expect(
    f.processor.observation(f.i, f.o, { photos: [], audio: [audio] }),
  ).rejects.toThrow("Processing failed");
  await expect(
    f.processor.observation(f.i, f.o, { photos: [], audio: [audio] }),
  ).rejects.toThrow("no automatic retry");
  expect(transcribe).toHaveBeenCalledTimes(1);
  f.o.generation++;
  await f.processor.observation(f.i, f.o, { photos: [], audio: [audio] });
  expect(transcribe).toHaveBeenCalledTimes(2);
  f.o.generation++;
  await f.processor.observation(f.i, f.o, { photos: [], audio: [audio] });
  expect(transcribe).toHaveBeenCalledTimes(2);
});

describe("OpenAI adapter contract without network expenditure", () => {
  const settings = {
    ...defaultSettings,
    provider: "openai" as const,
    model: "configured-model",
    transcriptionModel: "configured-transcriber",
    inputUsdPerMillion: 1,
    outputUsdPerMillion: 2,
    audioUsdPerMinute: 0.01,
  };
  it("uses strict JSON output, low detail photos, output limits, no API-side storage", async () => {
    const o = newObservation(randomUUID());
    o.text = "Inspector supplied text.";
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: "completed",
          output: [
            {
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify(mockSuggestion(o)),
                },
              ],
            },
          ],
          usage: { input_tokens: 100, output_tokens: 50 },
        }),
      ),
    );
    const result = await new OpenAIProvider("test-key", request).analyse(
      o,
      [{ id: randomUUID(), dataUrl: "data:image/jpeg;base64,AA==" }],
      { ...settings, reasoningEffort: "none" },
    );
    const body = JSON.parse(String(request.mock.calls[0]?.[1]?.body));
    expect(body.store).toBe(false);
    expect(body.reasoning).toEqual({ effort: "none" });
    expect(body.text.format.strict).toBe(true);
    expect(body.max_output_tokens).toBe(settings.maxOutputTokens);
    expect(body.input[0].content.at(-1).detail).toBe("low");
    expect(result.usage.estimatedUsd).toBe(0.0002);
  });
  it.each([429, 500, 401])(
    "handles HTTP %s without retrying",
    async (status) => {
      const request = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("{}", { status }));
      await expect(
        new OpenAIProvider("test", request).analyse(
          newObservation(randomUUID()),
          [],
          settings,
        ),
      ).rejects.toMatchObject({ uncertain: true });
      expect(request).toHaveBeenCalledTimes(1);
    },
  );
  it("retains valid usage for truncated or refused output", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: "incomplete",
          usage: { input_tokens: 2, output_tokens: 3 },
        }),
      ),
    );
    await expect(
      new OpenAIProvider("test", request).analyse(
        newObservation(randomUUID()),
        [],
        settings,
      ),
    ).rejects.toMatchObject({ usage: { inputTokens: 2, outputTokens: 3 } });
  });
  it("does not retry a dropped HTTP connection", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error("connection lost"));
    await expect(
      new OpenAIProvider("test", request).analyse(
        newObservation(randomUUID()),
        [],
        settings,
      ),
    ).rejects.toMatchObject({ uncertain: true });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("holds the reservation when a successful response omits usage", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ status: "completed", output: [] })),
      );
    await expect(
      new OpenAIProvider("test", request).analyse(
        newObservation(randomUUID()),
        [],
        settings,
      ),
    ).rejects.toMatchObject({ uncertain: true });
  });
  it("records audio seconds and sends transcription only when requested", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          text: "Synthetic speech",
          usage: { input_tokens: 12, output_tokens: 4 },
        }),
      ),
    );
    const result = await new OpenAIProvider("test", request).transcribe(
      {
        id: randomUUID(),
        bytes: new Uint8Array([1, 2]),
        mimeType: "audio/mp4",
        seconds: 30,
      },
      settings,
    );
    expect(result.usage.audioSeconds).toBe(30);
    expect(result.usage.estimatedUsd).toBe(0.005);
    const form = request.mock.calls[0]![1]!.body as FormData;
    expect(form.get("model")).toBe(settings.transcriptionModel);
    expect(form.get("file")).toBeInstanceOf(Blob);
  });
});
