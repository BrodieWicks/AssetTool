import type { Observation } from "./domain";
export function hasCaptureContent(o: Observation) {
  return (
    o.evidence.length > 0 ||
    !!o.text.trim() ||
    !!o.verifiedText.trim() ||
    !!o.transcript.trim()
  );
}
export function carryCaptureLabels(o?: Observation | null) {
  return { area: o?.area || "", room: o?.room || "", asset: "" };
}

export function amendCapture(
  o: Observation,
  patch: Partial<Observation>,
  invalidate = false,
): Observation {
  return {
    ...o,
    ...patch,
    ...(invalidate
      ? {
          suggestion: null,
          review: "pending" as const,
          verifiedText: "",
          reviewedAt: null,
          transcript: "",
        }
      : {}),
  };
}
