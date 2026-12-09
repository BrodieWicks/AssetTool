import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { randomUUID, createHash } from "node:crypto";
const sqlite = vi.hoisted(() => ({ folder: "", handles: [] as any[] }));
vi.mock("expo-sqlite", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { join } = await import("node:path");
  return {
    openDatabaseAsync: async (name: string) => {
      const db = new DatabaseSync(join(sqlite.folder, name));
      sqlite.handles.push(db);
      const wrapper: any = {
        execAsync: async (sql: string) => db.exec(sql),
        runAsync: async (sql: string, ...p: any[]) => db.prepare(sql).run(...p),
        getFirstAsync: async (sql: string, ...p: any[]) =>
          db.prepare(sql).get(...p),
        getAllAsync: async (sql: string, ...p: any[]) =>
          db.prepare(sql).all(...p),
      };
      wrapper.withExclusiveTransactionAsync = async (fn: any) => {
        db.exec("BEGIN IMMEDIATE");
        try {
          await fn(wrapper);
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
      };
      return wrapper;
    },
  };
});
import { openLocalStore } from "../src/storage";
import { newInspection, newObservation, type Evidence } from "../src/domain";
import { persistPhoto, recoverPhotos, type PhotoIO } from "../src/photoCapture";
import { prepareInspection } from "../src/preparation";
import { auditReportHtml as reportHtml } from "../src/report";
beforeEach(() => {
  sqlite.folder = mkdtempSync(join(tmpdir(), "impulse-capture-"));
});
afterEach(() => {
  for (const db of sqlite.handles.splice(0)) db.close();
  if (!resolve(sqlite.folder).startsWith(resolve(tmpdir()) + sep))
    throw Error("Invalid test cleanup path");
  rmSync(sqlite.folder, { recursive: true });
});
async function fixture() {
  const store = await openLocalStore("test");
  const i = newInspection(randomUUID());
  const o = newObservation(randomUUID());
  await store.save(i);
  const ev: Evidence = {
    id: randomUUID(),
    kind: "photo",
    originalUri: "",
    aiUri: null,
    capturedAt: i.createdAt,
    location: null,
    durationSeconds: 0,
    mimeType: "image/jpeg",
    originalPath: null,
    aiPath: null,
    sha256: "",
    width: 2000,
    height: 1000,
    synthetic: false,
  };
  ev.originalUri = "evidence://" + ev.id + ".jpg";
  const files = new Map<string, Uint8Array>([
    ["camera", new Uint8Array([255, 216, 1, 255, 217])],
  ]);
  const io: PhotoIO = {
    retain: async (source, id) => {
      const bytes = files.get(source);
      if (!bytes) throw Error("Missing source");
      const uri = "evidence://" + id + ".jpg";
      files.set(uri, bytes);
      return uri;
    },
    read: async (uri) => {
      const b = files.get(uri);
      if (!b) throw Error("Missing source");
      return b;
    },
    hash: async (b) => createHash("sha256").update(b).digest("hex"),
    validate: async (uri) => {
      if (!files.get(uri)?.length) throw Error("Missing source");
    },
  };
  return {
    store,
    i,
    o,
    files,
    io,
    intent: {
      id: ev.id,
      inspectionId: i.id,
      observation: o,
      evidence: ev,
      sourceUri: "camera",
    },
  };
}
it("captures the original without ever requiring compression, then recovers pending derivatives from SQLite after restart", async () => {
  const f = await fixture();
  await persistPhoto(f.intent, f.store, f.io);
  expect(
    (await f.store.get(f.i.id))!.document.observations[0]!.evidence[0]!
      .preparation,
  ).toBe("pending");
  const reopened = await openLocalStore("test");
  const resize = vi
    .fn()
    .mockRejectedValueOnce(Error("compression interrupted"))
    .mockResolvedValue("ai");
  let result = await prepareInspection(reopened, f.i.id, resize);
  expect(result.failures).toHaveLength(1);
  expect(result.document.observations[0]!.evidence).toHaveLength(1);
  result = await prepareInspection(reopened, f.i.id, resize);
  expect(result.failures).toEqual([]);
  expect(result.document.observations[0]!.evidence[0]!.preparation).toBe(
    "ready",
  );
  expect(result.document.observations[0]!.evidence[0]!.originalUri).toBe(
    f.intent.evidence.originalUri,
  );
});
it("recovers a copied original after interruption before recording attachment, using the same evidence ID", async () => {
  const f = await fixture();
  const save = f.store.save;
  f.store.save = async () => {
    throw Error("database interrupted");
  };
  await expect(persistPhoto(f.intent, f.store, f.io)).rejects.toThrow(
    "database interrupted",
  );
  expect(await f.store.pendingCaptures()).toHaveLength(1);
  f.files.delete("camera");
  const reopened = await openLocalStore("test");
  expect(await recoverPhotos(reopened, f.io)).toEqual([]);
  expect(
    (await reopened.get(f.i.id))!.document.observations[0]!.evidence,
  ).toHaveLength(1);
  expect(await reopened.pendingCaptures()).toHaveLength(0);
  f.store.save = save;
});
it("does not duplicate evidence when journal completion is interrupted after commit", async () => {
  const f = await fixture();
  f.store.completeCapture = async () => {
    throw Error("ack interrupted");
  };
  await expect(persistPhoto(f.intent, f.store, f.io)).rejects.toThrow(
    "ack interrupted",
  );
  const reopened = await openLocalStore("test");
  await recoverPhotos(reopened, f.io);
  await persistPhoto(f.intent, reopened, f.io);
  expect((await reopened.get(f.i.id))!.document.observations).toHaveLength(1);
  expect(
    (await reopened.get(f.i.id))!.document.observations[0]!.evidence,
  ).toHaveLength(1);
});
it("keeps a missing original capture recoverable and exports evidence references while derivatives are pending", async () => {
  const f = await fixture();
  f.files.delete("camera");
  await expect(persistPhoto(f.intent, f.store, f.io)).rejects.toThrow(
    "Missing",
  );
  expect(await recoverPhotos(f.store, f.io)).toEqual([f.intent.id]);
  f.files.set("camera", new Uint8Array([255, 216, 1]));
  await recoverPhotos(f.store, f.io);
  const doc = (await f.store.get(f.i.id))!.document;
  expect(reportHtml(doc)).toContain(f.intent.id);
  expect(reportHtml(doc)).toContain("preview unavailable");
});

it("retains a completed original manifest when an attachment is detached, without treating it as pending recovery", async () => {
  const f = await fixture();
  const doc = await persistPhoto(f.intent, f.store, f.io);
  await f.store.save({ ...doc, observations: [] });
  expect(await f.store.pendingCaptures()).toHaveLength(0);
  const rows = sqlite.handles[0]
    .prepare("SELECT value FROM capture_intents")
    .all();
  const manifest = JSON.parse(rows[0].value);
  expect(manifest.completed).toBe(true);
  expect(manifest.evidence.id).toBe(f.intent.id);
  expect(manifest.evidence.originalUri).toBe(f.intent.evidence.originalUri);
  expect(manifest.evidence.sha256).toHaveLength(64);
  expect(manifest.sourceUri).toBe("");
});
