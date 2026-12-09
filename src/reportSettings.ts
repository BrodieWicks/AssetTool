import { z } from "zod";
import {
  brandingSchema,
  reportDetailsSchema,
  findingContentSchema,
} from "./domain";
export {
  brandingSchema,
  reportDetailsSchema,
  findingContentSchema,
} from "./domain";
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
export const templateVersion = "impulse-master/2";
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
    "header-footer-images",
    "google-docs",
  ],
};
export const reportTemplates = [
  { id: "master", version: templateVersion, label: "Impulse master" },
] as const;
