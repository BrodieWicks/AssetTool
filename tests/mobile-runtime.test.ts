import { afterEach, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { blobBytes } from "../src/blobBytes";
import { supabaseTransport } from "../src/sync";
import {
  withRequestDeadline,
  RequestDeadlineError,
} from "../src/requestDeadline";
import {
  processingFailure,
  safeStackFrames,
  ApiRequestError,
} from "../src/processingDiagnostics";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(async () => ({
    data: { session: { access_token: "synthetic-token-never-log" } },
    error: null as unknown,
  })),
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));
vi.mock("expo-crypto", () => ({
  randomUUID: () => "11111111-1111-4111-8111-111111111111",
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function nativeBlob(bytes: Uint8Array): Blob {
  // Matches RN's opaque native Blob, which has no arrayBuffer/text method.
  return {
    size: bytes.length,
    type: "application/octet-stream",
    data: { bytes },
  } as unknown as Blob;
}
function nativeReader() {
  class Reader {
    result: string | null = null;
    onload?: () => void;
    onerror?: () => void;
    onabort?: () => void;
    readAsDataURL(blob: any) {
      this.result =
        "data:application/octet-stream;base64," +
        Buffer.from(blob.data.bytes).toString("base64");
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal("FileReader", Reader);
}
it("reproduces RN Blob.arrayBuffer failure and decodes all bytes/padding through FileReader without atob or Buffer in app code", async () => {
  nativeReader();
  vi.stubGlobal("atob", undefined);
  const blob = nativeBlob(new Uint8Array([1]));
  expect(() => blob.arrayBuffer()).toThrow(TypeError);
  for (const size of [0, 1, 2, 3, 4, 255, 256, 257]) {
    const bytes = Uint8Array.from({ length: size }, (_, n) => n % 256);
    expect(await blobBytes(nativeBlob(bytes))).toEqual(bytes);
  }
  expect(await blobBytes(new Blob([new Uint8Array([255, 0, 1])]))).toEqual(
    new Uint8Array([255, 0, 1]),
  );
});
it("recovers duplicate original uploads with a native Blob and rejects mismatched bytes without overwriting evidence", async () => {
  nativeReader();
  const bytes = new Uint8Array([255, 216, 1, 2]);
  let remote = bytes;
  const upload = vi.fn(
    async (_path: string, _body: unknown, _options: { upsert: boolean }) => ({
      error: { statusCode: "409" },
    }),
  );
  const download = vi.fn(async () => ({
    data: nativeBlob(remote),
    error: null,
  }));
  const transport = supabaseTransport(
    { storage: { from: () => ({ upload, download }) } } as any,
    async () => bytes,
    async (b) => createHash("sha256").update(b).digest("hex"),
  );
  await expect(
    transport.upload("private/path", "evidence://original.jpg", "image/jpeg"),
  ).resolves.toBeUndefined();
  remote = new Uint8Array([9]);
  await expect(
    transport.upload("private/path", "evidence://original.jpg", "image/jpeg"),
  ).rejects.toThrow("not overwritten");
  expect(upload).toHaveBeenCalledTimes(2);
  expect(upload.mock.calls[0]![2]).toMatchObject({ upsert: false });
  expect(bytes).toEqual(new Uint8Array([255, 216, 1, 2]));
});
it("cleans deadlines on success without AbortSignal static methods", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("AbortSignal", {});
  expect(
    await withRequestDeadline(
      async (signal) => ({ aborted: signal.aborted }),
      240000,
    ),
  ).toEqual({ aborted: false });
  expect(vi.getTimerCount()).toBe(0);
});
it("aborts the pending operation exactly once at its deadline, with no automatic retry", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("AbortSignal", {});
  const operation = vi.fn(
    (signal: AbortSignal) =>
      new Promise<void>((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(new Error("aborted"))),
      ),
  );
  const request = withRequestDeadline(operation, 240000);
  const failure = expect(request).rejects.toBeInstanceOf(RequestDeadlineError);
  await vi.advanceTimersByTimeAsync(240000);
  await failure;
  expect(operation).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});
it("forwards caller cancellation, cleans listeners and never starts an already cancelled request", async () => {
  const external = new AbortController();
  const remove = vi.spyOn(external.signal, "removeEventListener");
  const request = withRequestDeadline(
    (signal) =>
      new Promise<void>((_r, reject) =>
        signal.addEventListener("abort", () => reject(new Error("cancelled"))),
      ),
    240000,
    external.signal,
  );
  const result = expect(request).rejects.toThrow("No automatic retry");
  external.abort();
  await result;
  expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
  const work = vi.fn();
  await expect(
    withRequestDeadline(work, 240000, external.signal),
  ).rejects.toThrow("cancelled");
  expect(work).not.toHaveBeenCalled();
});
it("requests a free estimate in native mode without AbortSignal.timeout, then reports a paid-request transport failure without retry or sensitive diagnostics", async () => {
  vi.stubEnv("EXPO_PUBLIC_MODE", "supabase");
  vi.stubGlobal("AbortSignal", {});
  const { apiRequest } = await import("../src/supabase");
  const error = new TypeError("secret-key and private evidence://photo.jpg");
  error.stack =
    "TypeError: secret-key\n at upload (file:///private/user/src/sync.ts:132:22)\n processInspection@http://local/index.ts.bundle?token=secret-key:999:40";
  const network = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ estimatedUsd: 0.0176, newOperations: 4 })),
    )
    .mockRejectedValueOnce(error);
  vi.stubGlobal("fetch", network);
  expect(
    await apiRequest("/estimate", "synthetic-org", { method: "POST" }),
  ).toMatchObject({ estimatedUsd: 0.0176 });
  let failure: unknown;
  try {
    await apiRequest("/process", "synthetic-org", { method: "POST" });
  } catch (e) {
    failure = e;
  }
  expect(failure).toBeInstanceOf(ApiRequestError);
  expect(network).toHaveBeenCalledTimes(2);
  const report = processingFailure("paid_request", failure);
  expect(report.diagnostic).toMatchObject({
    stage: "paid_request",
    apiPhase: "send",
    requestMayHaveReachedServer: true,
    stackFrames: ["sync.ts:132:22", "index.ts.bundle:999:40"],
  });
  expect(JSON.stringify(report)).not.toMatch(
    /secret-key|synthetic-token|evidence:\/\/|file:\/\/|http:\/\//,
  );
});
it("retains only known source locations from a diagnostic stack and ignores exception content", () => {
  const error = new TypeError("Bearer credentials and customer notes");
  error.stack =
    "TypeError: Bearer credentials\n at image(file:///private/evidence.jpg:1:2)\n at resize (file:///private/src/files.ts:155:20)\n at processInspection (C:\\private\\App.tsx:960:4)";
  expect(safeStackFrames(error)).toEqual(["files.ts:155:20", "App.tsx:960:4"]);
  const report = processingFailure("synchronisation", error);
  expect(report.message).toContain("synchronising evidence");
  expect(JSON.stringify(report)).not.toMatch(
    /Bearer|credentials|customer|private|evidence\.jpg/,
  );
});
it("keeps the deadline active while the response body is pending and reports invalid JSON without retry", async () => {
  vi.useFakeTimers();
  const { apiRequest } = await import("../src/supabase");
  const network = vi.fn(async (_url: string, init: RequestInit) => ({
    ok: true,
    json: () =>
      new Promise((_resolve, reject) => {
        init.signal!.addEventListener("abort", () =>
          reject(new Error("aborted")),
        );
      }),
  }));
  vi.stubGlobal("fetch", network);
  const pending = apiRequest("/estimate", "synthetic-org");
  const failure = expect(pending).rejects.toMatchObject({
    phase: "response",
    code: "timeout",
  });
  await vi.advanceTimersByTimeAsync(240000);
  await failure;
  expect(network).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
  network.mockResolvedValueOnce({
    ok: true,
    json: async () => {
      throw new SyntaxError("private response");
    },
  });
  await expect(apiRequest("/estimate", "synthetic-org")).rejects.toMatchObject({
    phase: "response",
    code: "invalid_response",
  });
  expect(network).toHaveBeenCalledTimes(2);
  expect(vi.getTimerCount()).toBe(0);
});
