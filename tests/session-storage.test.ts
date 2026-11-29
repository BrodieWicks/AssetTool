import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  secureSessionStorage,
  type SecureKV,
} from "../src/secureSessionStorage";
it("stores large native sessions in secure chunks, survives replacement and removes them on sign-out", async () => {
  const data = new Map<string, string>();
  const kv: SecureKV = {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      if (v.length > 2000) throw new Error("Item too large");
      data.set(k, v);
    },
    removeItem: async (k) => {
      data.delete(k);
    },
  };
  const storage = secureSessionStorage(kv, randomUUID);
  const token = "synthetic-session".repeat(1000);
  await storage.setItem("auth", token);
  expect(await storage.getItem("auth")).toBe(token);
  await storage.setItem("auth", "replacement");
  expect(await storage.getItem("auth")).toBe("replacement");
  expect(data.size).toBe(2);
  await storage.removeItem("auth");
  expect(data.size).toBe(0);
});
it("retains the previous session if writing new secure chunks is interrupted", async () => {
  const data = new Map<string, string>();
  let fail = false;
  const storage = secureSessionStorage(
    {
      getItem: async (k) => data.get(k) ?? null,
      setItem: async (k, v) => {
        if (fail && k !== "auth") throw new Error("OS write failed");
        data.set(k, v);
      },
      removeItem: async (k) => {
        data.delete(k);
      },
    },
    randomUUID,
  );
  await storage.setItem("auth", "previous");
  fail = true;
  await expect(storage.setItem("auth", "next")).rejects.toThrow(
    "OS write failed",
  );
  expect(await storage.getItem("auth")).toBe("previous");
});
