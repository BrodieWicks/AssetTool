import { digest, CryptoDigestAlgorithm } from "expo-crypto";
import type { Inspection } from "./domain";
import { reportHtml } from "./report";
export async function readBytes(uri: string) {
  return new Uint8Array(await (await fetch(uri)).arrayBuffer());
}
export async function sha256(bytes: Uint8Array) {
  const value = await digest(
    CryptoDigestAlgorithm.SHA256,
    new Uint8Array(bytes),
  );
  return Array.from(new Uint8Array(value), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function writeBytes(
  bytes: Uint8Array,
  _id: string,
  extension: string,
) {
  return dataUrl(
    new Blob([new Uint8Array(bytes)], {
      type:
        extension === "jpg"
          ? "image/jpeg"
          : extension === "webm"
            ? "audio/webm"
            : "audio/mp4",
    }),
  );
}
async function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
export async function retainFile(uri: string, _id: string, _extension: string) {
  const result = await dataUrl(await (await fetch(uri)).blob());
  if (!(await readBytes(result)).length) throw new Error("Empty capture file.");
  if (_extension === "jpg") await validatePhoto(result);
  return result;
}
export async function resizePhoto(
  uri: string,
  _id: string,
  width: number,
  height: number,
) {
  const image = new Image();
  image.src = uri;
  await image.decode();
  const scale = Math.min(1, 1280 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.75);
}
export async function exportReport(i: Inspection) {
  const windowRef = window.open("", "_blank");
  if (!windowRef) throw new Error("Allow pop-ups to print or save the PDF.");
  const images = Object.fromEntries(
    i.observations
      .flatMap((o) => o.evidence)
      .filter((e) => e.kind === "photo" && (e.aiUri || e.originalUri))
      .map((e) => [e.id, e.aiUri || e.originalUri]),
  );
  windowRef.document.write(reportHtml(i, images));
  windowRef.document.close();
  await Promise.all(
    Array.from(windowRef.document.images).map((image) =>
      image.decode().catch(() => {}),
    ),
  );
  windowRef.focus();
  windowRef.print();
}

export const resolveFileUri = (uri: string) => uri;
export const retainedUri = (_id: string, _ext: string) => "";
export async function validatePhoto(uri: string) {
  const bytes = await readBytes(uri);
  if (!bytes.length || bytes[0] !== 255 || bytes[1] !== 216)
    throw new Error("Missing or invalid JPEG.");
  const im = new Image();
  im.src = uri;
  await im.decode();
}
export async function removeStagedFile(_uri: string) {}
