import { Image } from "react-native";
import { dimensions } from "./reportLayout";
import { supabase } from "./supabase";
import {
  brandingSchema,
  defaultBranding,
  type Branding,
} from "./reportSettings";
import * as Picker from "expo-document-picker";
import { readBytes } from "./files";
import { randomUUID } from "expo-crypto";
export { hydrateBranding } from "./brandingMedia";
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
  const checked = dimensions(bytes);
  await new Promise<void>((resolve, reject) =>
    Image.getSize(
      asset.uri,
      (w, h) =>
        w === checked.width && h === checked.height
          ? resolve()
          : reject(new Error("Image dimensions do not match.")),
      () => reject(new Error("Image could not be decoded.")),
    ),
  );
  const { type } = checked;
  const png = type === "png";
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
