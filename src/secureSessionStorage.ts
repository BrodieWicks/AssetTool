// Supabase sessions can exceed SecureStore's per-item size on some platforms.
// Write encrypted chunks first, then atomically switch the small descriptor.
export interface SecureKV {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
interface Descriptor {
  version: 1;
  generation: string;
  count: number;
}
function descriptor(value: string | null): Descriptor | null {
  if (!value) return null;
  try {
    const v = JSON.parse(value);
    return v.version === 1 &&
      typeof v.generation === "string" &&
      Number.isInteger(v.count) &&
      v.count > 0 &&
      v.count <= 64
      ? v
      : null;
  } catch {
    return null;
  }
}
export function secureSessionStorage(
  kv: SecureKV,
  uuid: () => string,
): SecureKV {
  const clear = async (key: string, d: Descriptor) => {
    await Promise.all(
      Array.from({ length: d.count }, (_, n) =>
        kv.removeItem(`${key}.${d.generation}.${n}`),
      ),
    );
  };
  return {
    getItem: async (key) => {
      const raw = await kv.getItem(key);
      const d = descriptor(raw);
      if (!d) return raw; // tolerate a session written by an earlier app version
      const chunks = await Promise.all(
        Array.from({ length: d.count }, (_, n) =>
          kv.getItem(`${key}.${d.generation}.${n}`),
        ),
      );
      return chunks.some((c) => c === null) ? null : chunks.join("");
    },
    setItem: async (key, value) => {
      const previous = descriptor(await kv.getItem(key));
      const chunks = value.match(/.{1,1500}/gs) || [""];
      if (chunks.length > 64)
        throw new Error("Session exceeds secure storage allowance.");
      const d: Descriptor = {
        version: 1,
        generation: uuid(),
        count: chunks.length,
      };
      await Promise.all(
        chunks.map((chunk, n) =>
          kv.setItem(`${key}.${d.generation}.${n}`, chunk),
        ),
      );
      await kv.setItem(key, JSON.stringify(d));
      if (previous) await clear(key, previous).catch(() => {});
    },
    removeItem: async (key) => {
      const d = descriptor(await kv.getItem(key));
      await kv.removeItem(key);
      if (d) await clear(key, d);
    },
  };
}
