import { DatabaseSync } from "node:sqlite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyUsage, type Usage } from "../src/domain.js";
import { settingsSchema, type Settings } from "./config.js";

export type JobState = "running" | "succeeded" | "failed" | "uncertain";
export interface Job {
  key: string;
  organisationId: string;
  inspectionId: string;
  state: JobState;
  reservedUsd: number;
  result: unknown;
  usage: Usage;
  error: string | null;
}
export interface Store {
  settings(org: string): Promise<Settings>;
  setSettings(org: string, settings: Settings): Promise<void>;
  reserve(
    key: string,
    org: string,
    inspection: string,
    upperUsd: number,
  ): Promise<{ cached: boolean; job: Job }>;
  settle(
    key: string,
    state: Exclude<JobState, "running">,
    result: unknown,
    usage: Usage,
    error?: string,
  ): Promise<void>;
  usage(org: string): Promise<Job[]>;
}
export class ProcessingError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}
// Development store: transactions serialize budget reservations across HTTP requests and restarts.
export class SqliteStore implements Store {
  readonly db: DatabaseSync;
  constructor(
    path: string,
    private defaults: Settings,
  ) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS settings (org TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS jobs (key TEXT PRIMARY KEY, org TEXT NOT NULL, inspection TEXT NOT NULL, state TEXT NOT NULL, reserved REAL NOT NULL, result TEXT, usage TEXT NOT NULL, error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
  }
  async settings(org: string) {
    const row = this.db
      .prepare("SELECT value FROM settings WHERE org=?")
      .get(org) as { value: string } | undefined;
    return row ? settingsSchema.parse(JSON.parse(row.value)) : this.defaults;
  }
  async setSettings(org: string, settings: Settings) {
    this.db
      .prepare(
        "INSERT INTO settings VALUES (?,?) ON CONFLICT(org) DO UPDATE SET value=excluded.value",
      )
      .run(org, JSON.stringify(settingsSchema.parse(settings)));
  }
  private decode(row: Record<string, unknown>): Job {
    return {
      key: String(row.key),
      organisationId: String(row.org),
      inspectionId: String(row.inspection),
      state: row.state as JobState,
      reservedUsd: Number(row.reserved),
      result: row.result ? JSON.parse(String(row.result)) : null,
      usage: JSON.parse(String(row.usage)),
      error: row.error ? String(row.error) : null,
    };
  }
  async reserve(
    key: string,
    org: string,
    inspection: string,
    upperUsd: number,
  ) {
    // Load settings before BEGIN: no await inside the SQLite transaction.
    const settings = await this.settings(org);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const prior = this.db.prepare("SELECT * FROM jobs WHERE key=?").get(key);
      if (prior) {
        this.db.exec("COMMIT");
        return { cached: true, job: this.decode(prior) };
      }
      const jobs = this.db
        .prepare("SELECT * FROM jobs WHERE org=?")
        .all(org)
        .map((row) => this.decode(row));
      const liability = (j: Job) =>
        j.state === "running" || j.state === "uncertain"
          ? Math.max(j.reservedUsd, j.usage.estimatedUsd)
          : j.usage.estimatedUsd;
      const inspectionJobs = jobs.filter((j) => j.inspectionId === inspection);
      if (
        inspectionJobs.some(
          (j) => j.state === "running" || j.state === "uncertain",
        )
      )
        throw new ProcessingError(
          "reconciliation_required",
          "An inspection request is in progress or has an unknown outcome. Reconcile before further processing.",
        );
      if (inspectionJobs.length >= settings.maxOperationsPerInspection)
        throw new ProcessingError(
          "operation_limit",
          "Inspection processing allowance exceeded.",
          429,
        );
      if (
        jobs.reduce((n, j) => n + liability(j), 0) + upperUsd >
          settings.organisationBudgetUsd + 1e-9 ||
        inspectionJobs.reduce((n, j) => n + liability(j), 0) + upperUsd >
          settings.inspectionBudgetUsd + 1e-9
      )
        throw new ProcessingError(
          "spending_limit",
          "Spending limit exceeded. No API request sent.",
          429,
        );
      this.db
        .prepare(
          "INSERT INTO jobs (key,org,inspection,state,reserved,usage) VALUES (?,?,?,?,?,?)",
        )
        .run(
          key,
          org,
          inspection,
          "running",
          upperUsd,
          JSON.stringify(emptyUsage()),
        );
      this.db.exec("COMMIT");
      return {
        cached: false,
        job: {
          key,
          organisationId: org,
          inspectionId: inspection,
          state: "running" as const,
          reservedUsd: upperUsd,
          result: null,
          usage: emptyUsage(),
          error: null,
        },
      };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  async settle(
    key: string,
    state: Exclude<JobState, "running">,
    result: unknown,
    usage: Usage,
    error?: string,
  ) {
    this.db
      .prepare(
        "UPDATE jobs SET state=?,result=?,usage=?,error=? WHERE key=? AND state=?",
      )
      .run(
        state,
        JSON.stringify(result),
        JSON.stringify(usage),
        error ?? null,
        key,
        "running",
      );
  }
  async usage(org: string) {
    return this.db
      .prepare("SELECT * FROM jobs WHERE org=? ORDER BY created_at DESC")
      .all(org)
      .map((row) => this.decode(row));
  }
}

export class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}
  async settings(org: string) {
    const { data, error } = await this.db
      .from("ai_settings")
      .select("settings")
      .eq("organisation_id", org)
      .single();
    if (error) throw error;
    return settingsSchema.parse(data.settings);
  }
  async setSettings(org: string, settings: Settings) {
    const { error } = await this.db
      .from("ai_settings")
      .update({ settings: settingsSchema.parse(settings) })
      .eq("organisation_id", org);
    if (error) throw error;
  }
  async reserve(
    key: string,
    org: string,
    inspection: string,
    upperUsd: number,
  ) {
    const { data, error } = await this.db.rpc("reserve_ai_job", {
      p_key: key,
      p_org: org,
      p_inspection: inspection,
      p_upper: upperUsd,
    });
    if (error)
      throw new ProcessingError("reservation_rejected", error.message, 429);
    return data as { cached: boolean; job: Job };
  }
  async settle(
    key: string,
    state: Exclude<JobState, "running">,
    result: unknown,
    usage: Usage,
    error?: string,
  ) {
    const { error: dbError } = await this.db.rpc("settle_ai_job", {
      p_key: key,
      p_state: state,
      p_result: result,
      p_usage: usage,
      p_error: error ?? null,
    });
    if (dbError) throw dbError;
  }
  async usage(org: string) {
    const jobs: Job[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await this.db
        .from("ai_jobs")
        .select("*")
        .eq("organisation_id", org)
        .order("created_at", { ascending: false })
        .order("key")
        .range(offset, offset + 999);
      if (error) throw error;
      jobs.push(
        ...data.map(
          (x) =>
            ({
              key: x.key,
              organisationId: x.organisation_id,
              inspectionId: x.inspection_id,
              state: x.state,
              reservedUsd: Number(x.reserved_usd),
              result: x.result,
              usage: x.usage,
              error: x.error,
            }) as Job,
        ),
      );
      if (data.length < 1000) return jobs;
    }
  }
}
