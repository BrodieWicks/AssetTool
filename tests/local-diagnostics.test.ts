import { expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  opened: [] as string[],
  queries: [] as string[],
  closed: 0,
}));
vi.mock("expo-file-system", () => {
  class File {
    constructor(public name: string) {}
  }
  class Directory {
    uri: string;
    constructor(...parts: any[]) {
      this.uri = parts.join("/");
    }
    get exists() {
      return true;
    }
    list() {
      return this.uri.endsWith("/evidence")
        ? [
            new File("original.jpg"),
            new File("voice.m4a"),
            new File("staging.part"),
          ]
        : [
            new File("impulse-demo-old.db"),
            new File("impulse-other-user.db"),
            new File("impulse-demo-old.db-wal"),
          ];
    }
  }
  return { File, Directory, Paths: { document: "documents" } };
});
vi.mock("expo-sqlite", () => ({
  defaultDatabaseDirectory: "sqlite",
  openDatabaseAsync: vi.fn(async (name: string, options: any) => {
    state.opened.push(name);
    expect(options.useNewConnection).toBe(true);
    return {
      execAsync: async (q: string) => {
        state.queries.push(q);
      },
      getFirstAsync: async (q: string) => {
        state.queries.push(q);
        return q.includes("sqlite_master") ? { name: "records" } : { n: 4 };
      },
      closeAsync: async () => {
        state.closed++;
      },
    };
  }),
}));
import { inspectLocalHistory } from "../src/localDiagnostics";
it("inspects existing mock database counts without reading records, opening another user scope or altering schema", async () => {
  const result = await inspectLocalHistory();
  expect(result.mockDatabases).toEqual([
    { name: "impulse-demo-old.db", scope: "demo-old", records: 4 },
  ]);
  expect(result.evidenceFiles).toBe(2);
  expect(result.otherDatabaseCount).toBe(1);
  expect(state.opened).toEqual(["impulse-demo-old.db"]);
  expect(state.closed).toBe(1);
  expect(state.queries[0]).toBe("PRAGMA query_only=ON");
  expect(
    state.queries.every(
      (q) => q.startsWith("SELECT") || q === "PRAGMA query_only=ON",
    ),
  ).toBe(true);
  expect(state.queries.some((q) => q.includes("value"))).toBe(false);
});
