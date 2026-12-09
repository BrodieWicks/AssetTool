import type { SupabaseClient } from "@supabase/supabase-js";
import { inspectionSchema, type Inspection } from "./domain";
import type { LocalStore } from "./storage.types";
import { blobBytes } from "./blobBytes";
export interface SyncTransport {
  save(document: Inspection, expected: number): Promise<number>;
  upload(path: string, uri: string, mime: string): Promise<void>;
  manifest(inspection: Inspection): Promise<void>;
  lookup?(
    id: string,
  ): Promise<{ document: Inspection; revision: number } | null>;
}
export function cloudDocument(document: Inspection): Inspection {
  const remote: Inspection = JSON.parse(JSON.stringify(document));
  for (const ev of remote.observations.flatMap((o) => o.evidence)) {
    ev.originalUri = "";
    ev.aiUri = null;
    if (ev.kind === "photo" && !ev.aiPath) {
      ev.preparation = "pending";
      ev.preparationError = null;
    }
  }
  return remote;
}
function canonical(value: any): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.keys(value)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonical(value[k]))
      .join(",")}}`;
  return JSON.stringify(value);
}
// The queue is the persistent dirty flag + attempts/backoff on each local record.
// One explicit sync drains it. Restarting retains every pending entry.
export async function syncInspection(
  store: LocalStore,
  id: string,
  transport: SyncTransport,
) {
  const record = await store.get(id);
  if (!record || !record.dirty) return;
  const document: Inspection = JSON.parse(JSON.stringify(record.document));
  for (const ev of document.observations.flatMap((o) => o.evidence)) {
    if (ev.synthetic) continue;
    const prefix = `${document.organisationId}/${document.id}/${ev.id}`;
    ev.originalPath = `${prefix}/original.${ev.kind === "photo" ? "jpg" : ev.mimeType.includes("webm") ? "webm" : "m4a"}`;
    // Keep immutable legacy manifest paths; new captures sync originals independently.
    ev.aiPath = ev.aiPath || null;
  }
  let revision = record.remoteRevision;
  try {
    if (transport.lookup) {
      const remote = await transport.lookup(id);
      if (remote && remote.revision !== revision) {
        if (canonical(remote.document) !== canonical(cloudDocument(document)))
          throw new Error(
            "Sync conflict: preserve local changes and resolve remote revision.",
          );
        // Recover a committed save whose HTTP response/acknowledgement was lost.
        revision = remote.revision;
        await store.acknowledge(id, record.localVersion, revision);
      }
    }
    if (revision === 0) {
      revision = await transport.save(document, 0);
      await store.acknowledge(id, record.localVersion, revision); // parent exists; queue stays pending
    }
    for (const ev of document.observations.flatMap((o) => o.evidence)) {
      if (ev.synthetic) continue;
      await transport.upload(ev.originalPath!, ev.originalUri, ev.mimeType);
      if (ev.aiPath && ev.aiUri)
        await transport.upload(ev.aiPath, ev.aiUri, "image/jpeg");
    }
    await transport.manifest(document);
    revision = await transport.save(document, revision);
    await store.acknowledge(id, record.localVersion, revision, document);
  } catch (error) {
    await store.fail(
      id,
      error instanceof Error ? error.message : "Synchronisation interrupted.",
    );
    throw error;
  }
}
export function supabaseTransport(
  db: SupabaseClient,
  readBytes: (uri: string) => Promise<Uint8Array>,
  sha: (bytes: Uint8Array) => Promise<string>,
): SyncTransport {
  return {
    lookup: async (id) => {
      const { data, error } = await db
        .from("inspections")
        .select("document,revision")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data
        ? {
            document: inspectionSchema.parse(data.document),
            revision: data.revision,
          }
        : null;
    },
    save: async (document, expected) => {
      // Local URIs are device-private and are never persisted on the server.
      const remote = cloudDocument(document);
      const { data, error } = await db.rpc("save_inspection", {
        p_document: remote,
        p_expected_revision: expected,
      });
      if (error) throw error;
      return data;
    },
    upload: async (path, uri, mime) => {
      const bytes = await readBytes(uri);
      const { error } = await db.storage
        .from("inspection-evidence")
        .upload(path, new Uint8Array(bytes).buffer, {
          contentType: mime,
          upsert: false,
        });
      if (error) {
        if (!["409", "Duplicate", "400"].includes(String(error.statusCode)))
          throw error;
        const { data: existing, error: downloadError } = await db.storage
          .from("inspection-evidence")
          .download(path);
        if (
          downloadError ||
          !existing ||
          (await sha(await blobBytes(existing))) !== (await sha(bytes))
        )
          throw new Error(
            "Existing evidence differs. Original evidence was not overwritten.",
          );
      }
    },
    manifest: async (inspection) => {
      for (const o of inspection.observations)
        for (const ev of o.evidence) {
          if (ev.synthetic) continue;
          const row = {
            id: ev.id,
            organisation_id: inspection.organisationId,
            inspection_id: inspection.id,
            observation_id: o.id,
            kind: ev.kind,
            original_path: ev.originalPath,
            ai_path: ev.aiPath,
            sha256: ev.sha256,
            mime_type: ev.mimeType,
            captured_at: ev.capturedAt,
            location: ev.location,
            duration_seconds: ev.durationSeconds,
          };
          const { error } = await db.from("evidence").insert(row);
          if (error && error.code !== "23505") throw error;
          if (error) {
            const { data, error: readError } = await db
              .from("evidence")
              .select("sha256,original_path,ai_path")
              .eq("id", ev.id)
              .single();
            if (
              readError ||
              data.sha256 !== ev.sha256 ||
              data.original_path !== ev.originalPath ||
              data.ai_path !== ev.aiPath
            )
              throw new Error("Evidence manifest conflict.");
          }
        }
    },
  };
}
