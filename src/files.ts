import { File, Directory, Paths } from "expo-file-system";
import { Image } from "react-native";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { digest, CryptoDigestAlgorithm } from "expo-crypto";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import type { Inspection } from "./domain";
import { reportHtml } from "./report";
import { evidenceFilename } from "./mediaPaths";
export function resolveFileUri(uri: string) {
  const name = evidenceFilename(uri);
  return name ? new File(Paths.document, "evidence", name).uri : uri;
}
export function retainedUri(id: string, extension: string) {
  if (
    !/^[a-zA-Z0-9-]+$/.test(id) ||
    !["jpg", "m4a", "webm"].includes(extension)
  )
    throw new Error("Invalid evidence filename.");
  return "evidence://" + id + "." + extension;
}
export async function readBytes(uri: string): Promise<Uint8Array> {
  const file = new File(resolveFileUri(uri));
  if (!file.exists || !file.size)
    throw new Error(
      "Evidence file is missing or empty. Retry capture recovery or synchronisation.",
    );
  const bytes = await file.bytes();
  if (!bytes.length) throw new Error("Evidence file is empty.");
  return bytes;
}
export async function sha256(bytes: Uint8Array) {
  const result = await digest(
    CryptoDigestAlgorithm.SHA256,
    new Uint8Array(bytes),
  );
  return Array.from(new Uint8Array(result), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function validatePhoto(uri: string) {
  const bytes = await readBytes(uri);
  if (bytes[0] !== 255 || bytes[1] !== 216)
    throw new Error("Photograph is not valid JPEG data.");
  await new Promise<void>((resolve, reject) =>
    Image.getSize(
      resolveFileUri(uri),
      (w, h) =>
        w > 0 && h > 0
          ? resolve()
          : reject(new Error("Empty image dimensions.")),
      reject,
    ),
  );
}
export async function removeStagedFile(uri: string) {
  const file = new File(resolveFileUri(uri));
  if (file.exists) file.delete();
}
async function atomicWrite(
  id: string,
  extension: string,
  produce: (file: File) => Promise<void>,
) {
  const stable = retainedUri(id, extension);
  const dir = new Directory(Paths.document, "evidence");
  dir.create({ idempotent: true, intermediates: true });
  const target = new File(resolveFileUri(stable));
  const stage = new File(dir, id + "." + extension + ".part");
  if (stage.exists) stage.delete();
  try {
    await produce(stage);
    if (!stage.exists || !stage.size)
      throw new Error("Evidence write did not produce a non-empty file.");
    await stage.move(target, { overwrite: false });
    if (!target.exists || !target.size)
      throw new Error("Evidence destination is missing.");
    return stable;
  } catch (e) {
    if (stage.exists) stage.delete();
    throw e;
  }
}
export async function writeBytes(
  bytes: Uint8Array,
  id: string,
  extension: string,
) {
  const stable = retainedUri(id, extension);
  const target = new File(resolveFileUri(stable));
  if (target.exists) {
    if ((await sha256(await readBytes(stable))) !== (await sha256(bytes)))
      throw new Error("Existing immutable evidence differs.");
    return stable;
  }
  return atomicWrite(id, extension, async (file) => {
    file.create({ overwrite: false });
    await file.write(bytes);
  });
}
export async function retainFile(uri: string, id: string, extension: string) {
  const source = new File(resolveFileUri(uri));
  const bytes = await readBytes(uri);
  if (extension === "jpg") await validatePhoto(uri);
  const stable = retainedUri(id, extension);
  const target = new File(resolveFileUri(stable));
  if (target.exists) {
    if ((await sha256(await readBytes(stable))) !== (await sha256(bytes)))
      throw new Error("Existing immutable evidence differs.");
    return stable;
  }
  const result = await atomicWrite(id, extension, async (stage) => {
    await source.copy(stage, { overwrite: false });
    if ((await sha256(await stage.bytes())) !== (await sha256(bytes)))
      throw new Error("Evidence copy checksum mismatch.");
  });
  if (extension === "jpg") await validatePhoto(result);
  return result;
}
export async function resizePhoto(
  uri: string,
  id: string,
  width: number,
  height: number,
) {
  await validatePhoto(uri);
  const stable = retainedUri(id + "-ai", "jpg");
  if (new File(resolveFileUri(stable)).exists) {
    await validatePhoto(stable);
    return stable;
  }
  const context = ImageManipulator.manipulate(resolveFileUri(uri));
  if (Math.max(width, height) > 1280)
    context.resize(width >= height ? { width: 1280 } : { height: 1280 });
  let rendered: Awaited<ReturnType<typeof context.renderAsync>> | undefined;
  try {
    rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({
      compress: 0.75,
      format: SaveFormat.JPEG,
    });
    try {
      return await retainFile(saved.uri, id + "-ai", "jpg");
    } finally {
      await removeStagedFile(saved.uri).catch(() => {});
    }
  } finally {
    rendered?.release();
    context.release();
  }
}
export async function exportReport(inspection: Inspection) {
  if (inspection.reportDetails?.branding) {
    const { hydrateReportInspection } = await import("./brandingMedia");
    inspection = await hydrateReportInspection(inspection);
  }
  const images: Record<string, string> = {};
  for (const e of inspection.observations.flatMap((o) => o.evidence))
    if (e.kind === "photo" && !e.synthetic) {
      try {
        const uri = e.aiUri || e.originalUri;
        images[e.id] =
          "data:image/jpeg;base64," +
          (await new File(resolveFileUri(uri)).base64());
      } catch {
        /* The report still retains the evidence reference and marks its image unavailable. */
      }
    }
  const result = await Print.printToFileAsync({
    html: reportHtml(inspection, images)
      .replace(
        "footer{display:none}",
        "footer{font-size:8pt;break-inside:avoid;margin-top:8pt}",
      )
      .replace(
        "</style>",
        ".branding-header,.branding-footer{display:none}@page:first{@top-center{background-image:none}@bottom-center{background-image:none}}@page{@top-center{background-image:none}@bottom-center{background-image:none}@bottom-left{content:none}@bottom-right{content:none}}</style>",
      ),
  });
  const { stampReportPdf } = await import("./reportPdf");
  const { buildReport } = await import("./reportModel");
  const pdfBytes = await stampReportPdf(
    await new File(result.uri).bytes(),
    buildReport(inspection),
  );
  await new File(result.uri).write(pdfBytes);
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(result.uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
    });
  else await Print.printAsync({ uri: result.uri });
}

export async function exportWord(i: Inspection) {
  if (i.reportDetails?.branding) {
    const { hydrateReportInspection } = await import("./brandingMedia");
    i = await hydrateReportInspection(i);
  }
  const { buildReport } = await import("./reportModel");
  const { reportDocx } = await import("./reportDocx");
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
  const file = new File(Paths.cache, "inspection-report.docx");
  file.create({ overwrite: true });
  await file.write(bytes);
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, {
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      UTI: "org.openxmlformats.wordprocessingml.document",
    });
  else throw new Error("Document sharing is unavailable on this device.");
}

export async function exportAudit(i: Inspection) {
  const json = JSON.stringify(
    { format: "impulse-evidence-audit/1", inspection: i },
    null,
    2,
  );
  const file = new File(Paths.cache, "inspection-audit.json");
  file.create({ overwrite: true });
  await file.write(json);
  await Sharing.shareAsync(file.uri, { mimeType: "application/json" });
}
