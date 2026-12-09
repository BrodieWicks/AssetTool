import type { LocalStore } from "./storage.types";
import type { Evidence } from "./domain";
export async function prepareInspection(
  store: LocalStore,
  id: string,
  resize: (uri: string, id: string, w: number, h: number) => Promise<string>,
  progress: (text: string) => void = () => {},
) {
  const record = await store.get(id);
  if (!record) throw new Error("Inspection not found.");
  const failures: string[] = [];
  const errors: unknown[] = [];
  const photos = record.document.observations
    .flatMap((o) => o.evidence)
    .filter((e) => e.kind === "photo" && !e.synthetic);
  for (let n = 0; n < photos.length; n++) {
    const ev = photos[n]!;
    progress("Preparing photograph " + (n + 1) + " of " + photos.length);
    let patch: Partial<Evidence>;
    try {
      const aiUri = await resize(ev.originalUri, ev.id, ev.width, ev.height);
      patch = { aiUri, preparation: "ready", preparationError: null };
    } catch (error) {
      failures.push(ev.id);
      errors.push(error);
      patch = {
        preparation: "failed",
        preparationError:
          error instanceof Error ? error.message : "Image preparation failed",
      };
    }
    const latest = await store.get(id);
    if (!latest) throw new Error("Inspection disappeared.");
    const document = {
      ...latest.document,
      updatedAt: new Date().toISOString(),
      observations: latest.document.observations.map((o) => ({
        ...o,
        evidence: o.evidence.map((e) =>
          e.id === ev.id ? { ...e, ...patch } : e,
        ),
      })),
    };
    await store.save(document);
  }
  return { document: (await store.get(id))!.document, failures, errors };
}
