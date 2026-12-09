import type { LocalDiagnostics } from "./localDiagnostics";
export async function inspectLocalHistory(): Promise<LocalDiagnostics> {
  const result: LocalDiagnostics = {
    mockDatabases: [],
    otherDatabaseCount: 0,
    evidenceFiles: 0,
    note: "This browser can see only its own IndexedDB. iPhone SQLite and evidence are not accessible from the PC. No records were changed.",
  };
  if (!indexedDB.databases) return result;
  for (const info of await indexedDB.databases()) {
    const name = info.name || "";
    if (!name.startsWith("impulse-demo-")) {
      if (name.startsWith("impulse-")) result.otherDatabaseCount++;
      continue;
    }
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(name);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const records = db.objectStoreNames.contains("records")
        ? await new Promise<number>((resolve, reject) => {
            const req = db
              .transaction("records", "readonly")
              .objectStore("records")
              .count();
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          })
        : null;
      result.mockDatabases.push({ name, scope: name.slice(8), records });
    } finally {
      db.close();
    }
  }
  return result;
}
