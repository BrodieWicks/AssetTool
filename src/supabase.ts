import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { randomUUID } from "expo-crypto";
import { secureSessionStorage } from "./secureSessionStorage";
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
  const { data } = supabase
    ? await supabase.auth.getSession()
    : { data: { session: null } };
  const token = supabase ? data.session?.access_token : "local-demo";
  if (!token) throw new Error("Sign in to use the backend.");
  const response = await fetch(
    `${process.env.EXPO_PUBLIC_API_URL || "http://localhost:8787"}${path}`,
    {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
      signal: AbortSignal.timeout(240000),
    },
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      result.message || `Backend request failed (${response.status}).`,
    );
  return result;
}
