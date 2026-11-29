import { createClient } from "@supabase/supabase-js";
import { defaultSettings } from "../server/config";
// Run with backend secrets and an EXISTING Auth user UUID. Never expose service key to app.
async function main() {
  const [userId, name = "Impulse Engineering"] = process.argv.slice(2);
  if (!userId)
    throw new Error(
      "Usage: npx tsx --env-file=.env scripts/provision-org.ts <auth-user-uuid> [organisation name]",
    );
  const db = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { data: org, error } = await db
    .from("organisations")
    .insert({ name })
    .select("id")
    .single();
  if (error) throw error;
  const { error: memberError } = await db
    .from("organisation_members")
    .insert({ organisation_id: org.id, user_id: userId, role: "admin" });
  if (memberError) throw memberError;
  const { error: settingsError } = await db
    .from("ai_settings")
    .insert({ organisation_id: org.id, settings: defaultSettings });
  if (settingsError) throw settingsError;
  console.log(`Organisation provisioned: ${org.id}`);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
