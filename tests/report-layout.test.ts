import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { unzipSync } from "fflate";
import { syntheticInspection } from "../src/synthetic";
import {
  blankDetails,
  blankFinding,
  defaultBranding,
} from "../src/reportSettings";
import { buildReport } from "../src/reportModel";
import { reportDocx } from "../src/reportDocx";
import { reportHtml } from "../src/report";
import { ink, fit, dimensions, photoRows } from "../src/reportLayout";
const png = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
    "base64",
  ),
);
it("preserves aspect ratios and chooses readable contrast", () => {
  expect(fit(200, 100, 100, 100)).toEqual({ width: 100, height: 50 });
  expect(ink("#ffffff")).toBe("#111111");
  expect(ink("#000000")).toBe("#ffffff");
  expect(dimensions(png)).toMatchObject({ width: 1, height: 1 });
  expect(() => dimensions(new Uint8Array(24))).toThrow();
});
for (const combination of ["none", "header", "footer", "both"])
  it(
    "renders " + combination + " images, repeat rules and safe tables",
    async () => {
      const i = syntheticInspection(randomUUID);
      const data =
        "data:image/png;base64," + Buffer.from(png).toString("base64");
      i.reportDetails = {
        ...blankDetails,
        branding: {
          ...defaultBranding,
          headerImage: ["header", "both"].includes(combination) ? data : "",
          footerImage: ["footer", "both"].includes(combination) ? data : "",
          primary: "#fff099",
          secondary: "#224488",
          headingFont: "Times New Roman",
          bodyFont: "Calibri",
          photoColumns: 1,
          imageSettings: {
            logo: { alignment: "left", width: 100, height: 30, repeat: true },
            headerImage: {
              alignment: "center",
              width: 300,
              height: 60,
              repeat: false,
            },
            footerImage: {
              alignment: "right",
              width: 200,
              height: 40,
              repeat: true,
            },
          },
        },
      };
      i.observations[0]!.review = "approved";
      const asset =
        "Distribution cabinet with auxiliary monitoring and isolation controls "
          .repeat(2)
          .trim();
      i.observations[0]!.reportContent = { ...blankFinding, asset };
      i.observations[0]!.verifiedText = "Long description ".repeat(300);
      const xml = unzipSync(await reportDocx(buildReport(i)));
      const text = new TextDecoder().decode(xml["word/document.xml"]);
      expect(text).toContain("w:cantSplit");
      expect(text).toContain("w:tblHeader");
      expect(text).toContain("continued");
      expect(text).toContain(asset);
      expect(text).toContain("w:titlePg");
      expect(reportHtml(i)).not.toContain(i.observations[0]!.id);
      expect(reportHtml(i)).toContain("color:#111111");
      const header = Object.keys(xml)
        .filter((k) => /^word\/header\d.xml$/.test(k))
        .map((k) => new TextDecoder().decode(xml[k]));
      if (["header", "both"].includes(combination))
        expect(header.filter((s) => s.includes("<w:drawing>"))).toHaveLength(1);
    },
    15000,
  );
it("keeps legacy issued reports on their original renderer", async () => {
  const i = syntheticInspection(randomUUID);
  i.reportDetails = { ...blankDetails, renderVersion: "1" };
  expect(buildReport(i).templateVersion).toBe("impulse-master/1");
  expect(reportHtml(i)).not.toContain("finding-bar");
});

it("gives detail photographs a full row and keeps evidence in order", () => {
  const photos = [{ id: 1 }, { id: 2, large: true }, { id: 3 }, { id: 4 }];
  expect(
    photoRows(photos, 2).map((row) => row.map((photo) => photo.id)),
  ).toEqual([[1], [2], [3, 4]]);
  expect(photoRows(photos, 1)).toHaveLength(4);
});
