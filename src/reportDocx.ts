import { reportDocx as legacyDocx } from "./reportDocxLegacy";
import {
  imageOptions,
  photoRows,
  reportMargins,
  ink,
  dimensions,
  fit,
  type ImageKey,
} from "./reportLayout";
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
  BorderStyle,
} from "docx";
import type { ReportDocument } from "./reportModel";
export async function reportDocx(
  r: ReportDocument,
  images: Record<string, Uint8Array> = {},
): Promise<Uint8Array> {
  if (r.templateVersion === "impulse-master/1") return legacyDocx(r, images);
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
      borders: {
        top: { style: BorderStyle.NONE },
        bottom: { style: BorderStyle.NONE },
        left: { style: BorderStyle.NONE },
        right: { style: BorderStyle.NONE },
        insideHorizontal: { style: BorderStyle.NONE },
        insideVertical: { style: BorderStyle.NONE },
      },
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: rows.map(
        (row, n) =>
          new TableRow({
            tableHeader: head && n === 0,
            cantSplit: true,
            children: row.map(
              (text) =>
                new TableCell({
                  shading: head && n === 0 ? { fill: primary } : undefined,
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text,
                          color:
                            head && n === 0
                              ? ink(b.primary).slice(1)
                              : undefined,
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
  const children: (Paragraph | Table)[] = [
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
        ["Ref.", "Area / asset", "Finding at a glance"],
        ...r.findings.map((f) => [
          f.reference,
          [f.location, f.asset].filter(Boolean).join(" / "),
          f.description.length > 180
            ? f.description.slice(0, 180) + "…"
            : f.description,
        ]),
      ],
      true,
    ),
  ];
  for (const group of new Set(r.findings.map((f) => f.group))) {
    children.push(h(group));
    for (const f of r.findings.filter((f) => f.group === group)) {
      const bar = new Table({
        borders: {
          top: { style: BorderStyle.NONE },
          bottom: { style: BorderStyle.NONE },
          left: { style: BorderStyle.NONE },
          right: { style: BorderStyle.NONE },
          insideHorizontal: { style: BorderStyle.NONE },
          insideVertical: { style: BorderStyle.NONE },
        },
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: 15, type: WidthType.PERCENTAGE },
                shading: { fill: secondary },
                margins: { top: 130, bottom: 130, left: 130, right: 130 },
                children: [
                  new Paragraph({
                    keepNext: true,
                    children: [
                      new TextRun({
                        text: f.reference,
                        bold: true,
                        size: 26,
                        color: ink(b.secondary).slice(1),
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 85, type: WidthType.PERCENTAGE },
                shading: { fill: primary },
                margins: { top: 130, bottom: 130, left: 150, right: 150 },
                children: [
                  new Paragraph({
                    keepNext: true,
                    children: [
                      new TextRun({
                        text: f.asset || "Reviewed finding",
                        bold: true,
                        size: 26,
                        color: ink(b.primary).slice(1),
                      }),
                    ],
                  }),
                  new Paragraph({
                    keepNext: true,
                    children: [
                      new TextRun({
                        text: [f.location, f.category]
                          .filter(Boolean)
                          .join(" / "),
                        size: 19,
                        color: ink(b.primary).slice(1),
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      });
      children.push(
        new Paragraph({ spacing: { after: 80 }, keepNext: true }),
        bar,
      );
      // Bounded paragraphs keep a reference visible on long continuations.
      const chunks = f.description.match(
        /[\s\S]{1,1000}(?:\s|$)|[\s\S]{1,1000}/g,
      ) || [f.description];
      chunks.forEach((chunk, n) => {
        children.push(
          new Paragraph({
            keepNext: true,
            children: [
              new TextRun({
                text:
                  f.reference + (n ? " / continued" : " / VERIFIED FINDING"),
                bold: true,
                size: 18,
              }),
            ],
          }),
          p(chunk.trim()),
        );
      });
      for (const [label, text] of [
        ["Reviewed action", f.actions],
        ["Limitations", f.limitations],
      ])
        if (text)
          children.push(
            new Table({
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
                insideHorizontal: { style: BorderStyle.NONE },
                insideVertical: { style: BorderStyle.NONE },
              },
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      shading: {
                        fill: label === "Limitations" ? "F2F3F5" : "EAF1F0",
                      },
                      margins: { top: 100, bottom: 100, left: 140, right: 140 },
                      children: [
                        p(f.reference + " / " + label, undefined, true),
                        p(text),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          );
      const photos = f.photos.filter((ph) => images[ph.id]);
      const columns = b.photoColumns || 2;
      for (const row of photoRows(photos, columns)) {
        const fullWidth = columns === 1 || row[0]?.large;
        children.push(
          new Table({
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE },
              insideHorizontal: { style: BorderStyle.NONE },
              insideVertical: { style: BorderStyle.NONE },
            },
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                cantSplit: true,
                children: row.map(
                  (ph) =>
                    new TableCell({
                      width: {
                        size: 100 / row.length,
                        type: WidthType.PERCENTAGE,
                      },
                      margins: { top: 100, bottom: 100, left: 70, right: 70 },
                      children: [
                        new Paragraph({
                          keepNext: true,
                          children: [
                            new ImageRun({
                              type: images[ph.id]![0] === 137 ? "png" : "jpg",
                              data: images[ph.id]!,
                              transformation: fit(
                                ph.width || 640,
                                ph.height || 480,
                                fullWidth ? 620 : 300,
                                fullWidth ? 360 : 220,
                              ),
                            }),
                          ],
                        }),
                        p(f.reference + " / " + ph.caption),
                      ],
                    }),
                ),
              }),
            ],
          }),
        );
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
  const brandImage = (key: ImageKey) => {
    const value = b[key];
    if (!value) return [];
    const opt = imageOptions(b, key);
    const image = decode(value);
    if (!image) return [];
    const { width, height } = dimensions(image.data);
    return [
      new Paragraph({
        alignment:
          opt.alignment === "right"
            ? AlignmentType.RIGHT
            : opt.alignment === "center"
              ? AlignmentType.CENTER
              : AlignmentType.LEFT,
        children: [
          new ImageRun({
            ...image,
            transformation: fit(width, height, opt.width, opt.height),
          }),
        ],
      }),
    ];
  };
  const header = (first: boolean) =>
    new Header({
      children: [
        ...(["logo", "headerImage"] as const).flatMap((key) =>
          first || imageOptions(b, key).repeat ? brandImage(key) : [],
        ),
        ...(b.showCompanyDetails === false
          ? []
          : [p([b.companyName, b.contact, b.abn].filter(Boolean).join(" / "))]),
      ],
    });
  const footer = (first: boolean) =>
    new Footer({
      children: [
        ...(first || imageOptions(b, "footerImage").repeat
          ? brandImage("footerImage")
          : []),
        ...(b.showFooterText === false || !b.footer ? [] : [p(b.footer)]),
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [
            new TextRun(r.reference + " / Revision " + r.revision),
            ...(b.pageNumbers === false
              ? []
              : [
                  new TextRun(" / Page "),
                  new TextRun({ children: [PageNumber.CURRENT] }),
                  new TextRun(" of "),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES] }),
                ]),
          ],
        }),
      ],
    });
  const margins = reportMargins(b);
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
                color: ink(b.primary) === "#111111" ? "263C3B" : primary,
                size: 52,
                bold: true,
              },
            },
            heading1: {
              run: {
                font: b.headingFont,
                color: ink(b.primary) === "#111111" ? "263C3B" : primary,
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
                color: ink(b.secondary) === "#111111" ? "263C3B" : secondary,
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
              titlePage: true,
              page: {
                size: { width: 11906, height: 16838 },
                margin: {
                  top: Math.ceil(margins.top * 20),
                  bottom: Math.ceil(margins.bottom * 20),
                  left: 1077,
                  right: 1077,
                  header: 240,
                  footer: 240,
                },
              },
            },
            headers: { default: header(false), first: header(true) },
            footers: { default: footer(false), first: footer(true) },
            children,
          },
        ],
      }),
    ),
  );
}
