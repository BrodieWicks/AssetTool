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
    footerImage: z.string().max(6000000).optional(),
    imageSettings: z
      .record(
        z.enum(["logo", "headerImage", "footerImage"]),
        z
          .object({
            alignment: z.enum(["left", "center", "right"]),
            width: z.number().min(40).max(640),
            height: z.number().min(20).max(120),
            repeat: z.boolean(),
            original: z.string().max(1000).optional(),
          })
          .strict(),
      )
      .optional(),
    photoColumns: z.union([z.literal(1), z.literal(2)]).optional(),
    showCompanyDetails: z.boolean().optional(),
    showFooterText: z.boolean().optional(),
    pageNumbers: z.boolean().optional(),
    version: z.number().int().positive(),
  })
  .strict();
export const reportDetailsSchema = z
  .object({
    renderVersion: z.enum(["1", "2"]).optional(),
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
    largePhotos: z.array(z.uuid()).max(20).optional(),
    captions: z.record(z.string(), z.string().max(1000)),
  })
  .strict();

export const templateIds = [
  "general",
  "industrial",
  "residential",
  "construction",
] as const;
export const categories = [
  "general",
  "asset",
  "building",
  "workmanship",
  "requires-review",
] as const;
export const templates = [
  {
    id: "general",
    name: "General inspection",
    categories: ["general", "requires-review"],
  },
  {
    id: "industrial",
    name: "Industrial asset inspection",
    categories: ["asset", "general", "requires-review"],
  },
  {
    id: "residential",
    name: "Residential property inspection",
    categories: ["building", "general", "requires-review"],
  },
  {
    id: "construction",
    name: "Construction defect inspection",
    categories: ["workmanship", "building", "requires-review"],
  },
] as const;

const locationSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().nonnegative().nullable(),
    timestamp: z.iso.datetime().optional(),
    provenance: z
      .enum([
        "recent-device-reading",
        "device-reading",
        "legacy-device-reading",
      ])
      .optional(),
  })
  .strict();
export const evidenceSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(["photo", "audio"]),
    originalUri: z.string(),
    aiUri: z.string().nullable(),
    capturedAt: z.iso.datetime(),
    location: locationSchema.nullable(),
    durationSeconds: z.number().nonnegative(),
    mimeType: z.string(),
    originalPath: z.string().nullable(),
    aiPath: z.string().nullable(),
    sha256: z.string(),
    width: z.number().nonnegative(),
    height: z.number().nonnegative(),
    synthetic: z.boolean(),
    preparation: z.enum(["pending", "ready", "failed"]).optional(),
    preparationError: z.string().max(1000).nullable().optional(),
  })
  .strict();
export const suggestionSchema = z
  .object({
    category: z.enum(categories),
    sourceQuote: z.string().max(6000),
    evidenceChecks: z
      .array(
        z
          .object({
            evidenceId: z.uuid(),
            visibility: z.enum([
              "clear",
              "limited",
              "unusable",
              "not-assessed",
            ]),
          })
          .strict(),
      )
      .max(20),
    professionalDescription: z.string().max(6000).optional(),
    likelyAssetType: z.string().max(200).nullable().optional(),
    executiveSummary: z.string().max(2000).optional(),
    reportSection: z.string().max(200).optional(),
    groupLabel: z.string().max(200).optional(),
    followUpActions: z.array(z.string().max(600)).max(10).optional(),
    supportingEvidenceIds: z.array(z.uuid()).max(20).optional(),
    limitations: z.array(z.string().max(500)).max(10).optional(),
    reviewRequired: z.literal(true),
  })
  .strict();
export const providerSuggestionSchema = suggestionSchema.required();
export const observationSchema = z
  .object({
    id: z.uuid(),
    area: z.string().max(120),
    room: z.string().max(120),
    asset: z.string().max(120),
    text: z.string().max(6000),
    evidence: z.array(evidenceSchema).max(20),
    suggestion: suggestionSchema.nullable(),
    review: z.enum(["pending", "approved", "rejected"]),
    verifiedText: z.string().max(12000),
    reportContent: findingContentSchema.optional(),
    reviewedAt: z.iso.datetime().nullable(),
    transcript: z.string().max(12000),
    generation: z.number().int().nonnegative(),
  })
  .strict();
export const inspectionSchema = z
  .object({
    id: z.uuid(),
    organisationId: z.uuid(),
    customer: z.string().max(200),
    site: z.string().max(300),
    template: z.string().min(1).max(100),
    templateConfiguration: z
      .object({
        name: z.string().max(150),
        brand: z.string().max(150),
        reportTitle: z.string().max(150),
      })
      .strict(),
    description: z.string().max(4000),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    status: z.enum(["capturing", "finished", "review", "approved"]),
    observations: z.array(observationSchema).max(100),
    reportSummary: z.string().max(12000),
    reportDetails: reportDetailsSchema.optional(),
    synthetic: z.boolean(),
    localImport: z
      .object({
        sourceInspectionId: z.uuid(),
        sourceOrganisationId: z.uuid(),
        importedAt: z.iso.datetime(),
        suggestionsOrigin: z.literal("local-mock"),
      })
      .strict()
      .optional(),
  })
  .strict();
export type Inspection = z.infer<typeof inspectionSchema>;
export type Observation = z.infer<typeof observationSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export type Suggestion = z.infer<typeof suggestionSchema>;
export type Location = z.infer<typeof locationSchema>;
export const DEMO_ORG = "00000000-0000-4000-8000-000000000001";
export const UsageSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  audioSeconds: z.number().nonnegative(),
  estimatedUsd: z.number().nonnegative(),
  tokenReporting: z.enum(["reported", "unavailable"]).optional(),
  providerResponseId: z.string().nullable().optional(),
});
export type Usage = z.infer<typeof UsageSchema>;
export const emptyUsage = (): Usage => ({
  inputTokens: 0,
  outputTokens: 0,
  audioSeconds: 0,
  estimatedUsd: 0,
});
export function newInspection(
  id: string,
  organisationId = DEMO_ORG,
): Inspection {
  const now = new Date().toISOString();
  return {
    id,
    organisationId,
    customer: "",
    site: "",
    template: "general",
    templateConfiguration: {
      name: "General inspection",
      brand: "IMPULSE ENGINEERING",
      reportTitle: "Inspection report",
    },
    description: "",
    createdAt: now,
    updatedAt: now,
    status: "capturing",
    observations: [],
    reportSummary: "",
    synthetic: false,
  };
}
export function newObservation(
  id: string,
  labels = { area: "", room: "", asset: "" },
): Observation {
  return {
    id,
    ...labels,
    text: "",
    evidence: [],
    suggestion: null,
    review: "pending",
    verifiedText: "",
    reviewedAt: null,
    transcript: "",
    generation: 0,
  };
}
export function reviewObservation(
  o: Observation,
  action: "approved" | "rejected",
  text: string,
): Observation {
  if (action === "approved" && !text.trim())
    throw new Error("Enter the inspector-verified finding before approval.");
  return {
    ...o,
    review: action,
    verifiedText: action === "approved" ? text : "",
    reviewedAt: new Date().toISOString(),
  };
}
export class SuggestionValidationError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
// Preserve the original quote; richer descriptions remain evidence-linked, unverified drafts.
export function validateSuggestion(
  value: unknown,
  observation: Observation,
): Suggestion {
  const suggestion = suggestionSchema.parse(value);
  if (suggestion.sourceQuote !== observation.text)
    throw new SuggestionValidationError(
      "source_quote_changed",
      "AI altered or invented inspector evidence.",
    );
  const ids = observation.evidence
    .filter((e) => e.kind === "photo")
    .map((e) => e.id)
    .sort();
  if (
    JSON.stringify(
      suggestion.evidenceChecks.map((e) => e.evidenceId).sort(),
    ) !== JSON.stringify(ids)
  )
    throw new SuggestionValidationError(
      "photo_evidence_mismatch",
      "Invalid evidence references.",
    );
  const refs = new Set(observation.evidence.map((e) => e.id));
  if (suggestion.supportingEvidenceIds?.some((id) => !refs.has(id)))
    throw new SuggestionValidationError(
      "supporting_evidence_mismatch",
      "Invalid supporting evidence references.",
    );
  if (
    !observation.text.trim() &&
    !observation.transcript.trim() &&
    !refs.size &&
    suggestion.professionalDescription?.trim()
  )
    throw new SuggestionValidationError(
      "unsupported_finding",
      "Unsupported finding without evidence.",
    );
  const generated = [
    suggestion.professionalDescription,
    suggestion.executiveSummary,
    suggestion.likelyAssetType,
    suggestion.reportSection,
    suggestion.groupLabel,
    ...(suggestion.followUpActions || []),
  ]
    .filter(Boolean)
    .join(" ");
  const supplied = observation.text + " " + observation.transcript;
  const measurements: string[] =
    generated.match(
      /\b\d+(?:\.\d+)?\s*(?:mm|cm|metres?|meters?|m²|m2|kpa|mpa|°c|kg|kn)\b/gi,
    ) || [];
  if (
    measurements.some((m) => !supplied.toLowerCase().includes(m.toLowerCase()))
  )
    throw new SuggestionValidationError(
      "unsupported_measurement",
      "AI introduced an unsupported measurement.",
    );
  if (
    /\b(?:is compliant|is noncompliant|non-compliant|tenant is liable|tenant is responsible|condition rating\s*[:=]?\s*\d|(?:minor|major|severe) defect)\b/i.test(
      generated,
    )
  )
    throw new SuggestionValidationError(
      "restricted_conclusion",
      "AI introduced a restricted engineering or liability conclusion.",
    );
  return suggestion;
}
export function mockSuggestion(o: Observation): Suggestion {
  return {
    category: "requires-review",
    sourceQuote: o.text,
    professionalDescription: o.text,
    likelyAssetType: o.asset || null,
    executiveSummary:
      o.text || "No inspector text recorded; review original evidence.",
    reportSection: "Inspector observations",
    groupLabel: [o.area, o.room].filter(Boolean).join(" / ") || "Unassigned",
    followUpActions: ["Review original evidence and verify this draft."],
    supportingEvidenceIds: o.evidence.map((e) => e.id),
    limitations: ["Mock mode: photographs and speech have not been analysed."],
    evidenceChecks: o.evidence
      .filter((e) => e.kind === "photo")
      .map((e) => ({ evidenceId: e.id, visibility: "not-assessed" })),
    reviewRequired: true,
  };
}
export function draftSummary(i: Inspection): string {
  return `${i.templateConfiguration.name} at ${i.site || "site not entered"}. ${i.observations.length} recorded observation(s). Findings require inspector review. No condition or compliance assessment is inferred.`;
}
