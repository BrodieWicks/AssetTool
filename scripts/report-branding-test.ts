import { newInspection, newObservation } from "../src/domain";
import { defaultBranding, blankDetails } from "../src/reportSettings";
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { dimensions } from "../src/reportLayout";
const c = JSON.parse(
  readFileSync("server-data/live-ai/credentials.json", "utf8"),
);
const db = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { persistSession: false } },
);
const auth = await db.auth.signInWithPassword(c);
if (auth.error) throw auth.error;
const bytes = readFileSync(
  process.argv[2] ??
    "C:/Users/Brodie/Downloads/Impulse_Engineering_test_header.png",
);
const dim = dimensions(bytes);
const path = `${c.organisationId}/${randomUUID()}-supplied-header.png`;
const bucket = db.storage.from("report-branding");
const upload = await bucket.upload(path, bytes, {
  contentType: "image/png",
  upsert: false,
});
if (upload.error) throw upload.error;
const downloaded = await bucket.download(path);
if (downloaded.error) throw downloaded.error;
const result = new Uint8Array(await downloaded.data.arrayBuffer());
const hash = (v: Uint8Array) => createHash("sha256").update(v).digest("hex");
if (hash(bytes) !== hash(result)) throw new Error("Upload changed original");
const anonymous = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { persistSession: false } },
);
const forbidden = await anonymous.storage
  .from("report-branding")
  .download(path);
if (!forbidden.error) throw new Error("Anonymous storage access");
const foreign = await bucket.upload(
  `00000000-0000-4000-8000-000000000001/${randomUUID()}.png`,
  bytes,
  { contentType: "image/png" },
);
if (!foreign.error) throw new Error("Cross-org write");
const inspection = newInspection(randomUUID(), c.organisationId);
inspection.synthetic = true;
inspection.customer = "Synthetic branding acceptance";
inspection.site = "Branding acceptance fixture";
inspection.status = "approved";
inspection.reportSummary = "Synthetic report with private branding reference.";
inspection.reportDetails = {
  ...blankDetails,
  reference: "BRAND-V2",
  inspector: "Test inspector",
  reviewedAt: new Date().toISOString(),
  branding: { ...defaultBranding, headerImage: path, footerImage: path },
};
const finding = newObservation(randomUUID());
finding.review = "approved";
finding.verifiedText = "Synthetic verified finding.";
inspection.observations = [finding];
const saved = await db.rpc("save_inspection", {
  p_document: inspection,
  p_expected_revision: 0,
});
if (saved.error) throw saved.error;
const issued = await db.rpc("issue_report", {
  p_inspection: inspection.id,
  p_revision: saved.data,
});
if (issued.error) throw issued.error;
const snapshot = await db
  .from("issued_reports")
  .select("branding,template_version")
  .eq("id", issued.data)
  .single();
if (snapshot.error) throw snapshot.error;
if (
  snapshot.data.template_version !== "impulse-master/2" ||
  snapshot.data.branding.headerImage !== path ||
  snapshot.data.branding.footerImage !== path
)
  throw new Error("Issued snapshot did not retain both asset references.");
console.log(
  "Issued report retained both private paths and template version 2.",
);
writeFileSync("server-data/report-engine/brand-verified.png", result);
writeFileSync(
  "server-data/report-engine/branding-upload.json",
  JSON.stringify(
    {
      path,
      dimensions: dim,
      bytes: bytes.length,
      identical: true,
      anonymousDenied: true,
      foreignWriteDenied: true,
    },
    null,
    2,
  ),
);
console.log({
  dimensions: dim,
  bytes: bytes.length,
  identical: true,
  anonymousDenied: true,
  foreignWriteDenied: true,
});
await db.auth.signOut();
