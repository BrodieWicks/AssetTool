import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { parseBuffer } from "music-metadata";
import sharp from "sharp";
import { inspectionSchema, newInspection, newObservation } from "../src/domain";
import { supabaseTransport } from "../src/sync";
import { reportHtml } from "../src/report";
import { guardLiveSubmission } from "./live-ai-budget";

// Opt-in, real-money development verifier. Never run from the normal test suite.
// Credentials and the durable submission journal stay in ignored server-data.
const dir = resolve("server-data/live-ai");
const file = (name: string) => resolve(dir, name);
const read = (name: string) => JSON.parse(readFileSync(file(name), "utf8"));
const write = (name: string, value: unknown) => {
  writeFileSync(file(name), JSON.stringify(value, null, 2));
};
const config = read("credentials.json");
assert.equal(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  "https://upijkvzhlxxppnshowdy.supabase.co",
);
assert.equal(
  process.env.EXPO_PUBLIC_API_URL,
  "https://impulse-inspect-dev-brodies-projects-42b5a416.vercel.app",
);
assert(
  config.organisationId &&
    config.organisationId !== "f2a13e3d-a82e-496d-bd01-6239635c6e8c",
);
const client = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
const auth = await client.auth.signInWithPassword({
  email: config.email,
  password: config.password,
});
assert(!auth.error && auth.data.session, "Dedicated test sign-in failed.");
const token = auth.data.session.access_token;
const api = async (path: string, body?: unknown, authorised = true) => {
  const start = performance.now();
  const response = await fetch(process.env.EXPO_PUBLIC_API_URL + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authorised ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(230_000),
  });
  return {
    status: response.status,
    value: await response.json(),
    seconds: (performance.now() - start) / 1000,
  };
};
const usage = async () => {
  const r = await api(`/admin/${config.organisationId}/usage`);
  assert.equal(r.status, 200);
  assert.equal(r.value.settings.organisationBudgetUsd, 1);
  assert.equal(r.value.settings.inspectionBudgetUsd, 0.25);
  return r.value;
};
const totals = (jobs: any[]) => ({
  recordedUsd: jobs.reduce((n, j) => n + j.usage.estimatedUsd, 0),
  outstandingUsd: jobs
    .filter((j) => ["running", "uncertain"].includes(j.state))
    .reduce((n, j) => n + Math.max(j.reservedUsd, j.usage.estimatedUsd), 0),
  liabilityUsd: jobs.reduce(
    (n, j) =>
      n +
      (["running", "uncertain"].includes(j.state)
        ? Math.max(j.reservedUsd, j.usage.estimatedUsd)
        : j.usage.estimatedUsd),
    0,
  ),
  jobs: jobs.length,
});
const hash = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const transport = supabaseTransport(
  client,
  async (uri) => new Uint8Array(readFileSync(uri)),
  async (b) => hash(b),
);
const [action, target = "text"] = process.argv.slice(2);
// Cross-process guard: never run two paid submissions against a stale journal.
// A crash leaves the lock in place for deliberate ledger review.
const dispatchLock = [
  "process",
  "cached",
  "new-fixture",
  "arm-ui",
  "settle-ui",
  "regenerate",
].includes(action || "")
  ? openSync(file("dispatch.lock"), "wx")
  : null;
try {
  if (action === "setup" || action === "new-fixture") {
    const journal =
      action === "setup"
        ? { submissions: [], checks: [] }
        : read("journal.json");
    if (action === "setup") {
      assert(!existsSync(file("inspection.json")), "Fixture already exists.");
      assert.equal((await usage()).jobs.length, 0);
    } else {
      // Deliberate independent fixture after a verified credential change. Preserve
      // every old inspection/job and its reservation; never retry its request.
      const check = read("provider-check.json");
      assert(
        check.status === 200 &&
          check.value.models.every((m: any) => m.available),
      );
      const old = read("inspection.json");
      write(`inspection-${old.document.id}.json`, old);
      for (const entry of journal.submissions)
        entry.inspectionId ??= old.document.id;
      journal.checks.push(
        `Preserved ${old.document.id}; independent fixture after credential replacement`,
      );
      write("journal.json", journal);
      assert(totals((await usage()).jobs).liabilityUsd < 1);
    }
    const i = newInspection(randomUUID(), config.organisationId);
    i.site =
      action === "setup"
        ? "Live AI acceptance fixture 2026-12-08"
        : "Live AI acceptance — replacement key 2026-12-08";
    i.customer = "Dedicated non-sensitive test";
    i.description =
      "Public reference photo: Rusty Padlock.jpg by Garretttaggs, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Rusty_Padlock.jpg . Audio is locally synthesised test speech, not a field recording. Photo originals retained; AI derivatives resize and strip metadata.";
    const definitions = [
      [
        "text",
        action === "setup"
          ? "door hinge paint flaking, didnt check it moves. need closer look"
          : "shelf finish scuffed on front edge. didnt load test. get inspector to check finish",
        false,
        false,
      ],
      ["photo", "", true, false],
      ["voice", "", false, true],
      ["mixed", "paint worn on lock body. operation not tested", true, true],
    ] as const;
    const photo = readFileSync(file("padlock.jpg"));
    const audio = readFileSync(file("voice.m4a"));
    const metadata = await sharp(photo).metadata();
    const seconds = (
      await parseBuffer(audio, { mimeType: "audio/mp4" }, { duration: true })
    ).format.duration!;
    assert(seconds > 0 && seconds * 2 < 60);
    for (const [label, text, withPhoto, withVoice] of definitions) {
      const o = newObservation(randomUUID(), {
        area: "Test workshop",
        room: label,
        asset: "",
      });
      o.text = text;
      for (const kind of ["photo", "audio"] as const) {
        if (!(kind === "photo" ? withPhoto : withVoice)) continue;
        const id = randomUUID();
        const bytes = kind === "photo" ? photo : audio;
        o.evidence.push({
          id,
          kind,
          originalUri: file(kind === "photo" ? "padlock.jpg" : "voice.m4a"),
          aiUri: null,
          originalPath: `${i.organisationId}/${i.id}/${id}/original.${kind === "photo" ? "jpg" : "m4a"}`,
          aiPath: null,
          capturedAt: new Date().toISOString(),
          location: null,
          durationSeconds: kind === "audio" ? seconds : 0,
          mimeType: kind === "photo" ? "image/jpeg" : "audio/mp4",
          sha256: hash(bytes),
          width: kind === "photo" ? metadata.width! : 0,
          height: kind === "photo" ? metadata.height! : 0,
          synthetic: false,
          preparation: "pending",
        });
      }
      i.observations.push(o);
    }
    // Real Auth JWT + client RPC and private Storage, using the application's transport.
    let revision = await transport.save(i, 0);
    write("inspection.json", { document: i, revision });
    for (const ev of i.observations.flatMap((o) => o.evidence)) {
      await transport.upload(ev.originalPath!, ev.originalUri, ev.mimeType);
      await transport.upload(ev.originalPath!, ev.originalUri, ev.mimeType);
      const downloaded = await client.storage
        .from("inspection-evidence")
        .download(ev.originalPath!);
      assert(!downloaded.error && downloaded.data);
      assert.equal(
        hash(new Uint8Array(await downloaded.data.arrayBuffer())),
        ev.sha256,
      );
    }
    await transport.manifest(i);
    await transport.manifest(i);
    i.status = "finished";
    revision = await transport.save(i, revision);
    write("inspection.json", { document: i, revision });
    write("journal.json", {
      ...journal,
      checks: [
        ...journal.checks,
        "JWT sign-in",
        "authenticated inspection create",
        "private photo/audio upload",
        "duplicate upload and manifest",
        "original download checksums",
      ],
      audioSecondsEach: seconds,
    });
    console.log(
      JSON.stringify({
        inspectionId: i.id,
        observations: 4,
        audioSecondsEach: seconds,
        originalChecksums: "pass",
      }),
    );
  } else {
    const fixture = read("inspection.json");
    const remote = await transport.lookup!(fixture.document.id);
    assert(remote, "Fixture is missing.");
    const i = inspectionSchema.parse(remote.document);
    const o = i.observations.find((o) => o.room === target);
    assert(o || target === "all", "Unknown observation target.");
    const payload = {
      organisationId: i.organisationId,
      inspectionId: i.id,
      ...(o ? { observationId: o.id } : {}),
    };
    const journal = read("journal.json");
    const before = await usage();
    if (action === "export") {
      assert(
        i.status === "approved" &&
          i.observations.every((o) => o.review === "approved"),
      );
      const images: Record<string, string> = {};
      for (const ev of i.observations
        .flatMap((o) => o.evidence)
        .filter((ev) => ev.kind === "photo")) {
        const bytes = readFileSync(file("padlock.jpg"));
        assert.equal(hash(bytes), ev.sha256);
        images[ev.id] =
          "data:image/jpeg;base64," +
          (
            await sharp(bytes)
              .rotate()
              .resize({
                width: 1280,
                height: 1280,
                fit: "inside",
                withoutEnlargement: true,
              })
              .jpeg({ quality: 75 })
              .toBuffer()
          ).toString("base64");
      }
      write("ai-assisted-report.json", i);
      writeFileSync(file("ai-assisted-report.html"), reportHtml(i, images));
      console.log(
        JSON.stringify({
          status: i.status,
          approvedFindings: i.observations.length,
          revision: remote.revision,
          paidRequests: 0,
        }),
      );
    } else if (action === "regenerate") {
      assert(o, "Regenerate one observation explicitly.");
      const own = before.jobs.filter((j: any) => j.inspectionId === i.id);
      assert(
        !own.some((j: any) => ["running", "uncertain"].includes(j.state)),
        "Never regenerate an uncertain request.",
      );
      assert(
        own.some((j: any) => j.state === "failed"),
        "Only explicitly regenerate a known failed result.",
      );
      o.generation++;
      const revision = await transport.save(i, remote.revision);
      write("inspection.json", { document: i, revision });
      console.log(
        JSON.stringify({
          inspectionId: i.id,
          target,
          generation: o.generation,
          paidRequests: 0,
        }),
      );
    } else if (action === "arm-ui") {
      assert(target === "all");
      const quote = await api("/estimate", payload);
      assert(
        quote.status === 200 &&
          !quote.value.blocked &&
          !quote.value.allowanceExceeded,
      );
      guardLiveSubmission(
        journal.submissions,
        i.id,
        totals(before.jobs).liabilityUsd,
        quote.value.estimatedUsd,
      );
      const entry = {
        number: journal.submissions.length + 1,
        inspectionId: i.id,
        target: "all-ui",
        state: "pending",
        maximumUsd: quote.value.estimatedUsd,
        newOperations: quote.value.newOperations,
        beforeJobs: before.jobs.length,
        beforeRecordedUsd: totals(before.jobs).recordedUsd,
        startedAt: new Date().toISOString(),
      };
      journal.submissions.push(entry);
      write("journal.json", journal);
      write("ui-quote.json", quote);
      console.log(JSON.stringify(entry));
    } else if (action === "settle-ui") {
      const entry = journal.submissions.at(-1);
      assert(
        entry?.state === "pending" &&
          entry.target === "all-ui" &&
          entry.inspectionId === i.id,
      );
      assert(
        before.jobs.length === entry.beforeJobs + entry.newOperations,
        "Unexpected job count: reconcile UI attempt.",
      );
      const held = before.jobs.some(
        (j: any) =>
          j.inspectionId === i.id && ["running", "uncertain"].includes(j.state),
      );
      const delta = totals(before.jobs).recordedUsd - entry.beforeRecordedUsd;
      assert(delta <= entry.maximumUsd + 1e-9);
      Object.assign(entry, {
        state: held ? "unknown" : "completed",
        finishedAt: new Date().toISOString(),
        recordedIncrementUsd: delta,
        totals: totals(before.jobs),
      });
      write("journal.json", journal);
      write("usage.json", before);
      console.log(JSON.stringify(entry));
    } else if (action === "provider-check") {
      const result = await api(
        `/admin/${config.organisationId}/provider-check`,
        {},
      );
      write("provider-check.json", result);
      console.log(JSON.stringify(result));
    } else if (action === "ledger") {
      write("usage.json", before);
      console.log(JSON.stringify(totals(before.jobs)));
    } else if (action === "negative") {
      assert.equal((await api("/estimate", payload, false)).status, 401);
      assert.equal((await api("/process", payload)).status, 409);
      const cross = await api(
        `/admin/f2a13e3d-a82e-496d-bd01-6239635c6e8c/usage`,
      );
      assert.equal(cross.status, 403);
      const foreignRead = await client
        .from("inspections")
        .select("id")
        .eq("organisation_id", "f2a13e3d-a82e-496d-bd01-6239635c6e8c");
      assert(!foreignRead.error && foreignRead.data.length === 0);
      assert.equal((await usage()).jobs.length, before.jobs.length);
      journal.checks.push(
        "unauthenticated 401",
        "unconfirmed process 409",
        "foreign organisation API 403 and RLS empty",
      );
      write("journal.json", journal);
      console.log(
        "PASS authentication, organisation isolation and missing-confirmation rejection; no new jobs",
      );
    } else {
      assert(
        action === "estimate" || action === "process" || action === "cached",
        "Unknown action.",
      );
      const quote = await api("/estimate", payload);
      write(`estimate-${target}.json`, quote);
      assert.equal(quote.status, 200, JSON.stringify(quote));
      assert.equal(quote.value.provider, "openai");
      assert(!quote.value.blocked && !quote.value.allowanceExceeded);
      if (action === "estimate") {
        assert.equal((await usage()).jobs.length, before.jobs.length);
        console.log(JSON.stringify(quote));
      } else {
        const t = totals(before.jobs);
        guardLiveSubmission(
          journal.submissions,
          i.id,
          t.liabilityUsd,
          quote.value.estimatedUsd,
        );
        assert(
          quote.value.estimatedUsd <= quote.value.inspectionRemainingUsd &&
            quote.value.inspectionRemainingUsd <= 0.25,
        );
        assert(
          quote.value.paidProcessingEnabled &&
            quote.value.firstPaidTestApproved,
        );
        if (action === "cached") assert.equal(quote.value.newOperations, 0);
        const entry = {
          number: journal.submissions.length + 1,
          inspectionId: i.id,
          target,
          state: "pending",
          maximumUsd: quote.value.estimatedUsd,
          startedAt: new Date().toISOString(),
        };
        journal.submissions.push(entry);
        // Write before dispatch: a killed process cannot silently repeat a paid request.
        write("journal.json", journal);
        try {
          const result = await api("/process", {
            ...payload,
            quoteFingerprint: quote.value.fingerprint,
          });
          write(`result-${target}-${entry.number}.json`, result);
          const after = await usage();
          write("usage.json", after);
          entry.state = after.jobs.some(
            (j: any) =>
              j.inspectionId === i.id &&
              ["running", "uncertain"].includes(j.state),
          )
            ? "unknown"
            : "completed";
          Object.assign(entry, {
            status: result.status,
            seconds: result.seconds,
            failure: result.value.failure ?? null,
            totals: totals(after.jobs),
          });
          write("journal.json", journal);
          console.log(JSON.stringify({ ...entry, result: result.value }));
          assert.equal(result.status, 200);
          assert(
            !result.value.failure,
            "Processing failed; inspect recorded usage before further action.",
          );
          assert.equal(
            result.value.results.length,
            target === "all" ? i.observations.length : 1,
          );
          if (action === "cached") {
            assert(result.value.results.every((r: any) => r.cached));
            assert.equal(after.jobs.length, before.jobs.length);
            assert.equal(totals(after.jobs).recordedUsd, t.recordedUsd);
          }
          if (action !== "cached") {
            for (const r of result.value.results) {
              const original = i.observations.find(
                (o) => o.id === r.observationId,
              )!;
              original.suggestion = r.suggestion;
              original.transcript = r.transcript;
            }
            i.status = "review";
            const revision = await transport.save(i, remote.revision);
            write("inspection.json", { document: i, revision });
          } else {
            assert.equal(
              (await transport.lookup!(i.id))?.revision,
              remote.revision,
              "Cached processing must not change approved report data.",
            );
          }
        } catch (e) {
          // A received failed result retains its known journal state. Network or
          // accounting failure leaves pending and requires manual reconciliation.
          throw e;
        }
      }
    }
  }
} finally {
  if (dispatchLock !== null) {
    closeSync(dispatchLock);
    unlinkSync(file("dispatch.lock"));
  }
  await client.auth.signOut({ scope: "local" });
}
