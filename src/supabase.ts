import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { randomUUID } from "expo-crypto";
import { secureSessionStorage } from "./secureSessionStorage";
import {
  withRequestDeadline,
  RequestDeadlineError,
  RequestCancelledError,
} from "./requestDeadline";
import { ApiRequestError } from "./processingDiagnostics";
export const liveMode = process.env.EXPO_PUBLIC_MODE === "supabase";
// Capture intent before the SDK consumes and removes the URL fragment. Never
// retain, log or persist recovery tokens outside the memory-only Auth client.
export const { recoveryIntent, recoveryLinkError } = (() => {
  const fragment =
    Platform.OS === "web" && typeof window !== "undefined"
      ? new URLSearchParams(window.location.hash.slice(1))
      : null;
  return {
    recoveryIntent:
      !!fragment &&
      (fragment.get("type") === "recovery" || fragment.has("error")),
    recoveryLinkError: !!fragment?.has("error"),
  };
})();
const secureStorage = secureSessionStorage(
  {
    getItem: (key: string) => SecureStore.getItemAsync(key),
    setItem: (key: string, value: string) =>
      SecureStore.setItemAsync(key, value),
    removeItem: (key: string) => SecureStore.deleteItemAsync(key),
  },
  randomUUID,
);
// Browser sessions are memory-only; native refresh tokens use OS secure storage.
export const supabase = liveMode
  ? createClient(
      process.env.EXPO_PUBLIC_SUPABASE_URL!,
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: {
          storage: Platform.OS === "web" ? undefined : secureStorage,
          persistSession: Platform.OS !== "web",
          detectSessionInUrl: Platform.OS === "web" && recoveryIntent,
          autoRefreshToken: true,
        },
      },
    )
  : null;
export async function apiRequest(
  path: string,
  org: string,
  options: RequestInit = {},
) {
  let data;
  try {
    const result = supabase
      ? await supabase.auth.getSession()
      : { data: { session: null }, error: null };
    if (result.error) throw result.error;
    data = result.data;
  } catch (error) {
    throw new ApiRequestError("session", "session_unavailable", false, error);
  }
  const token = supabase ? data.session?.access_token : "local-demo";
  if (!token) throw new ApiRequestError("session", "sign_in_required", false);
  const context: { phase: "send" | "response"; dispatched: boolean } = {
    phase: "send",
    dispatched: false,
  };
  try {
    return await withRequestDeadline(
      async (signal) => {
        context.dispatched = true;
        const response = await fetch(
          `${process.env.EXPO_PUBLIC_API_URL || "http://localhost:8787"}${path}`,
          {
            ...options,
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
              ...options.headers,
            },
            signal,
          },
        );
        context.phase = "response";
        const result = await response.json();
        if (!response.ok)
          throw new ApiRequestError(
            "backend",
            safeBackendCode(result.error),
            true,
            undefined,
            response.status,
          );
        return result;
      },
      240000,
      options.signal,
    );
  } catch (error) {
    if (error instanceof ApiRequestError) throw error;
    throw new ApiRequestError(
      context.phase,
      error instanceof RequestDeadlineError
        ? "timeout"
        : error instanceof RequestCancelledError
          ? "cancelled"
          : context.phase === "response"
            ? "invalid_response"
            : "network_failure",
      context.dispatched,
      error,
    );
  }
}
function safeBackendCode(value: unknown) {
  const codes = [
    "unauthenticated",
    "forbidden",
    "estimate_required",
    "first_paid_test_not_approved",
    "paid_processing_disabled",
    "deployment_limit",
    "media_limit",
    "unfinished",
    "processing_paused",
    "invalid_request",
    "internal_error",
    "backend_unavailable",
    "limit",
    "conflict",
    "reconciliation_required",
    "operation_limit",
    "spending_limit",
    "reservation_rejected",
    "missing_upload",
    "invalid_evidence",
    "corrupt_evidence",
    "synthetic_evidence",
    "not_found",
    "transcript_limit",
    "uncertain",
    "processing_failed",
    "local_only",
  ];
  return typeof value === "string" && codes.includes(value)
    ? value
    : "request_rejected";
}
