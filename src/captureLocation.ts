import type { Location } from "./domain";
export function deviceReading(
  r: {
    timestamp: number;
    coords: { latitude: number; longitude: number; accuracy: number | null };
  },
  provenance: "recent-device-reading" | "device-reading",
): Location | null {
  const { latitude, longitude, accuracy } = r.coords;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    !Number.isFinite(r.timestamp)
  )
    return null;
  return {
    latitude,
    longitude,
    accuracy:
      accuracy !== null && Number.isFinite(accuracy) && accuracy >= 0
        ? accuracy
        : null,
    timestamp: new Date(r.timestamp).toISOString(),
    provenance,
  };
}
export function recentLocation(
  r: Location | null,
  now = Date.now(),
): Location | null {
  if (!r?.timestamp) return null;
  const age = now - Date.parse(r.timestamp);
  return Number.isFinite(age) && age >= -5000 && age <= 120000
    ? { ...r }
    : null;
}
