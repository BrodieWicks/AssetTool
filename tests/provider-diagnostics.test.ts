import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { OpenAIProvider } from "../server/providers";
import { defaultSettings } from "../server/config";
import { createApp } from "../server/app";
import { SqliteStore } from "../server/store";
import { Processor } from "../server/processing";
import {
  emptyUsage,
  mockSuggestion,
  newInspection,
  newObservation,
} from "../src/domain";
import { developmentPolicy } from "../server/policy";

it("records a safe mixed-evidence validation code and retains transcription on explicit regeneration", async () => {
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});
  const store = new SqliteStore(":memory:", settings);
  const i = newInspection(randomUUID());
  i.status = "finished";
  const o = newObservation(randomUUID());
  o.text = "original rough note";
  const photo = randomUUID(),
    audio = randomUUID();
  for (const [id, kind] of [
    [photo, "photo"],
    [audio, "audio"],
  ] as const) {
    o.evidence.push({
      id,
      kind,
      originalUri: "",
      aiUri: null,
      capturedAt: new Date().toISOString(),
      location: null,
      durationSeconds: kind === "audio" ? 1 : 0,
      mimeType: kind === "audio" ? "audio/mp4" : "image/jpeg",
      originalPath: null,
      aiPath: null,
      sha256: "fixture",
      width: 0,
      height: 0,
      synthetic: false,
    });
  }
  i.observations = [o];
  const valid = mockSuggestion(o);
  const analyse = vi
    .fn()
    .mockResolvedValueOnce({
      value: {
        ...valid,
        evidenceChecks: [{ evidenceId: audio, visibility: "clear" }],
      },
      usage: { ...emptyUsage(), estimatedUsd: 0.0001 },
    })
    .mockResolvedValue({
      value: valid,
      usage: { ...emptyUsage(), estimatedUsd: 0.0001 },
    });
  const transcribe = vi
    .fn()
    .mockResolvedValue({
      value: { text: "unverified spoken note" },
      usage: { ...emptyUsage(), audioSeconds: 1, estimatedUsd: 0.0003 },
    });
  const processor = new Processor(store, () => ({
    name: "fixture",
    analyse,
    transcribe,
  }));
  const evidence = {
    photos: [{ id: photo, dataUrl: "fixture" }],
    audio: [
      {
        id: audio,
        bytes: new Uint8Array([1]),
        mimeType: "audio/mp4",
        seconds: 1,
      },
    ],
  };
  try {
    await expect(processor.observation(i, o, evidence)).rejects.toThrow(
      "Processing failed",
    );
    const jobs = await store.usage(i.organisationId);
    expect(jobs.find((j) => j.state === "failed")?.error).toContain(
      "Validation: photo_evidence_mismatch",
    );
    expect(jobs.reduce((sum, j) => sum + j.usage.estimatedUsd, 0)).toBeCloseTo(
      0.0004,
    );
    expect(JSON.stringify(log.mock.calls)).not.toMatch(
      /original rough note|unverified spoken note/,
    );
    o.generation++;
    expect((await processor.observation(i, o, evidence)).suggestion).toEqual(
      valid,
    );
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(analyse).toHaveBeenCalledTimes(2);
    expect(
      (await store.usage(i.organisationId)).reduce(
        (sum, j) => sum + j.usage.estimatedUsd,
        0,
      ),
    ).toBeCloseTo(0.0005);
  } finally {
    store.db.close();
    log.mockRestore();
  }
});

const settings = {
  ...defaultSettings,
  provider: "openai" as const,
  model: "configured-model",
  transcriptionModel: "configured-audio",
  inputUsdPerMillion: 0.125,
  outputUsdPerMillion: 0.5,
  audioUsdPerMinute: 0.0045,
};

it("checks model metadata without inference and redacts uncontrolled provider errors", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(
    new Response(
      JSON.stringify({
        error: {
          code: "private-secret-in-code",
          type: "private-type",
          message: "private-key-and-evidence",
        },
      }),
      { status: 401, headers: { "x-request-id": "private credential" } },
    ),
  );
  // Return a fresh response for each body read.
  request.mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "private-secret-in-code",
            message: "private-key-and-evidence",
          },
        }),
        { status: 401, headers: { "x-request-id": "private credential" } },
      ),
  );
  const result = await new OpenAIProvider("test-secret", request).checkModels(
    settings,
  );
  expect(result.inferenceRequests).toBe(0);
  expect(result.models).toHaveLength(2);
  expect(JSON.stringify(result)).not.toContain("private");
  expect(result.models[0]).toMatchObject({
    available: false,
    status: 401,
    code: "unclassified",
    requestId: null,
  });
  for (const [url, init] of request.mock.calls) {
    expect(String(url)).toMatch(/\/v1\/models\//);
    expect(init?.body).toBeUndefined();
    expect(init?.method).toBeUndefined();
  }
});

it("retains reservation and safe diagnostic for rejected paid requests, without retry", async () => {
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});
  const request = vi.fn<typeof fetch>().mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "invalid_json_schema",
            message: "private inspection text",
          },
        }),
        { status: 400, headers: { "x-request-id": "req_test123" } },
      ),
  );
  const provider = new OpenAIProvider("test-secret", request);
  const store = new SqliteStore(":memory:", settings);
  const i = newInspection(randomUUID());
  i.status = "finished";
  const o = newObservation(randomUUID());
  o.text = "paint flaking";
  i.observations = [o];
  const processor = new Processor(store, () => provider);
  try {
    await expect(
      processor.observation(i, o, { photos: [], audio: [] }),
    ).rejects.toThrow("outcome unknown");
    await expect(
      processor.observation(i, o, { photos: [], audio: [] }),
    ).rejects.toThrow("reconcile");
    expect(request).toHaveBeenCalledTimes(1);
    const jobs = await store.usage(i.organisationId);
    expect(jobs[0]).toMatchObject({
      state: "uncertain",
      error: expect.stringContaining(
        "HTTP 400; invalid_json_schema; request req_test123",
      ),
    });
    expect(jobs[0]!.reservedUsd).toBeGreaterThan(0);
    expect(JSON.stringify(jobs) + JSON.stringify(log.mock.calls)).not.toMatch(
      /private inspection|test-secret/,
    );
  } finally {
    store.db.close();
    log.mockRestore();
  }
});

it("requires administrator membership for explicit provider diagnostics", async () => {
  const store = new SqliteStore(":memory:", settings);
  const check = vi.fn(async () => ({ inferenceRequests: 0 }));
  let role: "admin" | "inspector" = "inspector";
  const org = randomUUID();
  const app = await createApp({
    store,
    processor: new Processor(store, () => new OpenAIProvider("test")),
    policy: developmentPolicy,
    providerCheck: check,
    authenticate: async () => ({
      organisationId: org,
      userId: randomUUID(),
      role,
    }),
    loadInspection: async () => newInspection(randomUUID(), org),
    prepare: async () => ({ photos: [], audio: [] }),
  });
  try {
    const url = `/admin/${org}/provider-check`;
    expect((await app.inject({ method: "POST", url })).statusCode).toBe(401);
    expect(
      (
        await app.inject({
          method: "POST",
          url,
          headers: { authorization: "Bearer test" },
        })
      ).statusCode,
    ).toBe(403);
    expect(check).not.toHaveBeenCalled();
    role = "admin";
    expect(
      (
        await app.inject({
          method: "POST",
          url,
          headers: { authorization: "Bearer test" },
        })
      ).json(),
    ).toEqual({ inferenceRequests: 0 });
    expect(check).toHaveBeenCalledTimes(1);
    expect(await store.usage(org)).toHaveLength(0);
  } finally {
    await app.close();
    store.db.close();
  }
});
