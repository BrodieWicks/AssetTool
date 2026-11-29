import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app";
import { SqliteStore, ProcessingError } from "../server/store";
import { defaultSettings } from "../server/config";
import { Processor } from "../server/processing";
import { MockProvider } from "../server/providers";
import { syntheticInspection } from "../src/synthetic";
it("requires authentication, rejects foreign organisations and restricts administration", async () => {
  const i = syntheticInspection(randomUUID);
  i.status = "finished";
  const store = new SqliteStore(":memory:", defaultSettings);
  const app = await createApp({
    store,
    processor: new Processor(store, () => new MockProvider()),
    authenticate: async (token, org) => {
      if (token === "invalid")
        throw new ProcessingError("unauthenticated", "Bad session", 401);
      return {
        organisationId: i.organisationId,
        userId: randomUUID(),
        role: "inspector",
      };
    },
    loadInspection: async () => i,
    prepare: async () => ({ photos: [], audio: [] }),
  });
  const payload = { organisationId: i.organisationId, inspectionId: i.id };
  expect(
    (await app.inject({ method: "POST", url: "/process", payload })).statusCode,
  ).toBe(401);
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/process",
        payload: { ...payload, organisationId: randomUUID() },
        headers: { authorization: "Bearer valid" },
      })
    ).statusCode,
  ).toBe(403);
  expect(
    (
      await app.inject({
        method: "GET",
        url: `/admin/${i.organisationId}/usage`,
        headers: { authorization: "Bearer valid" },
      })
    ).statusCode,
  ).toBe(403);
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/process",
        payload,
        headers: { authorization: "Bearer valid" },
      })
    ).json().results,
  ).toHaveLength(1);
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/process",
        payload: { ...payload, apiKey: "forbidden" },
        headers: { authorization: "Bearer valid" },
      })
    ).statusCode,
  ).toBe(400);
  await app.close();
  store.db.close();
});
