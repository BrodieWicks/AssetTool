import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import type { Inspection } from "../src/domain";
import { reportHtml } from "../src/report";
import { buildReport } from "../src/reportModel";
import { reportDocx } from "../src/reportDocx";
const base: Inspection = JSON.parse(
  readFileSync("server-data/report-engine/examples/industrial.json", "utf8"),
);
const browser = await chromium.launch();
const results = [];
mkdirSync("server-data/report-engine/stress", { recursive: true });
for (const count of [0, 1, 10, 100]) {
  const i = structuredClone(base);
  i.observations = Array.from({ length: count }, (_, n) => ({
    ...structuredClone(base.observations[n % 4]!),
    id: randomUUID(),
    evidence: [],
    verifiedText:
      `Stress finding ${n + 1}. ` +
      (n === 9
        ? "Long inspector description. ".repeat(500)
        : "Reviewed synthetic observation."),
  }));
  const start = performance.now();
  const page = await browser.newPage();
  await page.setContent(reportHtml(i));
  const pdf = await page.pdf({
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
  });
  const docx = await reportDocx(buildReport(i));
  writeFileSync(`server-data/report-engine/stress/${count}.pdf`, pdf);
  writeFileSync(`server-data/report-engine/stress/${count}.docx`, docx);
  results.push({
    observations: count,
    pages: (await PDFDocument.load(pdf)).getPageCount(),
    ms: Math.round(performance.now() - start),
    docxBytes: docx.length,
  });
  await page.close();
}
await browser.close();
writeFileSync(
  "server-data/report-engine/stress/results.json",
  JSON.stringify(results, null, 2),
);
console.log(results);
