import { Directory, File, Paths } from "expo-file-system";
import { defaultDatabaseDirectory, openDatabaseAsync } from "expo-sqlite";

export interface LocalDiagnostics {
  mockDatabases: { scope: string; name: string; records: number | null }[];
  otherDatabaseCount: number;
  evidenceFiles: number;
  note: string;
}
// Only inspect this Expo experience's existing directories. Do not create or
// migrate databases, traverse other experiences, or read inspection documents.
export async function inspectLocalHistory(): Promise<LocalDiagnostics> {
  const result: LocalDiagnostics = {
    mockDatabases: [],
    otherDatabaseCount: 0,
    evidenceFiles: 0,
    note: "Only this Expo Go experience is visible. No records or files were changed.",
  };
  const evidence = new Directory(Paths.document, "evidence");
  if (evidence.exists)
    result.evidenceFiles = evidence
      .list()
      .filter(
        (f) => f instanceof File && /\.(jpg|m4a|webm)$/.test(f.name),
      ).length;
  if (!defaultDatabaseDirectory) return result;
  const directory = new Directory(defaultDatabaseDirectory);
  if (!directory.exists) return result;
  for (const file of directory.list()) {
    if (!(file instanceof File) || !file.name.endsWith(".db")) continue;
    if (!/^impulse-demo-[a-zA-Z0-9-]+\.db$/.test(file.name)) {
      result.otherDatabaseCount++;
      continue;
    }
    let records: number | null = null;
    const db = await openDatabaseAsync(file.name, { useNewConnection: true });
    try {
      await db.execAsync("PRAGMA query_only=ON");
      const table = await db.getFirstAsync<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='records'",
      );
      if (table)
        records =
          (
            await db.getFirstAsync<{ n: number }>(
              "SELECT count(*) AS n FROM records",
            )
          )?.n ?? 0;
    } catch {
      /* Report unreadable metadata without exposing record contents. */
    } finally {
      await db.closeAsync();
    }
    result.mockDatabases.push({
      scope: file.name.slice(8, -3),
      name: file.name,
      records,
    });
  }
  return result;
}
