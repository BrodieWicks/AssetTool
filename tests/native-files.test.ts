import { beforeEach, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
const disk = vi.hoisted(() => ({
  files: new Map<string, Uint8Array>(),
  copyFails: false,
  renderFails: false,
}));
vi.mock("expo-file-system", () => {
  class File {
    uri: string;
    constructor(...parts: any[]) {
      this.uri = parts
        .map((p) => (typeof p === "string" ? p : p.uri))
        .join("/");
    }
    get exists() {
      return disk.files.has(this.uri);
    }
    get size() {
      return disk.files.get(this.uri)?.length || 0;
    }
    async bytes() {
      if (!this.exists) throw Error("missing");
      return disk.files.get(this.uri)!;
    }
    create() {
      disk.files.set(this.uri, new Uint8Array());
    }
    async write(b: Uint8Array) {
      await Promise.resolve();
      disk.files.set(this.uri, b);
    }
    async copy(dest: File) {
      await Promise.resolve();
      if (disk.copyFails) {
        disk.files.set(dest.uri, new Uint8Array());
        throw Error("copy interrupted");
      }
      disk.files.set(dest.uri, new Uint8Array(await this.bytes()));
    }
    async move(dest: File) {
      await Promise.resolve();
      if (dest.exists) throw Error("exists");
      disk.files.set(dest.uri, await this.bytes());
      disk.files.delete(this.uri);
      this.uri = dest.uri;
    }
    delete() {
      disk.files.delete(this.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(...p: any[]) {
      this.uri = p.map((x) => (typeof x === "string" ? x : x.uri)).join("/");
    }
    create() {}
  }
  return {
    File,
    Directory,
    Paths: { document: { uri: "file:///new-container/Documents" } },
  };
});
vi.mock("react-native", () => ({
  Image: { getSize: (_uri: string, ok: any) => ok(2000, 1000) },
}));
vi.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: () => ({
      resize() {},
      release() {},
      async renderAsync() {
        if (disk.renderFails) throw Error("compression failed");
        return {
          release() {},
          saveAsync: async () => ({ uri: "file:///rendered.jpg" }),
        };
      },
    }),
  },
}));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "sha256" },
  digest: async (_a: any, bytes: Uint8Array) =>
    new Uint8Array(createHash("sha256").update(bytes).digest()).buffer,
}));
vi.mock("expo-print", () => ({}));
vi.mock("expo-sharing", () => ({}));
import {
  retainFile,
  readBytes,
  writeBytes,
  resolveFileUri,
  resizePhoto,
} from "../src/files";
beforeEach(() => {
  disk.files.clear();
  disk.copyFails = false;
  disk.renderFails = false;
  disk.files.set(
    "file:///camera.jpg",
    new Uint8Array([255, 216, 1, 2, 255, 217]),
  );
});
it("awaits asynchronous copy and verifies the destination before returning a restart-stable URI", async () => {
  const uri = await retainFile("file:///camera.jpg", "photo-1", "jpg");
  expect(uri).toBe("evidence://photo-1.jpg");
  expect(await readBytes(uri)).toEqual(disk.files.get("file:///camera.jpg"));
  expect(
    resolveFileUri("file:///old-container/Documents/evidence/photo-1.jpg"),
  ).toBe("file:///new-container/Documents/evidence/photo-1.jpg");
});
it("rejects missing, empty and invalid JPEG sources without producing an original", async () => {
  await expect(retainFile("file:///missing.jpg", "x", "jpg")).rejects.toThrow(
    "missing",
  );
  disk.files.set("file:///empty.jpg", new Uint8Array());
  await expect(retainFile("file:///empty.jpg", "x", "jpg")).rejects.toThrow(
    "empty",
  );
  disk.files.set("file:///invalid.jpg", new Uint8Array([1, 2, 3]));
  await expect(retainFile("file:///invalid.jpg", "x", "jpg")).rejects.toThrow(
    "JPEG",
  );
  expect([...disk.files.keys()].some((k) => k.includes("/evidence/"))).toBe(
    false,
  );
});
it("cleans an interrupted staging file and can retry without duplicating the original", async () => {
  disk.copyFails = true;
  await expect(
    retainFile("file:///camera.jpg", "retry", "jpg"),
  ).rejects.toThrow("interrupted");
  expect([...disk.files.keys()].some((k) => k.endsWith(".part"))).toBe(false);
  disk.copyFails = false;
  await retainFile("file:///camera.jpg", "retry", "jpg");
  await retainFile("file:///camera.jpg", "retry", "jpg");
  expect(
    [...disk.files.keys()].filter((k) => k.includes("/evidence/")),
  ).toHaveLength(1);
});
it("awaits asynchronous writes and rejects replacement of an immutable original", async () => {
  await writeBytes(new Uint8Array([1, 2]), "audio", "m4a");
  expect(await readBytes("evidence://audio.m4a")).toEqual(
    new Uint8Array([1, 2]),
  );
  await expect(writeBytes(new Uint8Array([3]), "audio", "m4a")).rejects.toThrow(
    "differs",
  );
});
it("failed deferred compression leaves the verified original unchanged", async () => {
  const uri = await retainFile("file:///camera.jpg", "original", "jpg");
  disk.renderFails = true;
  await expect(resizePhoto(uri, "original", 2000, 1000)).rejects.toThrow(
    "compression",
  );
  expect(await readBytes(uri)).toEqual(disk.files.get("file:///camera.jpg"));
});
