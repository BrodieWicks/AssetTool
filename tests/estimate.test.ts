import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app";
import { SqliteStore } from "../server/store";
import { defaultSettings } from "../server/config";
import { Processor } from "../server/processing";
import { MockProvider } from "../server/providers";
import { developmentPolicy } from "../server/policy";
import {
  newInspection,
  newObservation,
  mockSuggestion,
  emptyUsage,
  validateSuggestion,
} from "../src/domain";
it("estimates without dispatch, requires current paid confirmation, caches results and rejects stale quotes", async () => {
  const i = newInspection(randomUUID());
  i.status = "finished";
  i.observations = [newObservation(randomUUID())];
  i.observations[0]!.text = "Inspector saw paint discolouration.";
  const settings = {
    ...defaultSettings,
    provider: "openai" as const,
    model: "configured-model",
    transcriptionModel: "configured-transcriber",
    inputUsdPerMillion: 1,
    outputUsdPerMillion: 2,
    audioUsdPerMinute: 0.01,
  };
  const store = new SqliteStore(":memory:", settings);
  const provider = new MockProvider();
  const analyse = vi.spyOn(provider, "analyse");
  const app = await createApp({
    store,
    processor: new Processor(store, () => provider),
    policy: {
      ...developmentPolicy,
      paidProcessingEnabled: true,
      firstPaidTestApproved: true,
    },
    authenticate: async () => ({
      organisationId: i.organisationId,
      userId: randomUUID(),
      role: "inspector",
    }),
    loadInspection: async () => i,
    prepare: async () => ({ photos: [], audio: [] }),
  });
  try {
    const payload = { organisationId: i.organisationId, inspectionId: i.id };
    const headers = { authorization: "Bearer test" };
    const quote = (
      await app.inject({ method: "POST", url: "/estimate", payload, headers })
    ).json();
    expect(quote.estimatedUsd).toBeGreaterThan(0);
    expect(analyse).not.toHaveBeenCalled();
    expect(await store.usage(i.organisationId)).toHaveLength(0);
    expect(
      (await app.inject({ method: "POST", url: "/process", payload, headers }))
        .statusCode,
    ).toBe(409);
    const allowed = await app.inject({
      method: "POST",
      url: "/process",
      payload: { ...payload, quoteFingerprint: quote.fingerprint },
      headers,
    });
    expect(allowed.json().results).toHaveLength(1);
    expect(analyse).toHaveBeenCalledTimes(1);
    const cached = (
      await app.inject({ method: "POST", url: "/estimate", payload, headers })
    ).json();
    expect(cached.estimatedUsd).toBe(0);
    expect(cached.cachedOperations).toBe(1);
    i.observations[0]!.text = "Changed notes";
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/process",
          payload: { ...payload, quoteFingerprint: quote.fingerprint },
          headers,
        })
      ).statusCode,
    ).toBe(409);
    expect(analyse).toHaveBeenCalledTimes(1);
    await store.setSettings(i.organisationId, {
      ...settings,
      inspectionBudgetUsd: 0,
    });
    const blocked = (
      await app.inject({ method: "POST", url: "/estimate", payload, headers })
    ).json();
    expect(blocked.allowanceExceeded).toBe(true);
  } finally {
    await app.close();
    store.db.close();
  }
});
it("accepts evidence-linked professional drafts while rejecting unsupported references, dimensions and conclusions", () => {
  const o = newObservation(randomUUID());
  o.text = "paint discolouration on housing";
  const draft = {
    ...mockSuggestion(o),
    professionalDescription:
      "The inspector noted discolouration of the housing finish.",
    executiveSummary: "Surface appearance requires inspector review.",
    likelyAssetType: "Pump (unverified)",
    followUpActions: ["Review the original photograph."],
  };
  expect(validateSuggestion(draft, o).professionalDescription).toContain(
    "discolouration",
  );
  expect(() =>
    validateSuggestion(
      { ...draft, professionalDescription: "The opening measures 42 mm." },
      o,
    ),
  ).toThrow("measurement");
  expect(() =>
    validateSuggestion(
      { ...draft, professionalDescription: "The tenant is liable." },
      o,
    ),
  ).toThrow("liability");
  expect(() =>
    validateSuggestion({ ...draft, supportingEvidenceIds: [randomUUID()] }, o),
  ).toThrow("references");
  expect(draft.sourceQuote).toBe(o.text);
});
