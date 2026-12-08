import { expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { newObservation, type Inspection } from "../src/domain";
import { syntheticInspection } from "../src/synthetic";
import { importLocalInspection, type ImportIO } from "../src/localImport";
import { cloudDocument, syncInspection, type SyncTransport } from "../src/sync";
import { pullInspections } from "../src/pullInspections";
import { auditReportHtml as reportHtml } from "../src/report";
import {
  acknowledgedRecord,
  failedRecord,
  savedRecord,
  type CaptureIntent,
  type LocalRecord,
  type LocalStore,
} from "../src/storage.types";

const hash = async (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
function memory() {
  const rows = new Map<string, LocalRecord>();
  const pending: CaptureIntent[] = [];
  const store: LocalStore = {
    list: async () => [...rows.values()],
    get: async (id) => rows.get(id),
    save: async (d) => {
      rows.set(
        d.id,
        savedRecord(JSON.parse(JSON.stringify(d)), rows.get(d.id)),
      );
    },
    acknowledge: async (id, v, r, d) => {
      rows.set(id, acknowledgedRecord(rows.get(id)!, v, r, d));
    },
    fail: async (id, e) => {
      rows.set(id, failedRecord(rows.get(id)!, e));
    },
    importRemote: async (d, r) => {
      if (!rows.get(d.id)?.dirty)
        rows.set(d.id, {
          document: d,
          remoteRevision: r,
          localVersion: 0,
          dirty: false,
          attempts: 0,
          nextAttemptAt: 0,
          error: null,
        });
    },
    stageCapture: async (p) => {
      pending.push(p);
    },
    pendingCaptures: async () => pending,
    completeCapture: async () => {},
  };
  return store;
}
async function fixture() {
  const source = memory(),
    target = memory();
  const org = randomUUID();
  const d = syntheticInspection(randomUUID);
  d.synthetic = false;
  const files = new Map<string, Uint8Array>();
  const o = d.observations[0]!;
  const photo = o.evidence[0]!;
  photo.synthetic = false;
  photo.originalUri = "evidence://original.jpg";
  photo.sha256 = await hash(new Uint8Array([255, 216, 1, 2]));
  photo.aiUri = "evidence://derivative.jpg";
  photo.originalPath = "legacy/path";
  photo.aiPath = "legacy/ai";
  files.set(photo.originalUri, new Uint8Array([255, 216, 1, 2]));
  const audio = {
    ...photo,
    id: randomUUID(),
    kind: "audio" as const,
    originalUri: "evidence://original.m4a",
    mimeType: "audio/mp4",
    durationSeconds: 4.2,
    aiUri: null,
    sha256: await hash(new Uint8Array([1, 2, 3, 4])),
  };
  o.evidence.push(audio);
  files.set(audio.originalUri, new Uint8Array([1, 2, 3, 4]));
  o.suggestion = {
    category: "general",
    sourceQuote: o.text,
    evidenceChecks: [{ evidenceId: photo.id, visibility: "not-assessed" }],
    supportingEvidenceIds: [photo.id],
    reviewRequired: true,
  };
  await source.save(d);
  const io: ImportIO = {
    read: async (uri) => {
      const b = files.get(uri);
      if (!b) throw Error("missing file");
      return b;
    },
    hash,
    remote: async () => null,
  };
  return { source, target, org, d, files, io };
}
it("copies a selected inspection with photo/audio integrity and provenance, without changing source bytes or records", async () => {
  const f = await fixture();
  const before = JSON.stringify(await f.source.list());
  const result = await importLocalInspection(
    f.source,
    f.target,
    f.d.id,
    f.org,
    f.io,
  );
  const d = (await f.target.get(result.id))!.document;
  expect(result.imported).toBe(true);
  expect(JSON.stringify(await f.source.list())).toBe(before);
  expect(d.id).not.toBe(f.d.id);
  expect(d.organisationId).toBe(f.org);
  expect(d.synthetic).toBe(false);
  expect(d.observations[0]!.text).toBe(f.d.observations[0]!.text);
  expect(
    d.observations[0]!.evidence.map((e) => [
      e.originalUri,
      e.sha256,
      e.location,
      e.durationSeconds,
    ]),
  ).toEqual(
    f.d.observations[0]!.evidence.map((e) => [
      e.originalUri,
      e.sha256,
      e.location,
      e.durationSeconds,
    ]),
  );
  expect(
    d.observations[0]!.evidence.every(
      (e) => e.originalPath === null && e.aiPath === null,
    ),
  ).toBe(true);
  expect(d.observations[0]!.suggestion!.supportingEvidenceIds).toEqual([
    d.observations[0]!.evidence[0]!.id,
  ]);
  expect(reportHtml(d)).toContain("Imported local mock snapshot");
});
it("skips repeat imports locally and on another device without overwriting target edits", async () => {
  const f = await fixture();
  const r = await importLocalInspection(
    f.source,
    f.target,
    f.d.id,
    f.org,
    f.io,
  );
  const d = (await f.target.get(r.id))!.document;
  await f.target.save({ ...d, site: "Edited in organisation" });
  expect(
    (await importLocalInspection(f.source, f.target, f.d.id, f.org, f.io))
      .imported,
  ).toBe(false);
  expect((await f.target.get(r.id))!.document.site).toBe(
    "Edited in organisation",
  );
  const fresh = memory();
  expect(
    (
      await importLocalInspection(f.source, fresh, f.d.id, f.org, {
        ...f.io,
        remote: async () => d,
      })
    ).imported,
  ).toBe(false);
  expect(await fresh.list()).toHaveLength(0);
});
it("rejects missing/corrupt original evidence and interrupted captures before creating a copy", async () => {
  const f = await fixture();
  f.files.set(
    f.d.observations[0]!.evidence[0]!.originalUri,
    new Uint8Array([9]),
  );
  await expect(
    importLocalInspection(f.source, f.target, f.d.id, f.org, f.io),
  ).rejects.toThrow("checksum failed");
  expect(await f.target.list()).toHaveLength(0);
  expect(await f.source.list()).toHaveLength(1);
  const g = await fixture();
  await g.source.stageCapture({
    id: randomUUID(),
    inspectionId: g.d.id,
    observation: newObservation(randomUUID()),
    evidence: g.d.observations[0]!.evidence[0]!,
    sourceUri: "staged",
  });
  await expect(
    importLocalInspection(g.source, g.target, g.d.id, g.org, g.io),
  ).rejects.toThrow("interrupted captures");
});
it("round-trips imported photo/audio mobile → cloud → desktop → cloud → mobile without AI", async () => {
  const f = await fixture();
  const r = await importLocalInspection(
    f.source,
    f.target,
    f.d.id,
    f.org,
    f.io,
  );
  let remote: { document: Inspection; revision: number } | null = null;
  const uploads = new Map<string, Uint8Array>();
  const cloud: SyncTransport = {
    lookup: async () => remote,
    save: async (d, v) => {
      expect(v).toBe(remote?.revision || 0);
      remote = { document: cloudDocument(d), revision: v + 1 };
      return v + 1;
    },
    upload: async (path, uri) => {
      uploads.set(path, await f.io.read(uri));
    },
    manifest: async () => {},
  };
  await syncInspection(f.target, r.id, cloud);
  expect(uploads.size).toBe(2);
  expect((await f.target.get(r.id))!.dirty).toBe(false);
  const desktop = memory();
  const localFiles = new Map<string, Uint8Array>();
  const io = {
    hash,
    download: async (path: string) => uploads.get(path)!,
    write: async (bytes: Uint8Array, id: string) => {
      const uri = `desktop://${id}`;
      localFiles.set(uri, bytes);
      return uri;
    },
  };
  await pullInspections(desktop, f.org, [remote!], io);
  const desktopDoc = (await desktop.get(r.id))!.document;
  expect(
    desktopDoc.observations[0]!.evidence.every((e) =>
      e.originalUri.startsWith("desktop://"),
    ),
  ).toBe(true);
  await desktop.save({ ...desktopDoc, site: "Desktop revision verified" });
  await syncInspection(desktop, r.id, {
    ...cloud,
    upload: async (path, uri) => {
      expect(await hash(localFiles.get(uri)!)).toBe(
        await hash(uploads.get(path)!),
      );
    },
  });
  await pullInspections(f.target, f.org, [remote!], { ...io, write: vi.fn() });
  expect((await f.target.get(r.id))!.document.site).toBe(
    "Desktop revision verified",
  );
  expect(
    (await f.target.get(r.id))!.document.observations[0]!.evidence[0]!
      .originalUri,
  ).toBe(f.d.observations[0]!.evidence[0]!.originalUri);
  await f.target.save({
    ...(await f.target.get(r.id))!.document,
    site: "Unsynced local edit",
  });
  await pullInspections(f.target, f.org, [remote!], io);
  expect((await f.target.get(r.id))!.document.site).toBe("Unsynced local edit");
});
it("recovers a committed parent save after its response is lost without creating a second inspection", async () => {
  const f = await fixture();
  const r = await importLocalInspection(
    f.source,
    f.target,
    f.d.id,
    f.org,
    f.io,
  );
  let remote: { document: Inspection; revision: number } | null = null;
  let lost = true;
  const transport: SyncTransport = {
    lookup: async () => remote,
    save: async (d, v) => {
      expect(v).toBe(remote?.revision || 0);
      remote = { document: cloudDocument(d), revision: v + 1 };
      if (lost) {
        lost = false;
        throw Error("lost response");
      }
      return v + 1;
    },
    upload: async () => {},
    manifest: async () => {},
  };
  await expect(syncInspection(f.target, r.id, transport)).rejects.toThrow(
    "lost response",
  );
  await syncInspection(f.target, r.id, transport);
  expect((await f.target.get(r.id))!.dirty).toBe(false);
  expect(remote!.document.id).toBe(r.id);
});
it("rejects foreign or corrupt downloads without storing incomplete evidence", async () => {
  const f = await fixture();
  const r = await importLocalInspection(
    f.source,
    f.target,
    f.d.id,
    f.org,
    f.io,
  );
  const d = cloudDocument((await f.target.get(r.id))!.document);
  const fresh = memory();
  const io = {
    hash,
    download: async () => new Uint8Array([9]),
    write: vi.fn(),
  };
  await expect(
    pullInspections(fresh, randomUUID(), [{ document: d, revision: 1 }], io),
  ).rejects.toThrow("Foreign organisation");
  const e = d.observations[0]!.evidence[0]!;
  e.originalPath = `${f.org}/${d.id}/${e.id}/original.jpg`;
  await expect(
    pullInspections(fresh, f.org, [{ document: d, revision: 1 }], io),
  ).rejects.toThrow("checksum mismatch");
  expect(await fresh.list()).toHaveLength(0);
  expect(io.write).not.toHaveBeenCalled();
});
