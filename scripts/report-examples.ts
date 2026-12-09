import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { chromium } from "@playwright/test";
import { syntheticInspection } from "../src/synthetic";
import {
  blankDetails,
  blankFinding,
  defaultBranding,
} from "../src/reportSettings";
import { buildReport } from "../src/reportModel";
import { reportHtml } from "../src/report";
import { reportDocx } from "../src/reportDocx";
const dir = "server-data/report-engine/examples";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const photo = await sharp("server-data/live-ai/padlock.jpg")
  .resize(900)
  .jpeg()
  .toBuffer();
const portrait = await sharp(photo).rotate(90).toBuffer();
const metrics = [];
const brandPath =
  process.argv[2] ?? "server-data/report-engine/brand-verified.png";
const brandImage = existsSync(brandPath)
  ? "data:image/png;base64," + readFileSync(brandPath).toString("base64")
  : "";

for (const kind of ["industrial", "residential"]) {
  const i = syntheticInspection(randomUUID);
  i.synthetic = true;
  i.customer = "Synthetic demonstration client";
  i.site =
    kind === "industrial"
      ? "Example industrial workshop"
      : "Example residential property";
  i.template = kind;
  i.status = "approved";
  i.reportSummary =
    "Inspector-reviewed demonstration of visible surface wear. This synthetic example is not a site assessment.";
  i.reportDetails = {
    ...blankDetails,
    reference: kind === "industrial" ? "EX-IND-001" : "EX-RES-001",
    inspector: "Synthetic inspector",
    inspectionDate: "2026-12-08",
    scope: "Visual inspection of accessible surfaces only.",
    limitations:
      "No operational, structural or compliance assessment was performed.",
    reviewedAt: "2026-12-08T03:00:00.000Z",
    branding: {
      ...defaultBranding,
      companyName: "IMPULSE ENGINEERING",
      primary: kind === "industrial" ? "#17364d" : "#284940",
      secondary: kind === "industrial" ? "#225e91" : "#8fc1af",
      headingFont: kind === "industrial" ? "Calibri" : "Arial",
      headerImage: brandImage,
      footerImage: brandImage,
      imageSettings: {
        logo: { alignment: "left", width: 130, height: 40, repeat: true },
        headerImage: {
          alignment: "left",
          width: 320,
          height: 60,
          repeat: true,
        },
        footerImage: {
          alignment: "right",
          width: 220,
          height: 40,
          repeat: kind === "industrial",
        },
      },
      photoColumns: 2,
      showCompanyDetails: false,

      footer: "Demonstration report · Not for reliance",
      disclaimers:
        "Synthetic report data. Photograph: Rusty Padlock by Garretttaggs, Wikimedia Commons, CC BY-SA 3.0. https://commons.wikimedia.org/wiki/File:Rusty_Padlock.jpg",
    },
  };
  const base = i.observations[0]!;
  i.observations = Array.from({ length: 4 }, (_, n) => {
    const o = structuredClone(base);
    o.id = randomUUID();
    o.area = n < 2 ? "External area" : "Internal area";
    o.room = "";
    o.asset = "";
    o.text = "Original rough note retained in audit";
    o.review = "approved";
    o.reviewedAt = i.reportDetails!.reviewedAt;
    o.verifiedText = [
      "Surface corrosion is visible on the padlock shackle. Lock operation was not tested.",
      "Paint on the hinge is flaking, as recorded in the demonstration voice note. Door operation was not tested.",
      "The shelf finish is scuffed along its front edge. No load test was performed.",
      "The photograph shows a padlock attached to a metal grille. The separate voice note concerns a hinge; these items have not been established as the same asset.",
    ][n]!;
    o.reportContent = {
      ...blankFinding,
      asset: [
        "Padlock",
        "Door hinge",
        "Shelf",
        "Padlock and separate hinge note",
      ][n]!,
      category: n === 1 ? "Finish" : "Visible condition",
      actions: "Arrange a closer inspection before selecting remedial work.",
      limitations:
        "Observation limited to the supplied demonstration evidence.",
      captions: {},
    };
    o.evidence =
      n === 0 || n === 3
        ? [0, 1].map((_, k) => ({
            ...structuredClone(base.evidence[0]!),
            id: randomUUID(),
            kind: "photo" as const,
            width: k ? 600 : 900,
            height: k ? 900 : 600,
            originalUri: "",
            aiUri: null,
          }))
        : n === 1
          ? [
              {
                ...structuredClone(base.evidence[0]!),
                id: randomUUID(),
                kind: "audio" as const,
              },
            ]
          : [];
    if (n === 3)
      o.evidence.push({
        ...structuredClone(base.evidence[0]!),
        id: randomUUID(),
        kind: "audio",
        mimeType: "audio/mp4",
        durationSeconds: 10,
        originalUri: "",
        aiUri: null,
      });
    if (n === 1) {
      o.evidence[0]!.mimeType = "audio/mp4";
      o.evidence[0]!.durationSeconds = 10;
    }
    return o;
  });
  const imgs: Record<string, string> = {},
    bytes: Record<string, Uint8Array> = {};
  for (const o of i.observations)
    for (const [n, e] of o.evidence.entries())
      if (e.kind === "photo") {
        bytes[e.id] = n ? portrait : photo;
        imgs[e.id] =
          "data:image/jpeg;base64," +
          Buffer.from(bytes[e.id]!).toString("base64");
        o.reportContent!.captions[e.id] = n
          ? "Portrait orientation sample (rotated demonstration image)."
          : "Visible padlock and metal grille. Garretttaggs, CC BY-SA 3.0.";
      }
  const start = performance.now();
  writeFileSync(`${dir}/${kind}.docx`, await reportDocx(buildReport(i), bytes));
  const html = reportHtml(i, imgs);
  writeFileSync(`${dir}/${kind}.html`, html);
  writeFileSync(`${dir}/${kind}.json`, JSON.stringify(i, null, 2));
  const page = await browser.newPage();
  await page.setContent(html);
  await page.pdf({
    path: `${dir}/${kind}.pdf`,
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
  });
  await page.close();
  metrics.push({
    kind,
    findings: i.observations.length,
    generationMs: Math.round(performance.now() - start),
  });
}
await browser.close();
writeFileSync(`${dir}/metrics.json`, JSON.stringify(metrics, null, 2));
console.log(metrics);
