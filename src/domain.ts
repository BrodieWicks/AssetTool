import { z } from "zod";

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
    reviewRequired: z.literal(true),
  })
  .strict();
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
    synthetic: z.boolean(),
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
// Factual findings are verbatim inspector text. AI may categorise or assess image usability,
// but cannot author defect statements, measurements, condition grades or compliance findings.
export function validateSuggestion(
  value: unknown,
  observation: Observation,
): Suggestion {
  const suggestion = suggestionSchema.parse(value);
  if (suggestion.sourceQuote !== observation.text)
    throw new Error("AI altered or invented inspector evidence.");
  const ids = observation.evidence
    .filter((e) => e.kind === "photo")
    .map((e) => e.id)
    .sort();
  if (
    JSON.stringify(
      suggestion.evidenceChecks.map((e) => e.evidenceId).sort(),
    ) !== JSON.stringify(ids)
  )
    throw new Error("Invalid evidence references.");
  return suggestion;
}
export function mockSuggestion(o: Observation): Suggestion {
  return {
    category: "requires-review",
    sourceQuote: o.text,
    evidenceChecks: o.evidence
      .filter((e) => e.kind === "photo")
      .map((e) => ({ evidenceId: e.id, visibility: "not-assessed" })),
    reviewRequired: true,
  };
}
export function draftSummary(i: Inspection): string {
  return `${i.templateConfiguration.name} at ${i.site || "site not entered"}. ${i.observations.length} recorded observation(s). Findings require inspector review. No condition or compliance assessment is inferred.`;
}
