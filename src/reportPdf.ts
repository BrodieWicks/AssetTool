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
    page.drawText(`Page ${n + 1} of ${pages.length}`, {
      x: page.getWidth() - 100,
      y: 25,
      size: 8,
      font,
      color: rgb(0.3, 0.38, 0.36),
    });
  }
  return new Uint8Array(await pdf.save());
}
