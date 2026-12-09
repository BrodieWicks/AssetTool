import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { newInspection, newObservation } from "../src/domain";
import { blankDetails, defaultBranding } from "../src/reportSettings";
const credentials = JSON.parse(
  readFileSync("server-data/live-ai/credentials.json", "utf8"),
);
const client = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { persistSession: false } },
);
const { error: authError } = await client.auth.signInWithPassword(credentials);
if (authError) throw new Error("Test account sign-in failed");
const org = credentials.organisationId;
const i = newInspection(randomUUID(), org);
i.synthetic = true;
i.customer = "Report engine synthetic acceptance";
i.site = "Dedicated report test";
i.status = "approved";
i.reportSummary = "Explicitly reviewed synthetic summary.";
i.reportDetails = {
  ...blankDetails,
  reference: "REPORT-ENGINE-TEST-001",
  inspector: "Synthetic test inspector",
  reviewedAt: new Date().toISOString(),
  branding: { ...defaultBranding, companyName: "Reviewed test branding" },
};
const o = newObservation(randomUUID());
o.text = "Original synthetic note";
o.verifiedText = "Reviewed synthetic condition";
o.review = "approved";
o.reviewedAt = new Date().toISOString();
i.observations = [o];
const ok = (error: unknown) => {
  if (error)
    throw new Error("Cloud report assertion failed: " + JSON.stringify(error));
};
const { data: revision, error: saveError } = await client.rpc(
  "save_inspection",
  { p_document: i, p_expected_revision: 0 },
);
ok(saveError);
const { data: id, error: issueError } = await client.rpc("issue_report", {
  p_inspection: i.id,
  p_revision: revision,
});
ok(issueError);
const again = await client.rpc("issue_report", {
  p_inspection: i.id,
  p_revision: revision,
});
ok(again.error);
if (again.data !== id) throw new Error("Issue idempotency failed");
const { data: issued, error: readError } = await client
  .from("issued_reports")
  .select("revision,template_version,source,branding")
  .eq("id", id)
  .single();
ok(readError);
if (!issued) throw new Error("Issued snapshot missing");
if (issued.branding.companyName !== "Reviewed test branding")
  throw new Error("Reviewed branding snapshot mismatch");
if (issued.source.reportSummary !== i.reportSummary)
  throw new Error("Snapshot mismatch");
const tamper = await client
  .from("issued_reports")
  .update({ template_version: "tamper" })
  .eq("id", id);
if (!tamper.error) throw new Error("Immutable update unexpectedly permitted");
const result = {
  inspectionId: i.id,
  issuedId: id,
  revision: issued.revision,
  templateVersion: issued.template_version,
  idempotent: true,
  immutableUpdateDenied: true,
  paidApiCalls: 0,
};
writeFileSync(
  "server-data/report-engine/cloud-verification.json",
  JSON.stringify(result, null, 2),
);
console.log(result);
await client.auth.signOut();
