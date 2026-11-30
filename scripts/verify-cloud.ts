import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { defaultSettings } from "../server/config";
import { newInspection, newObservation } from "../src/domain";
import { supabaseTransport } from "../src/sync";
import { reportHtml } from "../src/report";

// Explicitly targets a dedicated development project. No credentials are printed,
// no emails are sent, and every temporary account/row/object is tracked for cleanup.
async function main() {
  const [expectedRef, backendUrl] = process.argv.slice(2);
  assert(
    expectedRef && /^[a-z0-9]{20}$/.test(expectedRef),
    "Pass the dedicated development project ref as the first argument.",
  );
  assert(
    backendUrl && /^https:\/\//.test(backendUrl),
    "Pass the HTTPS development backend URL as the second argument.",
  );
  const projectUrl = process.env.SUPABASE_URL;
  assert.equal(
    projectUrl,
    `https://${expectedRef}.supabase.co`,
    "Project ref and backend environment must match.",
  );
  assert(
    process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_ANON_KEY,
    "Set server-only service key and public SUPABASE_ANON_KEY in .env.server.",
  );
  const options = {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        fetch(input, { ...init, signal: AbortSignal.timeout(20_000) }),
    },
  };
  const service = createClient(
    projectUrl,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    options,
  );
  const users: string[] = [],
    orgs: string[] = [],
    inspections: string[] = [],
    paths: string[] = [];
  const sessions: SupabaseClient[] = [];
  const runId = randomUUID();
  let stage = "project validation";
  const check = <T extends { error: unknown }>(result: T): T => {
    assert(
      !result.error,
      `Cloud verification failed during ${stage}. Inspect service diagnostics privately; credentials/content are not logged.`,
    );
    return result;
  };
  try {
    stage = "private bucket and templates";
    const bucket = check(
      await service.storage.getBucket("inspection-evidence"),
    ).data;
    assert(
      bucket && bucket.public === false && bucket.file_size_limit === 26214400,
    );
    const templates = check(
      await service
        .from("inspection_templates")
        .select("id")
        .is("organisation_id", null),
    ).data!;
    for (const id of ["general", "industrial", "residential", "construction"])
      assert(templates.some((t) => t.id === id));
    stage = "authentication and isolated test organisations";
    for (const role of ["admin", "admin", "viewer"] as const) {
      const email = `impulse-cloud-${runId}-${users.length}@example.com`;
      const password = randomBytes(32).toString("base64url");
      const user = check(
        await service.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        }),
      ).data.user!;
      users.push(user.id);
      const client = createClient(
        projectUrl,
        process.env.SUPABASE_ANON_KEY!,
        options,
      );
      check(await client.auth.signInWithPassword({ email, password }));
      sessions.push(client);
      if (role === "admin") {
        const org = check(
          await service
            .from("organisations")
            .insert({
              name: `Synthetic cloud verification ${runId}-${orgs.length}`,
            })
            .select("id")
            .single(),
        ).data!;
        orgs.push(org.id);
        check(
          await service
            .from("ai_settings")
            .insert({ organisation_id: org.id, settings: defaultSettings }),
        );
      }
      check(
        await service.from("organisation_members").insert({
          organisation_id: role === "viewer" ? orgs[0] : orgs.at(-1),
          user_id: user.id,
          role,
        }),
      );
    }
    const [admin, foreign, viewer] = sessions as [
      SupabaseClient,
      SupabaseClient,
      SupabaseClient,
    ];
    const inspection = newInspection(randomUUID(), orgs[0]!);
    inspection.site = "Synthetic cloud test — disposable";
    inspection.status = "finished";
    inspection.synthetic = true;
    const observation = newObservation(randomUUID());
    observation.text = "Synthetic colour card for infrastructure testing.";
    inspection.observations = [observation];
    const photo = await sharp({
      create: { width: 1600, height: 1000, channels: 3, background: "#41637a" },
    })
      .jpeg()
      .toBuffer();
    const evidenceId = randomUUID();
    const path = `${orgs[0]}/${inspection.id}/${evidenceId}/original.jpg`;
    const sha = (bytes: Uint8Array) =>
      createHash("sha256").update(bytes).digest("hex");
    observation.evidence.push({
      id: evidenceId,
      kind: "photo",
      originalUri: "synthetic-memory",
      aiUri: null,
      originalPath: path,
      aiPath: null,
      capturedAt: new Date().toISOString(),
      location: null,
      durationSeconds: 0,
      mimeType: "image/jpeg",
      sha256: sha(photo),
      width: 1600,
      height: 1000,
      synthetic: false,
      preparation: "pending",
    });
    stage = "inspection synchronisation and immutable private evidence";
    const transport = supabaseTransport(
      admin,
      async () => new Uint8Array(photo),
      async (bytes) => sha(bytes),
    );
    await transport.save(inspection, 0);
    inspections.push(inspection.id);
    await transport.upload(path, "synthetic-memory", "image/jpeg");
    paths.push(path);
    await transport.upload(path, "synthetic-memory", "image/jpeg"); // Interrupted/repeated upload reuses identical original.
    await transport.manifest(inspection);
    await transport.manifest(inspection);
    assert.equal(await transport.save(inspection, 1), 2);
    await assert.rejects(transport.save(inspection, 1));
    const own = check(
      await admin
        .from("inspections")
        .select("document")
        .eq("id", inspection.id)
        .single(),
    ).data!;
    assert.equal(own.document.observations[0].evidence[0].originalUri, "");
    assert.equal(
      check(
        await foreign.from("inspections").select("id").eq("id", inspection.id),
      ).data!.length,
      0,
    );
    assert(
      (
        await foreign.rpc("save_inspection", {
          p_document: inspection,
          p_expected_revision: 2,
        })
      ).error,
    );
    assert(
      (
        await viewer.rpc("save_inspection", {
          p_document: inspection,
          p_expected_revision: 2,
        })
      ).error,
    );
    assert(
      (await foreign.storage.from("inspection-evidence").download(path)).error,
    );
    assert(
      (
        await admin.storage
          .from("inspection-evidence")
          .upload(path, photo, { contentType: "image/jpeg", upsert: true })
      ).error,
    );
    const publicDownload = await fetch(
      `${projectUrl}/storage/v1/object/public/inspection-evidence/${path}`,
      { signal: AbortSignal.timeout(20_000) },
    );
    assert(!publicDownload.ok);
    const downloaded = check(
      await admin.storage.from("inspection-evidence").download(path),
    ).data!;
    assert.equal(
      sha(new Uint8Array(await downloaded.arrayBuffer())),
      sha(photo),
    );
    console.log(
      "PASS authenticated sync, revision conflict, tenant/viewer isolation, private evidence and duplicate upload",
    );

    stage = "backend authentication and mock processing";
    const token = (await admin.auth.getSession()).data.session!.access_token;
    const api = async (route: string, body?: unknown, authenticated = true) =>
      fetch(`${backendUrl.replace(/\/$/, "")}${route}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authenticated ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(210_000),
      });
    assert((await api("/health", undefined, false)).ok);
    const payload = { organisationId: orgs[0], inspectionId: inspection.id };
    assert.equal((await api("/process", payload, false)).status, 401);
    const usageResponse = await api(`/admin/${orgs[0]}/usage`);
    assert(usageResponse.ok);
    const usage = await usageResponse.json();
    assert.equal(usage.settings.provider, "mock");
    assert.equal(
      usage.policy.paidProcessingEnabled,
      false,
      "Live verifier requires paid processing locked OFF.",
    );
    const quoteResponse = await api("/estimate", payload);
    assert(quoteResponse.ok);
    const quote = await quoteResponse.json();
    assert.equal(quote.provider, "mock");
    assert.equal(quote.estimatedUsd, 0);
    const firstResponse = await api("/process", payload);
    assert(firstResponse.ok);
    const first = await firstResponse.json();
    assert(!first.failure && first.results.length === 1);
    const again = await api("/process", payload);
    assert(again.ok && (await again.json()).results[0].cached);
    observation.suggestion = first.results[0].suggestion;
    assert(reportHtml(inspection, {}).includes("Synthetic colour card"));
    assert.equal(
      check(
        await service
          .from("ai_jobs")
          .select("key")
          .eq("organisation_id", orgs[0]),
      ).data!.length,
      1,
    );
    console.log(
      "PASS backend health, JWT requirement, explicit mock draft, persistent cache and report HTML",
    );

    stage = "service-only accounting and spending rejection";
    const reservation = {
      p_key: `synthetic-budget-${runId}`,
      p_org: orgs[0],
      p_inspection: inspection.id,
      p_upper: 0.26,
    };
    assert((await admin.rpc("reserve_ai_job", reservation)).error);
    assert((await service.rpc("reserve_ai_job", reservation)).error);
    assert.equal(
      check(
        await service
          .from("ai_jobs")
          .select("key")
          .eq("organisation_id", orgs[0]),
      ).data!.length,
      1,
    );
    console.log(
      "PASS service-only accounting and per-inspection spending rejection; no OpenAI calls",
    );
  } finally {
    // Only IDs created by this invocation can be deleted. A failed cleanup is
    // reported explicitly; never broaden cleanup to all rows or existing users.
    stage = "cleanup of this run's temporary data";
    let clean = true;
    const cleanup = async (operation: PromiseLike<{ error: unknown }>) => {
      try {
        if ((await operation).error) clean = false;
      } catch {
        clean = false;
      }
    };
    for (const client of sessions) await cleanup(client.auth.signOut());
    if (paths.length)
      await cleanup(service.storage.from("inspection-evidence").remove(paths));
    if (orgs.length) {
      for (const table of [
        "ai_jobs",
        "evidence",
        "inspections",
        "ai_settings",
        "organisation_members",
      ])
        await cleanup(service.from(table).delete().in("organisation_id", orgs));
      await cleanup(service.from("organisations").delete().in("id", orgs));
    }
    for (const id of users) await cleanup(service.auth.admin.deleteUser(id));
    assert(
      clean,
      `Temporary cleanup incomplete. Inspect only the synthetic run ${runId} privately.`,
    );
    console.log("PASS temporary users, rows and evidence cleaned up");
  }
}
main().catch(() => {
  console.error(
    "Cloud verification failed. No credentials or provider payloads were logged. Check prerequisites and private service diagnostics.",
  );
  process.exitCode = 1;
});
