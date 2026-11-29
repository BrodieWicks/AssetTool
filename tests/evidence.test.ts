import { expect, it, vi } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { syntheticInspection } from "../src/synthetic";
import { prepareEvidence } from "../server/evidence";
it("resizes the AI derivative, strips metadata and leaves original evidence bytes untouched", async () => {
  const i = syntheticInspection(randomUUID);
  const o = i.observations[0]!;
  const e = o.evidence[0]!;
  e.synthetic = false;
  e.originalPath = `${i.organisationId}/${i.id}/${e.id}/original.jpg`;
  e.aiPath = `${i.organisationId}/${i.id}/${e.id}/ai.jpg`;
  const source = await sharp({
    create: { width: 3000, height: 2000, channels: 3, background: "#55aa88" },
  })
    .jpeg()
    .toBuffer();
  const before = createHash("sha256").update(source).digest("hex");
  e.sha256 = before;
  const download = vi.fn(async () => ({
    data: new Blob([new Uint8Array(source)]),
    error: null,
  }));
  const query: any = {
    select: () => query,
    eq: () => query,
    single: async () => ({
      data: {
        original_path: e.originalPath,
        ai_path: e.aiPath,
        sha256: e.sha256,
      },
      error: null,
    }),
  };
  const db = {
    from: () => query,
    storage: { from: () => ({ download }) },
  } as unknown as SupabaseClient;
  const result = await prepareEvidence(db, i, o);
  const bytes = Buffer.from(result.photos[0]!.dataUrl.split(",")[1]!, "base64");
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(1280);
  expect(meta.height).toBeLessThanOrEqual(1280);
  expect(meta.exif).toBeUndefined();
  expect(createHash("sha256").update(source).digest("hex")).toBe(before);
  expect(download).toHaveBeenCalledWith(e.originalPath);
});
it("rejects paths outside the authenticated inspection without downloading them", async () => {
  const i = syntheticInspection(randomUUID);
  const o = i.observations[0]!;
  o.evidence[0]!.synthetic = false;
  o.evidence[0]!.aiPath = `another-org/another-inspection/ai.jpg`;
  await expect(prepareEvidence({} as SupabaseClient, i, o)).rejects.toThrow(
    "synchronising",
  );
});
