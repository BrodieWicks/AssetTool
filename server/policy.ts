import { z } from "zod";
import { defaultSettings, type Settings } from "./config.js";
import { ProcessingError } from "./store.js";

const ceilingKeys = [
  "organisationBudgetUsd",
  "inspectionBudgetUsd",
  "maxOperationsPerInspection",
  "maxPhotosPerInspection",
  "maxAudioSecondsPerInspection",
] as const;
export interface ProcessingPolicy {
  paidProcessingEnabled: boolean;
  firstPaidTestApproved: boolean;
  ceilings: Pick<Settings, (typeof ceilingKeys)[number]>;
}
// Deployment-level ceilings cannot be raised from the mobile administrator UI.
// Changing them requires a deliberate backend configuration change/redeployment.
export function environmentPolicy(): ProcessingPolicy {
  const nonnegative = z.coerce.number().finite().nonnegative();
  return {
    paidProcessingEnabled:
      z
        .enum(["true", "false"])
        .parse(process.env.AI_ALLOW_PAID_PROCESSING || "false") === "true",
    firstPaidTestApproved:
      z
        .enum(["true", "false"])
        .parse(process.env.AI_FIRST_PAID_TEST_APPROVED || "false") === "true",
    ceilings: {
      organisationBudgetUsd: nonnegative.parse(
        process.env.AI_MAX_ORGANISATION_USD ?? 2,
      ),
      inspectionBudgetUsd: nonnegative.parse(
        process.env.AI_MAX_INSPECTION_USD ?? 0.25,
      ),
      maxOperationsPerInspection: nonnegative
        .int()
        .parse(process.env.AI_MAX_OPERATIONS ?? 10),
      maxPhotosPerInspection: nonnegative
        .int()
        .parse(process.env.AI_MAX_PHOTOS ?? 3),
      maxAudioSecondsPerInspection: nonnegative.parse(
        process.env.AI_MAX_AUDIO_SECONDS ?? 60,
      ),
    },
  };
}
export const developmentPolicy: ProcessingPolicy = {
  paidProcessingEnabled: false,
  firstPaidTestApproved: false,
  ceilings: defaultSettings,
};
export function enforcePolicy(
  settings: Settings,
  policy: ProcessingPolicy,
  dispatch = false,
) {
  if (ceilingKeys.some((key) => settings[key] > policy.ceilings[key]))
    throw new ProcessingError(
      "deployment_limit",
      "Organisation settings exceed the backend testing limits. Lower them before processing.",
      429,
    );
  if (dispatch && settings.provider !== "mock" && !policy.paidProcessingEnabled)
    throw new ProcessingError(
      "paid_processing_disabled",
      "Paid processing is disabled on this backend. Infrastructure verification and owner approval are required before enabling it.",
      403,
    );
}

export function requireFirstPaidTestApproval(
  settings: Settings,
  policy: ProcessingPolicy,
) {
  if (settings.provider !== "mock" && !policy.firstPaidTestApproved)
    throw new ProcessingError(
      "first_paid_test_not_approved",
      "Live AI is configured. The owner must explicitly approve the first paid inspection test before dispatch is unlocked.",
      403,
    );
}

// Stop before reserving another operation. Completed jobs remain cached; repeating
// the explicit request resumes them without redispatch. Never race/abandon a paid call.
export function requestDeadline(now: () => number = Date.now) {
  const deadline = now() + 180_000;
  return (providerDispatch = false) => {
    if (now() + (providerDispatch ? 110_000 : 0) >= deadline)
      throw new ProcessingError(
        "processing_paused",
        "Processing paused before another operation to respect the request duration. Request a fresh estimate and continue; completed operations remain cached.",
        409,
      );
  };
}
