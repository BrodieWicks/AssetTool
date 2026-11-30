export class RequestDeadlineError extends Error {
  constructor() {
    super(
      "Request timed out; server outcome may be unknown. No automatic retry was made.",
    );
    this.name = "RequestDeadlineError";
  }
}
export class RequestCancelledError extends Error {
  constructor() {
    super(
      "Request cancelled; server outcome may be unknown. No automatic retry was made.",
    );
    this.name = "RequestCancelledError";
  }
}
// No AbortSignal static helpers or abort reasons. Timer covers body parsing too.
export async function withRequestDeadline<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  milliseconds: number,
  external?: AbortSignal | null,
): Promise<T> {
  const controller = new AbortController();
  let expired = false;
  const cancel = () => controller.abort();
  external?.addEventListener("abort", cancel);
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, milliseconds);
  try {
    if (external?.aborted) throw new RequestCancelledError();
    return await operation(controller.signal);
  } catch (error) {
    if (expired) throw new RequestDeadlineError();
    if (external?.aborted) throw new RequestCancelledError();
    throw error;
  } finally {
    clearTimeout(timer);
    external?.removeEventListener("abort", cancel);
  }
}
