import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { syntheticInspection } from "../src/synthetic";
import { buildReport } from "../src/reportModel";
import { reportHtml } from "../src/report";
import { reportDocx } from "../src/reportDocx";
import {
  blankDetails,
  blankFinding,
  defaultBranding,
} from "../src/reportSettings";
import { inspectionSchema } from "../src/domain";
import { unzipSync } from "fflate";
for (const count of [0, 1, 10, 100])
  it(`renders ${count} findings deterministically without AI or leaking drafts`, async () => {
    const i = syntheticInspection(randomUUID);
    const source = i.observations[0]!;
    i.status = "approved";
    i.reportSummary = "Reviewed summary";
    i.reportDetails = {
      ...blankDetails,
      inspector: "Test inspector",
      reference: "EXAMPLE-001",
      reviewedAt: "2026-12-08T00:00:00.000Z",
      branding: defaultBranding,
    };
    i.observations = Array.from({ length: count }, (_, n) => ({
      ...structuredClone(source),
      id: randomUUID(),
      review: "approved",
      verifiedText:
        "Reviewed condition " +
        n +
        " " +
        "Long description. ".repeat(n === 9 ? 500 : 1),
      reportContent: {
        ...blankFinding,
        asset: "Reviewed asset",
        category: "Reviewed category",
        actions: "Reviewed action",
      },
    }));
    expect(inspectionSchema.safeParse(i).success).toBe(true);
    const r = buildReport(i);
    expect(r.findings).toHaveLength(count);
    const html = reportHtml(i);
    expect(html).not.toContain(source.id);
    expect(html).not.toContain("SHA-256");
    expect(html).not.toContain(
      source.suggestion?.professionalDescription || "AI draft · unverified",
    );
    expect(reportHtml(i)).toBe(html);
    const doc = await reportDocx(r);
    expect(doc[0]).toBe(80);
    expect(doc[1]).toBe(75);
    const zip = unzipSync(doc),
      xml = new TextDecoder().decode(zip["word/document.xml"]);
    expect(xml).toContain("<w:tbl>");
    expect(xml).not.toContain("<w:documentProtection");
    expect(new TextDecoder().decode(zip["word/footer1.xml"])).toContain("PAGE");
    if (count) expect(xml).toContain("Reviewed condition");
  });
it("excludes pending, rejected and unreviewed metadata and summaries", () => {
  const i = syntheticInspection(randomUUID);
  i.reportSummary = "Unreviewed summary";
  i.observations[0]!.suggestion = {
    category: "asset",
    sourceQuote: i.observations[0]!.text,
    evidenceChecks: [],
    likelyAssetType: "AI-ASSET",
    followUpActions: ["AI-ACTION"],
    reviewRequired: true,
  };
  expect(buildReport(i).findings).toHaveLength(0);
  expect(reportHtml(i)).not.toContain("AI-ASSET");
  i.observations[0]!.review = "approved";
  i.observations[0]!.verifiedText = "Reviewed condition";
  const r = buildReport(i);
  expect(r.summary).toBe("");
  expect(r.findings[0]!.actions).toBe("");
  expect(r.findings[0]!.asset).toBe("");
  i.observations[0]!.review = "rejected";
  expect(buildReport(i).findings).toHaveLength(0);
});
it("stamps native PDF page fields without external requests", async () => {
  const { PDFDocument } = await import("pdf-lib");
  const { stampReportPdf } = await import("../src/reportPdf");
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  pdf.addPage([595, 842]);
  const i = syntheticInspection(randomUUID);
  const result = await stampReportPdf(
    new Uint8Array(await pdf.save()),
    buildReport(i),
  );
  expect((await PDFDocument.load(result)).getPages()).toHaveLength(2);
},15000);
