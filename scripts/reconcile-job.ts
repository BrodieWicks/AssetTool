import { createClient } from "@supabase/supabase-js";
import { UsageSchema } from "../src/domain";
// Only use after independently verifying provider billing/request history.
// Reconciled unknown jobs become FAILED, so original results can never be invented.
async function main() {
  const [key, input, output, seconds, usd, ...noteParts] =
    process.argv.slice(2);
  const note = noteParts.join(" ");
  if (!key || !note)
    throw new Error(
      "Usage: npx tsx --env-file=.env scripts/reconcile-job.ts <job-key> <input-tokens> <output-tokens> <audio-seconds> <USD> <billing-verification-note>",
    );
  const usage = UsageSchema.parse({
    inputTokens: Number(input),
    outputTokens: Number(output),
    audioSeconds: Number(seconds),
    estimatedUsd: Number(usd),
  });
  const db = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { error } = await db.rpc("reconcile_ai_job", {
    p_key: key,
    p_usage: usage,
    p_note: note,
  });
  if (error) throw error;
  console.log(
    "Job reconciled as failed with audited usage. A new explicit generation can now be requested.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
