import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app";
import { SqliteStore, ProcessingError } from "../server/store";
import { defaultSettings } from "../server/config";
import { Processor } from "../server/processing";
import { MockProvider } from "../server/providers";
import { syntheticInspection } from "../src/synthetic";
it("allows only explicitly configured development web origins", async () => {
  const previous = process.env.ALLOWED_ORIGIN;
  process.env.ALLOWED_ORIGIN = "http://localhost:8082, http://localhost:8083";
  const store = new SqliteStore(":memory:", defaultSettings);
  const app = await createApp({
    store,
    processor: new Processor(store, () => new MockProvider()),
    authenticate: async () => {
      throw Error("unused");
    },
    loadInspection: async () => {
      throw Error("unused");
    },
    prepare: async () => ({ photos: [], audio: [] }),
  });
  try {
    for (const origin of ["http://localhost:8082", "http://localhost:8083"])
      expect(
        (await app.inject({ url: "/health", headers: { origin } })).headers[
          "access-control-allow-origin"
        ],
      ).toBe(origin);
    expect(
      (
        await app.inject({
          url: "/health",
          headers: { origin: "https://unapproved.invalid" },
        })
      ).headers["access-control-allow-origin"],
    ).toBeUndefined();
  } finally {
    if (previous === undefined) delete process.env.ALLOWED_ORIGIN;
    else process.env.ALLOWED_ORIGIN = previous;
    await app.close();
  }
});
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
