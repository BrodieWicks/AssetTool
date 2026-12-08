import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  Header,
  Footer,
  PageNumber,
  ImageRun,
  AlignmentType,
} from "docx";
import type { ReportDocument } from "./reportModel";
export async function reportDocx(
  r: ReportDocument,
  images: Record<string, Uint8Array> = {},
): Promise<Uint8Array> {
  const b = r.branding,
    primary = b.primary.slice(1),
    secondary = b.secondary.slice(1);
  const p = (
    text: string,
    heading?: (typeof HeadingLevel)[keyof typeof HeadingLevel],
    keepNext = false,
  ) =>
    new Paragraph({
      text: text || "Not provided",
      heading,
      spacing: { after: 140 },
      widowControl: true,
      keepNext: keepNext || !!heading,
    });
  const h = (text: string) => p(text, HeadingLevel.HEADING_1);
  const table = (rows: string[][], head = false) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: rows.map(
        (row, n) =>
          new TableRow({
            tableHeader: head && n === 0,
            children: row.map(
              (text) =>
                new TableCell({
                  shading: head && n === 0 ? { fill: primary } : undefined,
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text,
                          color: head && n === 0 ? "FFFFFF" : undefined,
                          bold: head && n === 0,
                        }),
                      ],
                    }),
                  ],
                }),
            ),
          }),
      ),
    });
  const decode = (s: string) => {
    const m = /^data:image\/(jpeg|png);base64,([a-z0-9+/=]+)$/i.exec(s);
    if (!m) return null;
    const binary = atob(m[2]!);
    return {
      type: m[1] === "png" ? ("png" as const) : ("jpg" as const),
      data: Uint8Array.from(binary, (c) => c.charCodeAt(0)),
    };
  };
  const brandingImage = (s: string, width: number, height: number) => {
    const im = decode(s);
    if (im) {
      const bytes = im.data;
      let w = width,
        h = height;
      if (im.type === "png" && bytes.length >= 24) {
        const v = new DataView(
          bytes.buffer,
          bytes.byteOffset,
          bytes.byteLength,
        );
        w = v.getUint32(16);
        h = v.getUint32(20);
      } else if (im.type === "jpg") {
        for (let pos = 2; pos + 9 < bytes.length;) {
          if (bytes[pos] !== 255) break;
          const marker = bytes[pos + 1]!,
            len = (bytes[pos + 2]! << 8) + bytes[pos + 3]!;
          if ([192, 193, 194].includes(marker)) {
            h = (bytes[pos + 5]! << 8) + bytes[pos + 6]!;
            w = (bytes[pos + 7]! << 8) + bytes[pos + 8]!;
            break;
          }
          if (len < 2) break;
          pos += len + 2;
        }
      }
      if (w > 0 && h > 0) {
        const scale = Math.min(width / w, height / h, 1);
        width = Math.round(w * scale);
        height = Math.round(h * scale);
      }
    }
    return im
      ? [
          new Paragraph({
            children: [
              new ImageRun({ ...im, transformation: { width, height } }),
            ],
          }),
        ]
      : [];
  };
  const children: (Paragraph | Table)[] = [
    ...brandingImage(b.headerImage, 640, 110),
    p("FIELD INSPECTION / REPORT"),
    p(r.title, HeadingLevel.TITLE),
    p(r.site),
    p(
      `${r.synthetic ? "SYNTHETIC EXAMPLE · " : ""}${r.issued ? "INSPECTOR REVIEWED" : "DRAFT · REVIEW REQUIRED"} · Revision ${r.revision}`,
    ),
    table([
      ["Client", r.client],
      ["Site / address", r.site],
      ["Inspection date", r.date],
      ["Prepared / reviewed by", r.inspector],
      ["Report reference", r.reference],
    ]),
    h("01 Executive summary"),
    p(r.summary),
    h("02 Scope and limitations"),
    p(r.scope),
    p(r.limitations),
    h("03 Findings overview"),
    p(
      `${r.findings.length} inspector-approved findings. ${r.pending} pending and ${r.rejected} rejected observations excluded.`,
    ),
    table(
      [
        ["Ref.", "Area / asset", "Verified finding", "Reviewed action"],
        ...r.findings.map((f) => [
          f.reference,
          [f.location, f.asset].filter(Boolean).join(" / "),
          f.description.length > 180
            ? f.description.slice(0, 180) + "…"
            : f.description,
          f.actions.length > 120 ? f.actions.slice(0, 120) + "…" : f.actions,
        ]),
      ],
      true,
    ),
  ];
  for (const group of new Set(r.findings.map((f) => f.group))) {
    children.push(h(group));
    for (const f of r.findings.filter((f) => f.group === group)) {
      children.push(
        p(
          `${f.reference} | ${f.location || f.asset || "Finding"}`,
          HeadingLevel.HEADING_2,
        ),
        p(
          "VERIFIED BY INSPECTOR" +
            (f.category ? " · " + f.category : "") +
            (f.asset ? " · " + f.asset : ""),
        ),
        p(f.description),
      );
      if (f.actions)
        children.push(
          p("Recommended action · reviewed", HeadingLevel.HEADING_2),
          p(f.actions),
        );
      if (f.limitations)
        children.push(
          p("Finding-specific limitations", HeadingLevel.HEADING_2),
          p(f.limitations),
        );
      for (const photo of f.photos) {
        const data = images[photo.id];
        if (data) {
          const scale = Math.min(
            640 / (photo.width || 640),
            270 / (photo.height || 320),
            1,
          );
          children.push(
            new Paragraph({
              keepNext: true,
              children: [
                new ImageRun({
                  type: "jpg",
                  data,
                  transformation: {
                    width: Math.round((photo.width || 640) * scale),
                    height: Math.round((photo.height || 320) * scale),
                  },
                }),
              ],
            }),
          );
        } else children.push(p("Photograph unavailable in this export."));
        children.push(p(`${f.reference} · ${photo.caption}`));
      }
    }
  }
  children.push(
    h("04 Review and issue"),
    p(r.inspector, undefined, true),
    p(
      r.reviewedAt
        ? "Reviewed " + r.reviewedAt
        : "Report-level review pending. Unverified AI suggestions are excluded.",
      undefined,
      true,
    ),
    p(b.disclaimers),
  );
  return new Uint8Array(
    await Packer.toArrayBuffer(
      new Document({
        creator: b.companyName,
        title: r.title,
        styles: {
          default: {
            document: {
              run: { font: b.bodyFont, size: 21, color: "263C3B" },
              paragraph: { spacing: { line: 290 } },
            },
            title: {
              run: {
                font: b.headingFont,
                color: primary,
                size: 52,
                bold: true,
              },
            },
            heading1: {
              run: {
                font: b.headingFont,
                color: primary,
                size: 32,
                bold: true,
              },
              paragraph: {
                spacing: { before: 300, after: 160 },
                keepNext: true,
              },
            },
            heading2: {
              run: {
                font: b.headingFont,
                color: secondary,
                size: 25,
                bold: true,
              },
              paragraph: { keepNext: true },
            },
          },
        },
        sections: [
          {
            properties: {
              page: {
                size: { width: 11906, height: 16838 },
                margin: { top: 1531, bottom: 1304, left: 1077, right: 1077 },
              },
            },
            headers: {
              default: new Header({
                children: [
                  ...brandingImage(b.logo, 120, 50),
                  p(b.companyName),
                  ...([b.contact, b.abn].some(Boolean)
                    ? [
                        p(
                          [b.contact, b.abn ? "ABN " + b.abn : ""]
                            .filter(Boolean)
                            .join(" / "),
                        ),
                      ]
                    : []),
                ],
              }),
            },
            footers: {
              default: new Footer({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun(
                        `${b.companyName} | ${r.reference} · Revision ${r.revision} · Page `,
                      ),
                      new TextRun({ children: [PageNumber.CURRENT] }),
                      new TextRun(" of "),
                      new TextRun({ children: [PageNumber.TOTAL_PAGES] }),
                    ],
                  }),
                  p(b.footer),
                ],
              }),
            },
            children,
          },
        ],
      }),
    ),
  );
}
