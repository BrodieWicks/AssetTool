import { inspectionSchema, type Inspection } from "./domain";
import type { LocalStore } from "./storage.types";

export async function pullInspections(
  store: LocalStore,
  organisationId: string,
  rows: { document: Inspection; revision: number }[],
  io: {
    download(path: string): Promise<Uint8Array>;
    hash(bytes: Uint8Array): Promise<string>;
    write(bytes: Uint8Array, id: string, extension: string): Promise<string>;
  },
) {
  for (const row of rows) {
    const document = inspectionSchema.parse(row.document);
    if (document.organisationId !== organisationId)
      throw new Error("Foreign organisation response rejected.");
    const local = await store.get(document.id);
    if (local?.dirty || (local && local.remoteRevision > row.revision))
      continue;
    for (const ev of document.observations.flatMap((o) => o.evidence)) {
      if (ev.synthetic) continue;
      const existing = local?.document.observations
        .flatMap((o) => o.evidence)
        .find((e) => e.id === ev.id && e.sha256 === ev.sha256);
      ev.originalUri = existing?.originalUri || "";
      ev.aiUri = existing?.aiUri || null;
      if (ev.kind === "photo") {
        ev.preparation =
          existing?.preparation || (ev.aiUri ? "ready" : "pending");
        ev.preparationError = existing?.preparationError || null;
      }
      for (const variant of ["original", "ai"] as const) {
        const path = variant === "original" ? ev.originalPath : ev.aiPath;
        if (variant === "original" ? ev.originalUri : ev.aiUri) continue;
        if (!path) {
          if (variant === "original")
            throw new Error(
              "Original evidence has not finished uploading. Retry synchronisation on the capturing device.",
            );
          continue;
        }
        if (!path.startsWith(`${organisationId}/${document.id}/${ev.id}/`))
          throw new Error("Evidence path is outside the inspection.");
        const bytes = await io.download(path);
        if (
          !bytes.length ||
          (variant === "original" && (await io.hash(bytes)) !== ev.sha256)
        )
          throw new Error("Downloaded evidence checksum mismatch.");
        const uri = await io.write(
          bytes,
          `${ev.id}-${variant}`,
          ev.kind === "photo"
            ? "jpg"
            : ev.mimeType.includes("webm")
              ? "webm"
              : "m4a",
        );
        if (variant === "original") ev.originalUri = uri;
        else ev.aiUri = uri;
      }
    }
    await store.importRemote(document, row.revision);
  }
}
