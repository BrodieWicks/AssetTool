import sharp from "sharp";
import { parseBuffer } from "music-metadata";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Inspection, Observation } from "../src/domain.js";
import type { PreparedEvidence } from "./processing.js";
import { ProcessingError } from "./store.js";

export async function prepareEvidence(
  db: SupabaseClient,
  inspection: Inspection,
  observation: Observation,
  includePhotos = true,
): Promise<PreparedEvidence> {
  const prepared: PreparedEvidence = { photos: [], audio: [] };
  for (const ev of observation.evidence) {
    if (ev.synthetic) continue;
    if (ev.kind === "photo" && !includePhotos) continue;
    const expectedPrefix = `${inspection.organisationId}/${inspection.id}/${ev.id}/`;
    // Build the provider copy from the checksum-verified original so an uploaded
    // preview cannot substitute unrelated evidence. Only resized photo bytes leave the backend.
    const path = ev.originalPath;
    if (!path?.startsWith(expectedPrefix) || path.includes(".."))
      throw new ProcessingError(
        "missing_upload",
        "Evidence has not finished synchronising.",
        400,
      );
    const { data: manifest, error } = await db
      .from("evidence")
      .select("*")
      .eq("id", ev.id)
      .eq("organisation_id", inspection.organisationId)
      .eq("inspection_id", inspection.id)
      .single();
    if (
      error ||
      manifest.original_path !== ev.originalPath ||
      manifest.ai_path !== ev.aiPath ||
      manifest.sha256 !== ev.sha256
    )
      throw new ProcessingError(
        "invalid_evidence",
        "Evidence manifest does not match.",
        400,
      );
    const { data, error: storageError } = await db.storage
      .from("inspection-evidence")
      .download(path);
    if (storageError || !data)
      throw new ProcessingError(
        "missing_upload",
        "Evidence upload is incomplete.",
        400,
      );
    if (data.size > 25 * 1024 * 1024)
      throw new ProcessingError("media_limit", "Evidence file too large.", 413);
    const bytes = Buffer.from(await data.arrayBuffer());
    if (createHash("sha256").update(bytes).digest("hex") !== ev.sha256)
      throw new ProcessingError(
        "corrupt_evidence",
        "Original evidence checksum mismatch.",
        400,
      );
    if (ev.kind === "photo") {
      const resized = await sharp(bytes, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({
          width: 1280,
          height: 1280,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 75 })
        .toBuffer();
      prepared.photos.push({
        id: ev.id,
        dataUrl: `data:image/jpeg;base64,${resized.toString("base64")}`,
      });
    } else {
      const metadata = await parseBuffer(
        bytes,
        { mimeType: ev.mimeType },
        { duration: true },
      );
      const duration = metadata.format.duration;
      if (!duration || !Number.isFinite(duration) || duration > 600)
        throw new ProcessingError(
          "media_limit",
          "Audio duration is unavailable or exceeds 10 minutes.",
          400,
        );
      // Replace client-reported duration before limits and reservation calculations.
      ev.durationSeconds = duration;
      prepared.audio.push({
        id: ev.id,
        bytes,
        mimeType: ev.mimeType,
        seconds: duration,
      });
    }
  }
  return prepared;
}
