import { supabase } from "./supabase";
import {
  brandingSchema,
  defaultBranding,
  type Branding,
} from "./reportSettings";
import * as Picker from "expo-document-picker";
import { readBytes } from "./files";
import { randomUUID } from "expo-crypto";
export async function hydrateBranding(value: unknown): Promise<Branding> {
  const b = brandingSchema.parse({ ...defaultBranding, ...(value as object) });
  for (const key of ["logo", "headerImage"] as const) {
    if (b[key] && !b[key].startsWith("data:")) {
      if (!supabase) throw new Error("Connect to download branding assets.");
      const { data, error } = await supabase.storage
        .from("report-branding")
        .download(b[key]);
      if (error) throw error;
      const bytes = new Uint8Array(await data.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      b[key] = `data:${data.type};base64,${btoa(binary)}`;
    }
  }
  return b;
}
export async function loadBranding(org: string) {
  if (!supabase) return { ...defaultBranding };
  const { data, error } = await supabase
    .from("report_branding")
    .select("configuration")
    .eq("organisation_id", org)
    .maybeSingle();
  if (error) throw error;
  return brandingSchema.parse({ ...defaultBranding, ...data?.configuration });
}
export async function uploadBranding(org: string) {
  if (!supabase)
    throw new Error("Branding uploads require an authenticated organisation.");
  const result = await Picker.getDocumentAsync({
    type: ["image/jpeg", "image/png"],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const asset = result.assets[0]!;
  const bytes = await readBytes(asset.uri);
  if (bytes.length > 4000000)
    throw new Error("Choose an image smaller than 4 MB.");
  const png =
    bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
  const jpg = bytes[0] === 255 && bytes[1] === 216;
  if (!png && !jpg) throw new Error("Choose a PNG or JPEG image.");
  const path = `${org}/${randomUUID()}.${png ? "png" : "jpg"}`;
  const { error } = await supabase.storage
    .from("report-branding")
    .upload(path, bytes, {
      contentType: png ? "image/png" : "image/jpeg",
      upsert: false,
    });
  if (error) throw error;
  return path;
}
