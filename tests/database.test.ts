import { defaultBranding } from "../src/reportSettings";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { defaultSettings } from "../server/config";
import { syntheticInspection } from "../src/synthetic";

it("applies the migration and enforces organisation isolation, immutable evidence, revision checks and budget reservations in PostgreSQL", async () => {
  const db = new PGlite();
  try {
    // Minimal Supabase-provided schemas/roles; the application migration is unmodified.
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
      create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text); alter table storage.objects enable row level security;
      create function storage.foldername(text) returns text[] language sql immutable as $$select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1]$$;
      create function public.rls_auto_enable() returns event_trigger language plpgsql security definer as $$begin return; end$$;
      grant usage on schema storage to authenticated; grant select,insert,update,delete on storage.objects to authenticated;`);
    await db.exec(
      readFileSync(
        resolve("supabase/migrations/202611290001_inspection_foundation.sql"),
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        resolve("supabase/migrations/202611290002_reconciliation.sql"),
        "utf8",
      ),
    );
    await db.exec(readFileSync(resolve("supabase/seed.sql"), "utf8"));
    await db.exec(
      readFileSync(
        resolve("supabase/migrations/20261129211656_explicit_api_grants.sql"),
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        resolve(
          "supabase/migrations/20261129215540_restrict_auto_rls_execution.sql",
        ),
        "utf8",
      ),
    );
    expect(
      (
        await db.query(
          "select has_function_privilege('anon','public.rls_auto_enable()','EXECUTE') as anonymous_execute, has_function_privilege('authenticated','public.rls_auto_enable()','EXECUTE') as client_execute",
        )
      ).rows,
    ).toEqual([{ anonymous_execute: false, client_execute: false }]);
    expect(
      (
        await db.query(
          "select has_table_privilege('service_role','public.ai_settings','SELECT') as server_read, has_table_privilege('authenticated','public.inspections','UPDATE') as client_update, has_table_privilege('authenticated','public.inspections','TRUNCATE') as client_truncate, has_table_privilege('anon','public.evidence','SELECT') as anonymous_read",
        )
      ).rows,
    ).toEqual([
      {
        server_read: true,
        client_update: false,
        client_truncate: false,
        anonymous_read: false,
      },
    ]);
    await db.exec(
      readFileSync(
        resolve("supabase/migrations/20261208034430_report_engine.sql"),
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        resolve(
          "supabase/migrations/20261208035531_snapshot_reviewed_branding.sql",
        ),
        "utf8",
      ),
    );
    const user = randomUUID(),
      org = randomUUID(),
      foreignOrg = randomUUID();
    await db.query("insert into auth.users values($1)", [user]);
    await db.query(
      "insert into public.organisations(id,name) values($1,$2),($3,$4)",
      [org, "Org A", foreignOrg, "Org B"],
    );
    await db.query("insert into public.organisation_members values($1,$2,$3)", [
      org,
      user,
      "admin",
    ]);
    await db.query("insert into public.ai_settings values($1,$2)", [
      org,
      {
        ...defaultSettings,
        organisationBudgetUsd: 0.1,
        inspectionBudgetUsd: 0.1,
      },
    ]);
    const a = syntheticInspection(randomUUID);
    a.organisationId = org;
    const b = syntheticInspection(randomUUID);
    b.organisationId = foreignOrg;
    await db.query(
      "insert into public.inspections(id,organisation_id,created_by,document) values($1,$2,$3,$4)",
      [b.id, foreignOrg, user, b],
    );
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      user,
    ]);
    await db.exec("set role authenticated");
    expect(
      (await db.query("select public.save_inspection($1,0) as revision", [a]))
        .rows,
    ).toEqual([{ revision: 1 }]);
    await expect(
      db.query("select public.save_inspection($1,0)", [b]),
    ).rejects.toThrow("access denied");
    expect((await db.query("select id from public.inspections")).rows).toEqual([
      { id: a.id },
    ]);
    await expect(
      db.query("select public.save_inspection($1,0)", [a]),
    ).rejects.toThrow("Sync conflict");
    await expect(
      db.query("select public.reserve_ai_job($1,$2,$3,$4)", [
        "malicious",
        org,
        a.id,
        0,
      ]),
    ).rejects.toThrow("permission denied");
    await db.query(
      "insert into storage.objects(bucket_id,name) values($1,$2)",
      ["inspection-evidence", `${org}/${a.id}/${randomUUID()}/original.jpg`],
    );
    await expect(
      db.query("insert into storage.objects(bucket_id,name) values($1,$2)", [
        "inspection-evidence",
        `${foreignOrg}/${b.id}/${randomUUID()}/original.jpg`,
      ]),
    ).rejects.toThrow("row-level security");
    expect(
      (
        await db.query(
          "update storage.objects set name='changed' returning name",
        )
      ).rows,
    ).toHaveLength(0);
    await db.exec("reset role");
    // Branding RLS and immutable report issuance use the same membership boundary.
    await db.exec("set role authenticated");
    await db.query(
      "insert into public.report_branding(organisation_id,configuration) values($1,$2)",
      [org, { companyName: "First branding" }],
    );
    await expect(
      db.query(
        "insert into public.report_branding(organisation_id,configuration) values($1,$2)",
        [foreignOrg, {}],
      ),
    ).rejects.toThrow("row-level security");
    expect(
      (await db.query("select * from public.report_branding")).rows,
    ).toHaveLength(1);
    await expect(
      db.query("select public.issue_report($1,1)", [a.id]),
    ).rejects.toThrow("review required");
    await db.exec("reset role");
    a.status = "approved";
    a.observations.forEach((o) => {
      o.review = "approved";
      o.verifiedText = "Reviewed condition";
    });
    a.reportDetails = {
      reference: "TEST-001",
      inspector: "Synthetic Inspector",
      inspectionDate: "2026-12-08",
      scope: "Visual",
      limitations: "No testing",
      reviewedAt: new Date().toISOString(),
      revision: 1,
      groupBy: "location",
      branding: { ...defaultBranding, companyName: "First branding" },
    };
    await db.query("update public.inspections set document=$1 where id=$2", [
      a,
      a.id,
    ]);
    await db.exec("set role authenticated");
    const issued = await db.query<{ id: string }>(
      "select public.issue_report($1,1) as id",
      [a.id],
    );
    expect(
      (
        await db.query<{ id: string }>(
          "select public.issue_report($1,1) as id",
          [a.id],
        )
      ).rows[0]!.id,
    ).toBe(issued.rows[0]!.id);
    await db.query(
      "update public.report_branding set configuration=$1 where organisation_id=$2",
      [{ companyName: "Changed branding" }, org],
    );
    expect(
      (
        await db.query<{ branding: { companyName: string } }>(
          "select branding from public.issued_reports",
        )
      ).rows[0]!.branding.companyName,
    ).toBe("First branding");
    await expect(
      db.query("update public.issued_reports set template_version='tampered'"),
    ).rejects.toThrow("permission denied");
    await db.exec("reset role");
    const reserved = await db.query<{ result: any }>(
      "select public.reserve_ai_job($1,$2,$3,$4) as result",
      ["job-a", org, a.id, 0.08],
    );
    expect(reserved.rows[0]!.result.cached).toBe(false);
    expect(
      (
        await db.query<{ result: any }>(
          "select public.reserve_ai_job($1,$2,$3,$4) as result",
          ["job-a", org, a.id, 0.08],
        )
      ).rows[0]!.result.cached,
    ).toBe(true);
    await expect(
      db.query("select public.reserve_ai_job($1,$2,$3,$4)", [
        "job-b",
        org,
        a.id,
        0.03,
      ]),
    ).rejects.toThrow("Reconciliation required");
    await db.query("select public.settle_ai_job($1,$2,$3,$4,$5)", [
      "job-a",
      "succeeded",
      {},
      {
        inputTokens: 100,
        outputTokens: 100,
        audioSeconds: 0,
        estimatedUsd: 0.08,
      },
      null,
    ]);
    await expect(
      db.query("select public.reserve_ai_job($1,$2,$3,$4)", [
        "job-c",
        org,
        a.id,
        0.03,
      ]),
    ).rejects.toThrow("Spending limit");
    await db.query("select public.reserve_ai_job($1,$2,$3,$4)", [
      "uncertain-job",
      org,
      a.id,
      0.01,
    ]);
    await db.query("select public.settle_ai_job($1,$2,$3,$4,$5)", [
      "uncertain-job",
      "uncertain",
      null,
      { inputTokens: 0, outputTokens: 0, audioSeconds: 0, estimatedUsd: 0 },
      "Interrupted",
    ]);
    await db.query("select public.reconcile_ai_job($1,$2,$3)", [
      "uncertain-job",
      { inputTokens: 2, outputTokens: 1, audioSeconds: 0, estimatedUsd: 0.001 },
      "Synthetic billing record verified by test operator",
    ]);
    expect(
      (await db.query("select * from public.ai_reconciliations")).rows,
    ).toHaveLength(1);
    await db.exec("set role authenticated");
    expect(
      (await db.query("select key from public.ai_jobs")).rows,
    ).toHaveLength(2);
    await db.exec("reset role");
    await db.query(
      "update public.organisation_members set role=$1 where user_id=$2",
      ["viewer", user],
    );
    await db.exec("set role authenticated");
    expect(
      (await db.query("select key from public.ai_jobs")).rows,
    ).toHaveLength(0);
    await expect(
      db.query("select public.save_inspection($1,1)", [a]),
    ).rejects.toThrow("access denied");
  } finally {
    await db.close();
  }
}, 30000);
