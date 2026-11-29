export function evidenceFilename(uri: string): string | null {
  const raw = uri.startsWith("evidence://")
    ? uri.slice(11)
    : uri.includes("/Documents/evidence/")
      ? uri.split("/Documents/evidence/")[1]
      : null;
  if (!raw) return null;
  const name = decodeURIComponent(raw);
  if (!/^[a-zA-Z0-9-]+\.(jpg|m4a|webm)$/.test(name))
    throw new Error("Invalid evidence path.");
  return name;
}
