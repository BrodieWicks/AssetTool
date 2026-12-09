import type { Branding } from "./reportSettings";
export const imageKeys = ["logo", "headerImage", "footerImage"] as const;
export type ImageKey = (typeof imageKeys)[number];
export function imageOptions(b: Branding, key: ImageKey) {
  return (
    b.imageSettings?.[key] || {
      alignment: "left" as const,
      width: key === "logo" ? 130 : 640,
      height: key === "logo" ? 40 : 70,
      repeat: true,
    }
  );
}
export function ink(color: string) {
  const rgb = color
    .replace("#", "")
    .match(/../g)!
    .map((h) => parseInt(h, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]! > 0.179
    ? "#111111"
    : "#ffffff";
}
export function dimensions(bytes: Uint8Array) {
  let width = 0,
    height = 0,
    type: "png" | "jpeg";
  if (
    bytes.length > 24 &&
    bytes[0] === 137 &&
    bytes[1] === 80 &&
    bytes[2] === 78 &&
    bytes[3] === 71
  ) {
    type = "png";
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    width = v.getUint32(16);
    height = v.getUint32(20);
  } else if (bytes[0] === 255 && bytes[1] === 216) {
    type = "jpeg";
    for (let p = 2; p + 9 < bytes.length;) {
      if (bytes[p] !== 255) break;
      const marker = bytes[p + 1]!,
        len = (bytes[p + 2]! << 8) + bytes[p + 3]!;
      if ([192, 193, 194].includes(marker)) {
        height = (bytes[p + 5]! << 8) + bytes[p + 6]!;
        width = (bytes[p + 7]! << 8) + bytes[p + 8]!;
        break;
      }
      if (len < 2) break;
      p += len + 2;
    }
  } else throw new Error("Choose a PNG or JPEG image.");
  if (
    !width ||
    !height ||
    width > 8000 ||
    height > 8000 ||
    width * height > 24000000
  )
    throw new Error(
      "Branding images must have valid dimensions, at most 8000 pixels per side and 24 megapixels.",
    );
  return { width, height, type };
}
export function fit(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
) {
  const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
  return { width: width * ratio, height: height * ratio };
}
export function reportMargins(b: Branding) {
  const top =
    24 +
    imageKeys
      .filter((k) => k !== "footerImage" && b[k])
      .reduce((n, k) => n + (brandingSize(b, k, 0.75)?.height || 0) + 6, 0) +
    (b.showCompanyDetails === false
      ? 0
      : Math.max(
          24,
          Math.ceil(
            (b.companyName.length + b.contact.length + b.abn.length) / 95,
          ) * 13,
        ));
  const bottom =
    34 +
    (b.footerImage
      ? (brandingSize(b, "footerImage", 0.75)?.height || 0) + 8
      : 0) +
    (b.showFooterText === false || !b.footer
      ? 0
      : Math.max(12, Math.ceil(b.footer.length / 110) * 10));
  return { top, bottom };
}

export function brandingSize(b: Branding, key: ImageKey, scale = 1) {
  const options = imageOptions(b, key);
  const value = b[key];
  const match = value?.match(
    /^data:image\/(?:png|jpeg);base64,([a-z0-9+/=]+)$/i,
  );
  if (!match) return null;
  const { width, height } = dimensions(
    Uint8Array.from(atob(match[1]!), (c) => c.charCodeAt(0)),
  );
  const size = fit(width, height, options.width, options.height);
  return { width: size.width * scale, height: size.height * scale };
}

export function photoRows<T extends { large?: boolean }>(
  photos: T[],
  columns: 1 | 2,
) {
  const rows: T[][] = [];
  let pending: T[] = [];
  for (const photo of photos) {
    if (photo.large) {
      if (pending.length) rows.push(pending);
      rows.push([photo]);
      pending = [];
    } else {
      pending.push(photo);
      if (pending.length === columns) {
        rows.push(pending);
        pending = [];
      }
    }
  }
  if (pending.length) rows.push(pending);
  return rows;
}
