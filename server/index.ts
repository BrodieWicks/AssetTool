import { mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createApp } from "./app";
import { environmentSettings } from "./config";
import { MockProvider, OpenAIProvider } from "./providers";
import { Processor } from "./processing";
import { ProcessingError, SqliteStore, SupabaseStore } from "./store";
import { DEMO_ORG } from "../src/domain";
import { prepareEvidence } from "./evidence";

async function main() {
  const local = (process.env.SERVER_MODE || "local") === "local";
  if (local && (process.env.AI_PROVIDER || "mock") !== "mock")
    throw new Error(
      "Local server supports mock only. Use Supabase authentication for paid processing.",
    );
  const supabase = local
    ? null
    : createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } },
      );
  mkdirSync("server-data", { recursive: true });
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
  const host = local ? "127.0.0.1" : process.env.HOST || "0.0.0.0";
  await app.listen({ port: Number(process.env.PORT || 8787), host });
  console.log(
    `Impulse Inspect backend listening on ${host}:${process.env.PORT || 8787} (${local ? "local mock administration" : "Supabase authenticated"})`,
  );
}
main().catch(() => {
  console.error(
    "Backend failed to start. Check server-only environment configuration.",
  );
  process.exitCode = 1;
});
