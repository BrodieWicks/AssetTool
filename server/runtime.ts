import { mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createApp } from "./app.js";
import { environmentSettings } from "./config.js";
import { MockProvider, OpenAIProvider } from "./providers.js";
import { Processor } from "./processing.js";
import { ProcessingError, SqliteStore, SupabaseStore } from "./store.js";
import { DEMO_ORG } from "../src/domain.js";
import { prepareEvidence } from "./evidence.js";
import { environmentPolicy } from "./policy.js";

export async function createConfiguredApp() {
  const local = (process.env.SERVER_MODE || "local") === "local";
  if (process.env.VERCEL && (local || process.env.SERVER_MODE !== "supabase"))
    throw new Error(
      "Vercel requires explicit Supabase mode; local demo authentication is forbidden.",
    );
  if (local && (process.env.AI_PROVIDER || "mock") !== "mock")
    throw new Error(
      "Local server supports mock only. Use Supabase authentication for paid processing.",
    );
  const supabase = local
    ? null
    : createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        {
          auth: { persistSession: false, autoRefreshToken: false },
          global: {
            fetch: (input, init) =>
              fetch(input, {
                ...init,
                signal: AbortSignal.any([
                  AbortSignal.timeout(15_000),
                  ...(init?.signal ? [init.signal] : []),
                ]),
              }),
          },
        },
      );
  if (local) mkdirSync("server-data", { recursive: true });
  const store = supabase
    ? new SupabaseStore(supabase)
    : new SqliteStore("server-data/processing.db", environmentSettings());
  const processor = new Processor(store, (s) =>
    s.provider === "mock"
      ? new MockProvider()
      : new OpenAIProvider(process.env.OPENAI_API_KEY || ""),
  );
  const app = await createApp({
    store,
    processor,
    policy: environmentPolicy(),
    // Presence only: never return, hash, log, or validate the credential through
    // a provider request during deployment readiness checks.
    openAIKeyConfigured: () => !local && !!process.env.OPENAI_API_KEY?.trim(),
    providerCheck: local
      ? undefined
      : (s) =>
          new OpenAIProvider(process.env.OPENAI_API_KEY || "").checkModels(s),
    readiness: async () => {
      if (!supabase) {
        await store.usage(DEMO_ORG);
        return;
      }
      // This table has no anonymous grant. A successful bounded server-side read
      // verifies the deployed credential's database access without returning data.
      const { error } = await supabase
        .from("ai_settings")
        .select("organisation_id")
        .limit(1);
      if (error) throw new Error("Supabase connectivity is unavailable.");
    },
    authenticate: async (token, org) => {
      if (!supabase) {
        if (token !== "local-demo" || org !== DEMO_ORG)
          throw new ProcessingError(
            "unauthenticated",
            "Invalid local session.",
            401,
          );
        return { organisationId: org, userId: "local-demo", role: "admin" };
      }
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user)
        throw new ProcessingError("unauthenticated", "Session expired.", 401);
      const { data: member } = await supabase
        .from("organisation_members")
        .select("role")
        .eq("organisation_id", org)
        .eq("user_id", data.user.id)
        .single();
      if (!member)
        throw new ProcessingError(
          "forbidden",
          "Organisation membership required.",
          403,
        );
      return { organisationId: org, userId: data.user.id, role: member.role };
    },
    loadInspection: async (id, identity) => {
      if (!supabase)
        throw new ProcessingError(
          "local_only",
          "Use the offline mock workflow in the app. The local server provides demo administration only.",
          400,
        );
      const { data, error } = await supabase
        .from("inspections")
        .select("document")
        .eq("id", id)
        .eq("organisation_id", identity.organisationId)
        .single();
      if (error)
        throw new ProcessingError("not_found", "Inspection not found.", 404);
      return data.document;
    },
    prepare: async (i, id, includePhotos) =>
      supabase
        ? prepareEvidence(
            supabase,
            i,
            i.observations.find((o) => o.id === id)!,
            includePhotos,
          )
        : { photos: [], audio: [] },
  });
  return app;
}
