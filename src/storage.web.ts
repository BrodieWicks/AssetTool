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
// Browser preview uses IndexedDB; iOS and Android use SQLite through storage.ts.
export async function openLocalStore(scope: string): Promise<LocalStore> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(`impulse-${scope}`, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("records"))
        request.result.createObjectStore("records", { keyPath: "id" });
      if (!request.result.objectStoreNames.contains("capture_intents"))
        request.result.createObjectStore("capture_intents", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const all = async () =>
    new Promise<LocalRecord[]>((resolve, reject) => {
      const tx = db.transaction("records", "readonly");
      const request = tx.objectStore("records").getAll();
      request.onsuccess = () =>
        resolve(request.result.map((r: any) => r.value));
      request.onerror = () => reject(request.error);
    });
  const get = async (id: string) =>
    (await all()).find((r) => r.document.id === id);
  const mutate = async (
    id: string,
    fn: (r: LocalRecord | undefined) => LocalRecord | undefined,
  ) =>
    new Promise<void>((resolve, reject) => {
      const tx = db.transaction("records", "readwrite");
      const store = tx.objectStore("records");
      const request = store.get(id);
      request.onsuccess = () => {
        const value = fn(request.result?.value);
        if (value) store.put({ id, value });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  const journal = <T>(
    mode: IDBTransactionMode,
    action: (s: IDBObjectStore) => IDBRequest<T>,
  ) =>
    new Promise<T>((resolve, reject) => {
      const tx = db.transaction("capture_intents", mode);
      const req = action(tx.objectStore("capture_intents"));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  return {
    stageCapture: async (intent) => {
      await journal("readwrite", (s) => s.put(intent));
    },
    pendingCaptures: async () =>
      (
        (await journal("readonly", (s) => s.getAll())) as CaptureIntent[]
      ).filter((intent) => !intent.completed),
    completeCapture: async (id) => {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("capture_intents", "readwrite");
        const table = tx.objectStore("capture_intents");
        const req = table.get(id);
        req.onsuccess = () => {
          if (req.result) table.put(completedCaptureManifest(req.result));
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    },
    get,
    list: async () =>
      (await all()).sort((a, b) =>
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
