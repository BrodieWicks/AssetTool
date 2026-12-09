import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { supabase } from "./supabase";
import { dimensions } from "./reportLayout";
import { readBytes } from "./files";
import { randomUUID } from "expo-crypto";
export async function cropBranding(
  org: string,
  path: string,
  crop: { left: number; top: number; right: number; bottom: number },
) {
  if (!supabase || !path.startsWith(org + "/"))
    throw new Error("Invalid organisation asset.");
  if (
    Object.values(crop).some((v) => !Number.isFinite(v) || v < 0 || v > 90) ||
    crop.left + crop.right >= 95 ||
    crop.top + crop.bottom >= 95
  )
    throw new Error("Crop edges must leave at least 5% of the image.");
  const { data, error } = await supabase.storage
    .from("report-branding")
    .download(path);
  if (error) throw error;
  const bytes = new Uint8Array(await data.arrayBuffer()),
    size = dimensions(bytes);
  let binary = "";
  for (const v of bytes) binary += String.fromCharCode(v);
  const context = ImageManipulator.manipulate(
    `data:image/${size.type};base64,${btoa(binary)}`,
  );
  context.crop({
    originX: Math.round((size.width * crop.left) / 100),
    originY: Math.round((size.height * crop.top) / 100),
    width: Math.max(
      1,
      Math.floor((size.width * (100 - crop.left - crop.right)) / 100),
    ),
    height: Math.max(
      1,
      Math.floor((size.height * (100 - crop.top - crop.bottom)) / 100),
    ),
  });
  let rendered: Awaited<ReturnType<typeof context.renderAsync>> | undefined;
  try {
    rendered = await context.renderAsync();
    const result = await rendered.saveAsync({ format: SaveFormat.PNG });
    const output = await readBytes(result.uri);
    dimensions(output);
    if (output.length > 4000000) throw new Error("Cropped image exceeds 4 MB.");
    const next = `${org}/${randomUUID()}-crop.png`;
    const saved = await supabase.storage
      .from("report-branding")
      .upload(next, output, { contentType: "image/png", upsert: false });
    if (saved.error) throw saved.error;
    return next;
  } finally {
    rendered?.release();
    context.release();
  }
}
