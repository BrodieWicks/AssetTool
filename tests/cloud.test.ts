import { afterEach, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import handler from "../api/index";
import { createConfiguredApp } from "../server/runtime";
import { createApp } from "../server/app";
import { defaultSettings } from "../server/config";
import {
  developmentPolicy,
  enforcePolicy,
  environmentPolicy,
  requestDeadline,
} from "../server/policy";
import { Processor } from "../server/processing";
import { MockProvider } from "../server/providers";
import { SqliteStore } from "../server/store";
import { newInspection, newObservation } from "../src/domain";
import { syntheticInspection } from "../src/synthetic";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return { ...actual, mkdirSync: vi.fn(actual.mkdirSync) };
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("checks readiness without provider calls and hides database error details", async () => {
  const inspection = newInspection(randomUUID());
  const store = new SqliteStore(":memory:", defaultSettings);
  const provider = new MockProvider();
  const analyse = vi.spyOn(provider, "analyse");
  const readiness = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const app = await createApp({
    store,
    processor: new Processor(store, () => provider),
    readiness,
    authenticate: async () => ({
      organisationId: inspection.organisationId,
      userId: randomUUID(),
      role: "admin",
    }),
    loadInspection: async () => inspection,
    prepare: async () => ({ photos: [], audio: [] }),
  });
  try {
    expect(
      (await app.inject({ method: "GET", url: "/health" })).statusCode,
    ).toBe(200);
    expect(readiness).not.toHaveBeenCalled();
    const ready = await app.inject({ method: "GET", url: "/ready" });
    expect(ready.statusCode).toBe(200);
    expect(ready.headers["cache-control"]).toBe("no-store");
    readiness.mockRejectedValue(
      new Error("Sensitive connection details must stay private"),
    );
    const failed = await app.inject({ method: "GET", url: "/ready" });
    expect(failed.statusCode).toBe(503);
    expect(failed.json()).toEqual({
      error: "backend_unavailable",
      message: "Backend connectivity check failed.",
    });
    expect(analyse).not.toHaveBeenCalled();
    expect(await store.usage(inspection.organisationId)).toHaveLength(0);
  } finally {
    await app.close();
    store.db.close();
  }
});

it("keeps the configured development budget and requires a deployment opt-in for paid processing", () => {
  vi.stubEnv("AI_ALLOW_PAID_PROCESSING", "false");
  const policy = environmentPolicy();
  expect(policy.paidProcessingEnabled).toBe(false);
  expect(policy.firstPaidTestApproved).toBe(false);
  expect(defaultSettings).toMatchObject({
    organisationBudgetUsd: 2,
    inspectionBudgetUsd: 0.25,
    maxPhotosPerInspection: 3,
    maxAudioSecondsPerInspection: 60,
  });
  const paid = { ...defaultSettings, provider: "openai" as const };
  expect(() => enforcePolicy(paid, policy)).not.toThrow(); // Estimating is free.
  expect(() => enforcePolicy(paid, policy, true)).toThrow(
    "Paid processing is disabled",
  );
  expect(() =>
    enforcePolicy({ ...defaultSettings, organisationBudgetUsd: 3 }, policy),
  ).toThrow("backend testing limits");
  expect(() =>
    enforcePolicy({ ...defaultSettings, maxPhotosPerInspection: 4 }, policy),
  ).toThrow("backend testing limits");
  vi.stubEnv("AI_ALLOW_PAID_PROCESSING", "yes");
  expect(environmentPolicy).toThrow();
});

it("reports only runtime key presence without contacting OpenAI or exposing a credential", async () => {
  vi.stubEnv("SERVER_MODE", "supabase");
  vi.stubEnv("SUPABASE_URL", "https://synthetic-test.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-service-test-key");
  vi.stubEnv("OPENAI_API_KEY", "synthetic-private-openai-test-key");
  vi.stubEnv("AI_ALLOW_PAID_PROCESSING", "true");
  vi.stubEnv("AI_FIRST_PAID_TEST_APPROVED", "false");
  const network = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      expect(String(input)).toMatch(
        /^https:\/\/synthetic-test\.supabase\.co\/rest\/v1\/ai_settings/,
      );
      return new Response("[]", {
        headers: { "Content-Type": "application/json" },
      });
    });
  const app = await createConfiguredApp();
  try {
    const ready = await app.inject({ url: "/ready" });
    expect(ready.statusCode).toBe(200);
    expect(ready.json().ai).toMatchObject({
      openAIKeyConfigured: true,
      liveProcessingEnabled: true,
      firstPaidTestApproved: false,
      limits: {
        organisationBudgetUsd: 2,
        inspectionBudgetUsd: 0.25,
        maxPhotosPerInspection: 3,
        maxAudioSecondsPerInspection: 60,
      },
    });
    expect(ready.body).not.toContain("synthetic-private");
    expect(network).toHaveBeenCalledTimes(1);
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(
      (await app.inject({ url: "/ready" })).json().ai.openAIKeyConfigured,
    ).toBe(false);
  } finally {
    await app.close();
  }
});

it("configures live settings and free estimates while blocking the first paid test before reservations or provider calls", async () => {
  const inspection = newInspection(randomUUID());
  inspection.status = "finished";
  inspection.observations = [newObservation(randomUUID())];
  const settings = {
    ...defaultSettings,
    provider: "openai" as const,
    model: "gpt-6-luna",
    transcriptionModel: "gpt-transcribe",
    reasoningEffort: "none" as const,
    inputUsdPerMillion: 0.125,
    outputUsdPerMillion: 0.5,
    audioUsdPerMinute: 0.0045,
  };
  const store = new SqliteStore(":memory:", settings);
  const provider = new MockProvider();
  const analyse = vi.spyOn(provider, "analyse"),
    transcribe = vi.spyOn(provider, "transcribe");
  const policy = {
    ...developmentPolicy,
    paidProcessingEnabled: true,
    firstPaidTestApproved: false,
  };
  const app = await createApp({
    store,
    processor: new Processor(store, () => provider),
    policy,
    authenticate: async () => ({
      organisationId: inspection.organisationId,
      userId: randomUUID(),
      role: "admin",
    }),
    loadInspection: async () => inspection,
    prepare: async () => ({ photos: [], audio: [] }),
  });
  const payload = {
      organisationId: inspection.organisationId,
      inspectionId: inspection.id,
    },
    headers = { authorization: "Bearer synthetic-session" };
  try {
    expect(
      (
        await app.inject({
          method: "PUT",
          url: `/admin/${inspection.organisationId}/settings`,
          payload: settings,
          headers,
        })
      ).statusCode,
    ).toBe(200);
    const estimate = await app.inject({
      method: "POST",
      url: "/estimate",
      headers,
      payload,
    });
    expect(estimate.statusCode).toBe(200);
    expect(estimate.json()).toMatchObject({
      paidProcessingEnabled: true,
      firstPaidTestApproved: false,
    });
    const response = await app.inject({
      method: "POST",
      url: "/process",
      headers,
      payload: { ...payload, quoteFingerprint: estimate.json().fingerprint },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json().error).toBe("first_paid_test_not_approved");
    expect(await store.usage(inspection.organisationId)).toHaveLength(0);
    expect(analyse).not.toHaveBeenCalled();
    expect(transcribe).not.toHaveBeenCalled();
  } finally {
    await app.close();
    store.db.close();
  }
});

it("blocks paid dispatch and administration that raises deployment ceilings", async () => {
  const inspection = newInspection(randomUUID());
  inspection.status = "finished";
  inspection.observations = [newObservation(randomUUID())];
  const settings = {
    ...defaultSettings,
    provider: "openai" as const,
    model: "configured",
    transcriptionModel: "configured",
    inputUsdPerMillion: 1,
    outputUsdPerMillion: 2,
    audioUsdPerMinute: 0.01,
  };
  const store = new SqliteStore(":memory:", settings);
  const provider = new MockProvider();
  const analyse = vi.spyOn(provider, "analyse");
  const prepare = vi.fn(async () => ({ photos: [], audio: [] }));
  const app = await createApp({
    store,
    processor: new Processor(store, () => provider),
    authenticate: async () => ({
      organisationId: inspection.organisationId,
      userId: randomUUID(),
      role: "admin",
    }),
    loadInspection: async () => inspection,
    prepare,
  });
  const headers = { authorization: "Bearer synthetic-test" };
  const payload = {
    organisationId: inspection.organisationId,
    inspectionId: inspection.id,
  };
  try {
    const quote = (
      await app.inject({ method: "POST", url: "/estimate", headers, payload })
    ).json();
    expect(quote.paidProcessingEnabled).toBe(false);
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/process",
          headers,
          payload: { ...payload, quoteFingerprint: quote.fingerprint },
        })
      ).statusCode,
    ).toBe(403);
    const stub = syntheticInspection(randomUUID).observations[0]!.evidence[0]!;
    inspection.observations[0]!.evidence = Array.from({ length: 11 }, () => ({
      ...stub,
      id: randomUUID(),
      kind: "audio" as const,
      durationSeconds: 1,
    }));
    prepare.mockClear();
    expect(
      (await app.inject({ method: "POST", url: "/estimate", headers, payload }))
        .statusCode,
    ).toBe(429);
    expect(prepare).not.toHaveBeenCalled();
    expect(analyse).not.toHaveBeenCalled();
    expect(await store.usage(inspection.organisationId)).toHaveLength(0);
    expect(
      (
        await app.inject({
          method: "PUT",
          url: `/admin/${inspection.organisationId}/settings`,
          headers,
          payload: { ...defaultSettings, maxAudioSecondsPerInspection: 61 },
        })
      ).statusCode,
    ).toBe(429);
    expect(
      (
        await app.inject({
          method: "PUT",
          url: `/admin/${inspection.organisationId}/settings`,
          headers,
          payload: settings,
        })
      ).statusCode,
    ).toBe(403);
  } finally {
    await app.close();
    store.db.close();
  }
});

it("pauses before another reservation and resumes cached audio without retranscription", async () => {
  let time = 0;
  const deadline = requestDeadline(() => time);
  const inspection = newInspection(randomUUID());
  inspection.status = "finished";
  const observation = newObservation(randomUUID());
  inspection.observations = [observation];
  const store = new SqliteStore(":memory:", defaultSettings);
  const provider = new MockProvider();
  const transcribe = vi
    .spyOn(provider, "transcribe")
    .mockImplementation(async () => {
      time = 90_000;
      return new MockProvider().transcribe();
    });
  const analyse = vi.spyOn(provider, "analyse");
  const processor = new Processor(store, () => provider);
  const evidence = {
    photos: [],
    audio: [
      {
        id: randomUUID(),
        bytes: new Uint8Array([1]),
        mimeType: "audio/mp4",
        seconds: 5,
      },
    ],
  };
  try {
    await expect(
      processor.observation(
        inspection,
        observation,
        evidence,
        defaultSettings,
        () => deadline(true),
      ),
    ).rejects.toThrow("Processing paused");
    expect(await store.usage(inspection.organisationId)).toHaveLength(1);
    expect(analyse).not.toHaveBeenCalled();
    const freshDeadline = requestDeadline(() => time);
    await processor.observation(
      inspection,
      observation,
      evidence,
      defaultSettings,
      () => freshDeadline(true),
    );
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(analyse).toHaveBeenCalledTimes(1);
    expect(await store.usage(inspection.organisationId)).toHaveLength(2);
  } finally {
    store.db.close();
  }
});

it("rejects cloud local-demo mode and serves health/auth through the Node function bridge without filesystem writes", async () => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("SERVER_MODE", "local");
  await expect(createConfiguredApp()).rejects.toThrow("local demo");
  const mkdir = vi.mocked(mkdirSync);
  mkdir.mockClear();
  const server = createServer((request, response) => {
    void handler(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  const url = `http://127.0.0.1:${address.port}`;
  try {
    expect((await fetch(`${url}/health`)).status).toBe(503);
    vi.stubEnv("SERVER_MODE", "supabase");
    vi.stubEnv("SUPABASE_URL", "https://synthetic-test.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-not-a-credential");
    const health = await fetch(`${url}/health`);
    expect(await health.json()).toEqual({
      status: "ok",
      service: "impulse-inspect",
    });
    const unauthenticated = await fetch(`${url}/process`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organisationId: randomUUID(),
        inspectionId: randomUUID(),
      }),
    });
    expect(unauthenticated.status).toBe(401);
    expect(mkdir).not.toHaveBeenCalled();
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
