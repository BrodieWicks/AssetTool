import { z } from "zod";
export const brandingSchema = z
  .object({
    companyName: z.string().max(200),
    reportTitle: z.string().max(200),
    primary: z.string().regex(/^#[0-9a-f]{6}$/i),
    secondary: z.string().regex(/^#[0-9a-f]{6}$/i),
    headingFont: z.enum(["Arial", "Calibri", "Times New Roman"]),
    bodyFont: z.enum(["Arial", "Calibri", "Times New Roman"]),
    abn: z.string().max(100),
    contact: z.string().max(1000),
    footer: z.string().max(1000),
    disclaimers: z.string().max(6000),
    logo: z.string().max(6000000),
    headerImage: z.string().max(6000000),
    version: z.number().int().positive(),
  })
  .strict();
export type Branding = z.infer<typeof brandingSchema>;
export const defaultBranding: Branding = {
  companyName: "",
  reportTitle: "Inspection report",
  primary: "#173E3B",
  secondary: "#17675A",
  headingFont: "Arial",
  bodyFont: "Arial",
  abn: "",
  contact: "",
  footer: "",
  disclaimers: "",
  logo: "",
  headerImage: "",
  version: 1,
};
export const reportDetailsSchema = z
  .object({
    reference: z.string().max(150),
    inspector: z.string().max(200),
    inspectionDate: z.string().max(50),
    scope: z.string().max(12000),
    limitations: z.string().max(12000),
    reviewedAt: z.string().nullable(),
    revision: z.number().int().positive(),
    groupBy: z.enum(["location", "asset", "category"]),
    branding: brandingSchema.optional(),
  })
  .strict();
export const findingContentSchema = z
  .object({
    asset: z.string().max(200),
    category: z.string().max(200),
    actions: z.string().max(6000),
    limitations: z.string().max(6000),
    captions: z.record(z.string(), z.string().max(1000)),
  })
  .strict();
export const blankFinding: z.infer<typeof findingContentSchema> = {
  asset: "",
  category: "",
  actions: "",
  limitations: "",
  captions: {},
};
export const blankDetails: z.infer<typeof reportDetailsSchema> = {
  reference: "",
  inspector: "",
  inspectionDate: "",
  scope: "",
  limitations: "",
  reviewedAt: null,
  revision: 1,
  groupBy: "location" as const,
};
export const templateVersion = "impulse-master/1";
export type Plan = "basic" | "professional" | "business";
// Explicit capability seam; no billing or inferred subscription upgrades.
export const entitlements: Record<Plan, readonly string[]> = {
  basic: ["pdf", "docx", "master"],
  professional: ["pdf", "docx", "master", "branding"],
  business: [
    "pdf",
    "docx",
    "master",
    "branding",
    "custom-templates",
    "google-docs",
  ],
};
export const reportTemplates = [
  { id: "master", version: templateVersion, label: "Impulse master" },
] as const;
