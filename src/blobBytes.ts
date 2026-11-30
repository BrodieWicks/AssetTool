// RN Blob lacks arrayBuffer(). FileReader.readAsDataURL is supported by Expo Go.
// Node/browser Blobs keep their native arrayBuffer fast path.
export async function blobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function")
    return new Uint8Array(await blob.arrayBuffer());
  if (typeof FileReader !== "function")
    throw new Error("Evidence reader is unavailable.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const fail = () =>
      reject(new Error("Evidence download could not be read."));
    reader.onerror = fail;
    reader.onabort = fail;
    reader.onload = () => {
      try {
        if (typeof reader.result !== "string") throw new Error();
        const match = /^data:[^,]*;base64,([A-Za-z0-9+/]*={0,2})$/.exec(
          reader.result,
        );
        if (!match || match[1]!.length % 4 !== 0) throw new Error();
        const text = match[1]!,
          alphabet =
            "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        const padding = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0;
        const bytes = new Uint8Array((text.length / 4) * 3 - padding);
        let position = 0;
        for (let n = 0; n < text.length; n += 4) {
          const value =
            (alphabet.indexOf(text[n]!) << 18) |
            (alphabet.indexOf(text[n + 1]!) << 12) |
            (Math.max(0, alphabet.indexOf(text[n + 2]!)) << 6) |
            Math.max(0, alphabet.indexOf(text[n + 3]!));
          for (const shift of [16, 8, 0])
            if (position < bytes.length)
              bytes[position++] = (value >> shift) & 255;
        }
        resolve(bytes);
      } catch {
        fail();
      }
    };
    try {
      reader.readAsDataURL(blob);
    } catch {
      fail();
    }
  });
}
