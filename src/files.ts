import { File, Directory, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { digest, CryptoDigestAlgorithm } from "expo-crypto";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import type { Inspection } from "./domain";
import { reportHtml } from "./report";
export async function readBytes(uri: string): Promise<Uint8Array> {
  return new File(uri).bytes();
}
export async function sha256(bytes: Uint8Array): Promise<string> {
  const result = await digest(
    CryptoDigestAlgorithm.SHA256,
    new Uint8Array(bytes),
  );
  return Array.from(new Uint8Array(result), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function writeBytes(
  bytes: Uint8Array,
  id: string,
  extension: string,
) {
  const dir = new Directory(Paths.document, "evidence");
  dir.create({ idempotent: true, intermediates: true });
  const target = new File(dir, `${id}.${extension}`);
  target.create({ overwrite: false });
  target.write(bytes);
  return target.uri;
}
export async function retainFile(uri: string, id: string, extension: string) {
  const dir = new Directory(Paths.document, "evidence");
  dir.create({ idempotent: true, intermediates: true });
  const target = new File(dir, `${id}.${extension}`);
  new File(uri).copy(target);
  return target.uri;
}
export async function resizePhoto(
  uri: string,
  id: string,
  width: number,
  height: number,
) {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1280)
    context.resize(width >= height ? { width: 1280 } : { height: 1280 });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    compress: 0.75,
    format: SaveFormat.JPEG,
  });
  return retainFile(saved.uri, `${id}-ai`, "jpg");
}
export async function exportReport(inspection: Inspection) {
  const images: Record<string, string> = {};
  for (const e of inspection.observations.flatMap((o) => o.evidence))
    if (e.kind === "photo" && e.aiUri)
      images[e.id] =
        `data:image/jpeg;base64,${await new File(e.aiUri).base64()}`;
  const result = await Print.printToFileAsync({
    html: reportHtml(inspection, images),
  });
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(result.uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
    });
  else await Print.printAsync({ uri: result.uri });
}
