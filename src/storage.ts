import { openDatabaseAsync } from "expo-sqlite";
import { inspectionSchema, type Inspection } from "./domain";
import {
  acknowledgedRecord,
  completedCaptureManifest,
  failedRecord,
  savedRecord,
  type LocalRecord,
  type CaptureIntent,
  type LocalStore,
} from "./storage.types";
export async function openLocalStore(scope: string): Promise<LocalStore> {
  const db = await openDatabaseAsync(
    `impulse-${scope.replace(/[^a-zA-Z0-9-]/g, "")}.db`,
  );
  await db.execAsync(
    "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS capture_intents(id TEXT PRIMARY KEY,value TEXT NOT NULL); PRAGMA user_version=2;",
  );
  const get = async (id: string) => {
    const r = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM records WHERE id=?",
      id,
    );
    return r ? (JSON.parse(r.value) as LocalRecord) : undefined;
  };
  const mutate = async (
    id: string,
    fn: (record: LocalRecord | undefined) => LocalRecord | undefined,
  ) => {
    await db.withExclusiveTransactionAsync(async (tx) => {
      const row = await tx.getFirstAsync<{ value: string }>(
        "SELECT value FROM records WHERE id=?",
        id,
      );
      const value = fn(row ? JSON.parse(row.value) : undefined);
      if (value)
        await tx.runAsync(
          "INSERT INTO records VALUES (?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value",
          id,
          JSON.stringify(value),
        );
    });
  };
  return {
    stageCapture: async (intent) => {
      await db.runAsync(
        "INSERT INTO capture_intents VALUES (?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value",
        intent.id,
        JSON.stringify(intent),
      );
    },
    pendingCaptures: async () =>
      (
        await db.getAllAsync<{ value: string }>(
          "SELECT value FROM capture_intents",
        )
      )
        .map((row) => JSON.parse(row.value) as CaptureIntent)
        .filter((intent) => !intent.completed),
    completeCapture: async (id) => {
      const row = await db.getFirstAsync<{ value: string }>(
        "SELECT value FROM capture_intents WHERE id=?",
        id,
      );
      if (row) {
        const intent: CaptureIntent = JSON.parse(row.value);
        await db.runAsync(
          "UPDATE capture_intents SET value=? WHERE id=?",
          JSON.stringify(completedCaptureManifest(intent)),
          id,
        );
      }
    },
    get,
    list: async () =>
      (await db.getAllAsync<{ value: string }>("SELECT value FROM records"))
        .map((r) => JSON.parse(r.value) as LocalRecord)
        .sort((a, b) =>
          b.document.createdAt.localeCompare(a.document.createdAt),
        ),
    save: (document) =>
      mutate(document.id, (r) =>
        savedRecord(inspectionSchema.parse(document), r),
      ),
    acknowledge: (id, version, revision, document) =>
      mutate(
        id,
        (r) => r && acknowledgedRecord(r, version, revision, document),
      ),
    fail: (id, error) => mutate(id, (r) => r && failedRecord(r, error)),
    importRemote: (document: Inspection, revision: number) =>
      mutate(document.id, (r) =>
        r?.dirty
          ? r
          : {
              document: inspectionSchema.parse(document),
              remoteRevision: revision,
              localVersion: r?.localVersion ?? 0,
              dirty: false,
              attempts: 0,
              nextAttemptAt: 0,
              error: null,
            },
      ),
  };
}
