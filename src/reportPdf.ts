import {
  imageKeys,
  imageOptions,
  fit,
  reportMargins,
  brandingSize,
} from "./reportLayout";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ReportDocument } from "./reportModel";
// Native WebKit lacks reliable CSS margin boxes. Stamp page fields after print.
// The full custom footer remains editable in Word and appears after the native PDF body.
export async function stampReportPdf(bytes: Uint8Array, r: ReportDocument) {
  const pdf = await PDFDocument.load(bytes),
    font = await pdf.embedFont(StandardFonts.Helvetica),
    pages = pdf.getPages();
  const raw = `${r.branding.companyName} | ${r.reference} · Revision ${r.revision}`;
  let text = raw;
  try {
    font.encodeText(text);
  } catch {
    text = raw.replace(/[^\x20-\x7e]/g, " ");
  }
  while (font.widthOfTextAtSize(text, 7) > pages[0]!.getWidth() - 180)
    text = text.slice(0, -2);
  for (const [n, page] of pages.entries()) {
    page.drawText(text, {
      x: 54,
      y: 25,
      size: 7,
      font,
      color: rgb(0.3, 0.38, 0.36),
    });
    if (r.branding.pageNumbers !== false)
      page.drawText(`Page ${n + 1} of ${pages.length}`, {
        x: page.getWidth() - 100,
        y: 25,
        size: 8,
        font,
        color: rgb(0.3, 0.38, 0.36),
      });
  }
  for (const key of imageKeys) {
    const value = r.branding[key];
    if (!value?.startsWith("data:image/")) continue;
    const opt = imageOptions(r.branding, key),
      raw = Uint8Array.from(atob(value.split(",")[1]!), (c) => c.charCodeAt(0));
    const im = value.startsWith("data:image/png")
      ? await pdf.embedPng(raw)
      : await pdf.embedJpg(raw);
    const size = fit(im.width, im.height, opt.width * 0.75, opt.height * 0.75);
    for (const [n, page] of pages.entries()) {
      if (n && !opt.repeat) continue;
      const x =
        opt.alignment === "right"
          ? page.getWidth() - 54 - size.width
          : opt.alignment === "center"
            ? (page.getWidth() - size.width) / 2
            : 54;
      const offset =
        key === "headerImage" && r.branding.logo
          ? (brandingSize(r.branding, "logo", 0.75)?.height || 0) + 5
          : 0;
      const y =
        key === "footerImage"
          ? reportMargins(r.branding).bottom - size.height - 8
          : page.getHeight() - 12 - offset - size.height;
      page.drawImage(im, { x, y, ...size });
    }
  }
  return new Uint8Array(await pdf.save());
}
