import type { Inspection, Observation, Evidence } from "./domain";
export interface LocalRecord {
  document: Inspection;
  remoteRevision: number;
  localVersion: number;
  dirty: boolean;
  attempts: number;
  nextAttemptAt: number;
  error: string | null;
}
export interface CaptureIntent {
  id: string;
  inspectionId: string;
  observation: Observation;
  evidence: Evidence;
  sourceUri: string;
  error?: string;
  completed?: boolean;
}
export interface LocalStore {
  stageCapture(intent: CaptureIntent): Promise<void>;
  pendingCaptures(): Promise<CaptureIntent[]>;
  completeCapture(id: string): Promise<void>;
  list(): Promise<LocalRecord[]>;
  get(id: string): Promise<LocalRecord | undefined>;
  save(document: Inspection): Promise<void>;
  acknowledge(
    id: string,
    version: number,
    revision: number,
    document?: Inspection,
  ): Promise<void>;
  fail(id: string, error: string): Promise<void>;
  importRemote(document: Inspection, revision: number): Promise<void>;
}
export function savedRecord(
  document: Inspection,
  previous?: LocalRecord,
): LocalRecord {
  return {
    document,
    remoteRevision: previous?.remoteRevision ?? 0,
    localVersion: (previous?.localVersion ?? 0) + 1,
    dirty: true,
    attempts: 0,
    nextAttemptAt: 0,
    error: null,
  };
}
export function failedRecord(record: LocalRecord, error: string): LocalRecord {
  return {
    ...record,
    dirty: true,
    attempts: record.attempts + 1,
    error,
    nextAttemptAt:
      Date.now() + Math.min(300000, 1000 * 2 ** Math.min(record.attempts, 8)),
  };
}
export function acknowledgedRecord(
  record: LocalRecord,
  version: number,
  revision: number,
  document?: Inspection,
): LocalRecord {
  const same = record.localVersion === version;
  return {
    ...record,
    document: same && document ? document : record.document,
    remoteRevision: revision,
    dirty: same ? !document : true,
    error: null,
    attempts: 0,
    nextAttemptAt: 0,
  };
}

export function completedCaptureManifest(intent: CaptureIntent): CaptureIntent {
  return {
    ...intent,
    completed: true,
    error: undefined,
    sourceUri: "",
    observation: {
      ...intent.observation,
      evidence: [],
      suggestion: null,
      transcript: "",
      verifiedText: "",
      review: "pending",
      reviewedAt: null,
    },
  };
}
