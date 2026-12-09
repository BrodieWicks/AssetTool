import { z } from "zod";
export const settingsSchema = z
  .object({
    provider: z.enum(["mock", "openai"]),
    model: z.string().max(120),
    transcriptionModel: z.string().max(120),
    reasoningEffort: z.enum(["none", "low", "medium", "high"]).optional(),
    inputUsdPerMillion: z.number().nonnegative().max(1000),
    outputUsdPerMillion: z.number().nonnegative().max(1000),
    audioUsdPerMinute: z.number().nonnegative().max(100),
    organisationBudgetUsd: z.number().nonnegative().max(100000),
    inspectionBudgetUsd: z.number().nonnegative().max(1000),
    maxOperationsPerInspection: z.number().int().min(0).max(1000),
    maxPhotosPerInspection: z.number().int().min(0).max(500),
    maxAudioSecondsPerInspection: z.number().nonnegative().max(36000),
    maxOutputTokens: z.number().int().min(256).max(8000),
  })
  .strict()
  .refine(
    (s) =>
      s.provider === "mock" ||
      (s.model.trim() &&
        s.transcriptionModel.trim() &&
        s.inputUsdPerMillion > 0 &&
        s.outputUsdPerMillion > 0 &&
        s.audioUsdPerMinute > 0),
    "Configure model IDs and current prices before enabling OpenAI.",
  );
export type Settings = z.infer<typeof settingsSchema>;
export const defaultSettings: Settings = {
  provider: "mock",
  model: "",
  transcriptionModel: "",
  inputUsdPerMillion: 0,
  outputUsdPerMillion: 0,
  audioUsdPerMinute: 0,
  organisationBudgetUsd: 2,
  inspectionBudgetUsd: 0.25,
  maxOperationsPerInspection: 10,
  maxPhotosPerInspection: 3,
  maxAudioSecondsPerInspection: 60,
  maxOutputTokens: 1600,
};
export function environmentSettings(): Settings {
  return settingsSchema.parse({
    ...defaultSettings,
    provider: process.env.AI_PROVIDER || "mock",
    model: process.env.AI_MODEL || "",
    transcriptionModel: process.env.AI_TRANSCRIPTION_MODEL || "",
    inputUsdPerMillion: Number(process.env.AI_INPUT_USD_PER_MILLION || 0),
    outputUsdPerMillion: Number(process.env.AI_OUTPUT_USD_PER_MILLION || 0),
    audioUsdPerMinute: Number(process.env.AI_AUDIO_USD_PER_MINUTE || 0),
  });
}
