import type { Inspection } from "./domain";
import { imageKeys, dimensions } from "./reportLayout";
import {
  brandingSchema,
  defaultBranding,
  type Branding,
} from "./reportSettings";
import { supabase } from "./supabase";

const cached = new Map<string, string>();
supabase?.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") cached.clear();
});

export async function hydrateBranding(
  value: unknown,
  organisationId: string,
): Promise<Branding> {
  const branding = brandingSchema.parse({
    ...defaultBranding,
    ...(value as object),
  });
  for (const key of imageKeys) {
    const path = branding[key];
    if (!path || path.startsWith("data:")) continue;
    if (!supabase || !path.startsWith(organisationId + "/")) {
      throw new Error("Branding asset is outside this organisation.");
    }
    const existing = cached.get(path);
    if (existing) {
      branding[key] = existing;
      continue;
    }
    const { data, error } = await supabase.storage
      .from("report-branding")
      .download(path);
    if (error) throw error;
    const bytes = new Uint8Array(await data.arrayBuffer());
    const { type } = dimensions(bytes);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    branding[key] = `data:image/${type};base64,${btoa(binary)}`;
    if (cached.size >= 12) cached.delete(cached.keys().next().value!);
    cached.set(path, branding[key]);
  }
  return branding;
}

export async function hydrateReportInspection(
  inspection: Inspection,
): Promise<Inspection> {
  const details = inspection.reportDetails;
  if (!details?.branding) return inspection;
  const branding = await hydrateBranding(
    details.branding,
    inspection.organisationId,
  );
  return { ...inspection, reportDetails: { ...details, branding } };
}
