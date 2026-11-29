import type { CaptureIntent, LocalStore } from "./storage.types";
import type { Inspection } from "./domain";
import { amendCapture } from "./captureWorkflow";
export interface PhotoIO {
  retain: (source: string, id: string, extension: string) => Promise<string>;
  read: (uri: string) => Promise<Uint8Array>;
  hash: (bytes: Uint8Array) => Promise<string>;
  validate: (uri: string) => Promise<void>;
}
export async function persistPhoto(
  intent: CaptureIntent,
  store: LocalStore,
  io: PhotoIO,
): Promise<Inspection> {
  intent = { ...intent, observation: { ...intent.observation, evidence: [] } };
  await store.stageCapture(intent);
  try {
    let uri = intent.evidence.originalUri;
    let valid = false;
    if (uri) {
      try {
        await io.validate(uri);
        valid = true;
      } catch {}
    }
    if (!valid) uri = await io.retain(intent.sourceUri, intent.id, "jpg");
    await io.validate(uri);
    const bytes = await io.read(uri);
    if (!bytes.length) throw new Error("Empty original photograph.");
    const hash = await io.hash(bytes);
    if (intent.evidence.sha256 && intent.evidence.sha256 !== hash)
      throw new Error("Original evidence checksum mismatch.");
    intent = {
      ...intent,
      evidence: {
        ...intent.evidence,
        originalUri: uri,
        sha256: hash,
        aiUri: null,
        preparation: "pending",
        preparationError: null,
      },
    };
    await store.stageCapture(intent);
    const record = await store.get(intent.inspectionId);
    if (!record)
      throw new Error(
        "Inspection is unavailable. Capture retained for recovery.",
      );
    const current = record.document;
    const found = current.observations.find(
      (o) => o.id === intent.observation.id,
    );
    const o = found || intent.observation;
    const prior = o.evidence.find((e) => e.id === intent.id);
    if (prior && prior.sha256 !== hash)
      throw new Error(
        "Capture ID already belongs to different original evidence.",
      );
    const next = o.evidence.some((e) => e.id === intent.id)
      ? o
      : amendCapture(o, { evidence: [...o.evidence, intent.evidence] }, true);
    const document = {
      ...current,
      updatedAt: new Date().toISOString(),
      status: "capturing" as const,
      observations: found
        ? current.observations.map((x) => (x.id === o.id ? next : x))
        : [...current.observations, next],
    };
    await store.save(document);
    await store.completeCapture(intent.id);
    return document;
  } catch (error) {
    await store.stageCapture({
      ...intent,
      error: error instanceof Error ? error.message : "Capture interrupted",
    });
    throw error;
  }
}
export async function recoverPhotos(store: LocalStore, io: PhotoIO) {
  const failures: string[] = [];
  for (const intent of await store.pendingCaptures()) {
    try {
      await persistPhoto(intent, store, io);
    } catch {
      failures.push(intent.id);
    }
  }
  return failures;
}
