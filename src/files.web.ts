import { hydrateReportInspection } from "./brandingMedia";
import { reportDocx } from "./reportDocx";
import { buildReport } from "./reportModel";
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
  try {
    i = await hydrateReportInspection(i);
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
  } catch (error) {
    windowRef.close();
    throw error;
  }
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

export async function exportWord(i: Inspection) {
  i = await hydrateReportInspection(i);
  const photos: Record<string, Uint8Array> = {};
  for (const e of i.observations.flatMap((o) => o.evidence))
    if (e.kind === "photo") {
      try {
        photos[e.id] = await readBytes(e.aiUri || e.originalUri);
      } catch {
        /* Render explicit unavailable marker. */
      }
    }
  const bytes = await reportDocx(buildReport(i), photos);
  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }),
  );
  a.href = url;
  a.download = "inspection-report.docx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function exportAudit(i: Inspection) {
  const json = JSON.stringify(
    { format: "impulse-evidence-audit/1", inspection: i },
    null,
    2,
  );
  const url = URL.createObjectURL(
    new Blob([json], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "inspection-audit.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
