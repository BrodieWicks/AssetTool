import assert from "node:assert/strict";

export function guardLiveSubmission(
  submissions: { state: string; inspectionId?: string }[],
  inspectionId: string,
  liabilityUsd: number,
  additionalUsd: number,
) {
  assert(submissions.length < 20, "20-submission assignment limit reached.");
  assert(
    !submissions.some(
      (s) =>
        s.state === "pending" ||
        (s.state === "unknown" &&
          (!s.inspectionId || s.inspectionId === inspectionId)),
    ),
    "Uncertain submission for this inspection requires reconciliation, never retry.",
  );
  assert(
    Number.isFinite(liabilityUsd) &&
      liabilityUsd >= 0 &&
      Number.isFinite(additionalUsd) &&
      additionalUsd >= 0 &&
      liabilityUsd < 1 &&
      liabilityUsd + additionalUsd <= 1,
    "Assignment spend/reservation limit.",
  );
}
