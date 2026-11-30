export type ProcessingStage =
  | "local_save"
  | "photo_preparation"
  | "synchronisation"
  | "estimate"
  | "paid_request"
  | "apply_results"
  | "persist_report";
const labels: Record<ProcessingStage, string> = {
  local_save: "saving local changes",
  photo_preparation: "preparing photographs",
  synchronisation: "synchronising evidence",
  estimate: "requesting a cost estimate",
  paid_request: "requesting AI processing",
  apply_results: "applying draft results",
  persist_report: "saving the draft report",
};
const ownedFiles =
  "(?:App\\.tsx|supabase\\.ts|requestDeadline\\.ts|blobBytes\\.ts|sync\\.ts|files\\.ts|preparation\\.ts|processingDiagnostics\\.ts|pullInspections\\.ts|index(?:\\.ts|\\.ios|\\.android)?\\.bundle)";
export function safeStackFrames(error: unknown): string[] {
  const stack = error instanceof Error ? error.stack || "" : "";
  // Discard message/URLs/query strings/absolute paths; keep known basenames and
  // numeric source locations only. Never log the original Error or its cause.
  return stack
    .split("\n")
    .slice(1)
    .flatMap((line) => {
      const match = new RegExp(
        `(${ownedFiles})(?:\\?[^\\s)]*?)?:(\\d+):(\\d+)`,
      ).exec(line);
      return match ? [`${match[1]}:${match[2]}:${match[3]}`] : [];
    })
    .slice(0, 12);
}
export class ApiRequestError extends Error {
  readonly frames: string[];
  constructor(
    public phase: "session" | "send" | "response" | "backend",
    public code: string,
    public requestMayHaveReachedServer: boolean,
    error?: unknown,
    public status?: number,
  ) {
    super(`Backend request failed during ${phase} (${code}).`);
    this.name = "ApiRequestError";
    this.frames = safeStackFrames(error);
  }
}
export function processingFailure(stage: ProcessingStage, error: unknown) {
  const type =
    error instanceof Error &&
    ["TypeError", "RangeError", "Error", "ApiRequestError"].includes(error.name)
      ? error.name
      : "Error";
  const diagnostic = {
    stage,
    errorType: type,
    code:
      error instanceof ApiRequestError ? error.code : "local_operation_failed",
    apiPhase: error instanceof ApiRequestError ? error.phase : undefined,
    status: error instanceof ApiRequestError ? error.status : undefined,
    requestMayHaveReachedServer:
      error instanceof ApiRequestError
        ? error.requestMayHaveReachedServer
        : undefined,
    stackFrames:
      error instanceof ApiRequestError ? error.frames : safeStackFrames(error),
    runtime: {
      abortController: typeof AbortController === "function",
      abortSignalTimeout:
        typeof AbortSignal !== "undefined" &&
        typeof AbortSignal.timeout === "function",
      blobArrayBuffer:
        typeof Blob !== "undefined" &&
        typeof Blob.prototype.arrayBuffer === "function",
      fileReader:
        typeof FileReader !== "undefined" &&
        typeof FileReader.prototype.readAsDataURL === "function",
    },
  };
  const detail =
    error instanceof ApiRequestError
      ? `Backend ${error.phase}: ${error.code}${error.status ? ` (HTTP ${error.status})` : ""}.`
      : type === "TypeError"
        ? "A runtime operation failed."
        : "The operation could not complete.";
  return {
    diagnostic,
    message: `Processing failed while ${labels[stage]}. ${detail} Original evidence remains saved. No request was retried automatically. Request a fresh estimate only when you choose to continue.`,
  };
}
