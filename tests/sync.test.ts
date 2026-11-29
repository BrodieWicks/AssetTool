import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { syntheticInspection } from "../src/synthetic";
import {
  acknowledgedRecord,
  failedRecord,
  savedRecord,
  type LocalRecord,
  type LocalStore,
} from "../src/storage.types";
import { syncInspection, type SyncTransport } from "../src/sync";
function fixture() {
  const i = syntheticInspection(randomUUID);
  const ev = i.observations[0]!.evidence[0]!;
  ev.synthetic = false;
  ev.originalUri = "file://original";
  ev.aiUri = "file://ai";
  ev.aiPath = `${i.organisationId}/${i.id}/${ev.id}/ai.jpg`;
  let row: LocalRecord = savedRecord(i);
  const store: LocalStore = {
    stageCapture: async () => {},
    pendingCaptures: async () => [],
    completeCapture: async () => {},
    get: async () => row,
    list: async () => [row],
    save: async (d) => {
      row = savedRecord(d, row);
    },
    acknowledge: async (_id, v, r, d) => {
      row = acknowledgedRecord(row, v, r, d);
    },
    fail: async (_id, error) => {
      row = failedRecord(row, error);
    },
    importRemote: async () => {},
  };
  let revision = 0;
  const uploaded = new Set<string>();
  const transport: SyncTransport = {
    save: vi.fn(async (_d, expected) => {
      expect(expected).toBe(revision);
      return ++revision;
    }),
    upload: vi.fn(async (path) => {
      uploaded.add(path);
    }),
    manifest: vi.fn(async () => {}),
  };
  return { i, store, transport, uploaded, row: () => row };
}
it("retains interrupted uploads in the persistent queue, then retries the same evidence paths", async () => {
  const f = fixture();
  const original = f.transport.upload;
  let calls = 0;
  f.transport.upload = vi.fn(async (path, uri, mime) => {
    calls++;
    if (calls === 2) throw new Error("network interrupted");
    return original(path, uri, mime);
  });
  await expect(syncInspection(f.store, f.i.id, f.transport)).rejects.toThrow(
    "interrupted",
  );
  expect(f.row().dirty).toBe(true);
  expect(f.row().attempts).toBe(1);
  expect(f.row().remoteRevision).toBe(1);
  expect(f.row().nextAttemptAt).toBeGreaterThan(Date.now());
  await syncInspection(f.store, f.i.id, f.transport);
  expect(f.row().dirty).toBe(false);
  expect(f.uploaded.size).toBe(2);
  expect(f.row().document.observations[0]?.evidence[0]?.originalUri).toBe(
    "file://original",
  );
});
it("does not lose edits made while synchronising", async () => {
  const f = fixture();
  f.transport.manifest = async () => {
    await f.store.save({ ...f.i, description: "Edited while uploading" });
  };
  await syncInspection(f.store, f.i.id, f.transport);
  expect(f.row().dirty).toBe(true);
  expect(f.row().document.description).toBe("Edited while uploading");
});
it("preserves local evidence on a remote revision conflict", async () => {
  const f = fixture();
  f.transport.save = async () => {
    throw new Error("Sync conflict");
  };
  await expect(syncInspection(f.store, f.i.id, f.transport)).rejects.toThrow(
    "conflict",
  );
  expect(f.row().document).toEqual(f.i);
  expect(f.row().dirty).toBe(true);
});
