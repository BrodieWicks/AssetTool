import { DEMO_ORG, inspectionSchema, type Inspection } from "./domain";
import type { LocalStore } from "./storage.types";

export const mockWorkspaceScope = `demo-${DEMO_ORG}`;
export interface ImportIO {
  read(uri: string): Promise<Uint8Array>;
  hash(bytes: Uint8Array): Promise<string>;
  remote(id: string): Promise<Inspection | null>;
}
async function importId(seed: string, io: ImportIO) {
  const hash = await io.hash(Uint8Array.from(seed, (c) => c.charCodeAt(0)));
  // Stable UUIDv8 namespace: importing the same source into the same org always
  // uses the same IDs, including after an app restart or interrupted upload.
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
export async function importLocalInspection(
  sourceStore: LocalStore,
  target: LocalStore,
  sourceId: string,
  organisationId: string,
  io: ImportIO,
) {
  const record = await sourceStore.get(sourceId);
  if (!record) throw new Error("Local source inspection no longer exists.");
  const source = inspectionSchema.parse(record.document);
  if (source.organisationId !== DEMO_ORG || organisationId === DEMO_ORG)
    throw new Error(
      "Import requires the local mock workspace and an authenticated organisation.",
    );
  if (
    (await sourceStore.pendingCaptures()).some(
      (p) => p.inspectionId === sourceId,
    )
  )
    throw new Error(
      "This inspection has interrupted captures. Recover them before importing.",
    );
  const id = await importId(
    `impulse-local-import-v1:${organisationId}:${source.id}`,
    io,
  );
  const existing = (await target.get(id))?.document || (await io.remote(id));
  if (existing) {
    if (
      existing.organisationId !== organisationId ||
      existing.localImport?.sourceInspectionId !== source.id
    )
      throw new Error(
        "Import ID conflict. Existing inspection was not changed.",
      );
    return { id, imported: false };
  }
  const document: Inspection = JSON.parse(JSON.stringify(source));
  document.id = id;
  document.organisationId = organisationId;
  document.localImport = {
    sourceInspectionId: source.id,
    sourceOrganisationId: DEMO_ORG,
    importedAt: new Date().toISOString(),
    suggestionsOrigin: "local-mock",
  };
  const ids = new Map<string, string>();
  for (const o of document.observations) {
    for (const e of o.evidence) {
      if (!e.synthetic) {
        if (!e.originalUri || !/^[a-f0-9]{64}$/.test(e.sha256))
          throw new Error(
            "Original evidence or its checksum is missing. Source was not changed.",
          );
        const bytes = await io.read(e.originalUri);
        if (!bytes.length || (await io.hash(bytes)) !== e.sha256)
          throw new Error(
            "Original evidence checksum failed. Source was not changed.",
          );
      }
      const next = await importId(
        `impulse-local-evidence-v1:${organisationId}:${source.id}:${e.id}`,
        io,
      );
      ids.set(e.id, next);
      e.id = next;
      e.originalPath = null;
      e.aiPath = null;
      // Originals remain in place, referenced from both local workspaces.
      // Derivatives can be recreated; no files are removed or moved.
      e.aiUri = null;
      if (e.kind === "photo") {
        e.preparation = "pending";
        e.preparationError = null;
      }
    }
  }
  for (const o of document.observations) {
    if (o.suggestion) {
      o.suggestion.evidenceChecks = o.suggestion.evidenceChecks.map((c) => ({
        ...c,
        evidenceId: ids.get(c.evidenceId) || c.evidenceId,
      }));
      if (o.suggestion.supportingEvidenceIds)
        o.suggestion.supportingEvidenceIds =
          o.suggestion.supportingEvidenceIds.map((e) => ids.get(e) || e);
    }
  }
  await target.save(inspectionSchema.parse(document));
  return { id, imported: true };
}
