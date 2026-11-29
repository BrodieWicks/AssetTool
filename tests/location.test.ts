import { expect, it } from "vitest";
import { deviceReading, recentLocation } from "../src/captureLocation";
it("records device provenance/time and preserves unknown accuracy without blocking capture", () => {
  const r = deviceReading(
    {
      timestamp: 10000,
      coords: { latitude: -27, longitude: 153, accuracy: -1 },
    },
    "device-reading",
  );
  expect(r?.accuracy).toBeNull();
  expect(r?.provenance).toBe("device-reading");
  expect(r?.timestamp).toBe(new Date(10000).toISOString());
  expect(recentLocation(r, 11000)).toEqual(r);
  expect(
    deviceReading(
      {
        timestamp: 10000,
        coords: { latitude: NaN, longitude: 153, accuracy: 4 },
      },
      "device-reading",
    ),
  ).toBeNull();
});
it("rejects stale, missing or implausibly future device readings without inventing a location", () => {
  const r = deviceReading(
    {
      timestamp: 10000,
      coords: { latitude: -27, longitude: 153, accuracy: 400 },
    },
    "recent-device-reading",
  );
  expect(recentLocation(r, 140000)).toBeNull();
  expect(recentLocation(r, 0)).toBeNull();
  expect(recentLocation(null)).toBeNull();
  expect(recentLocation(r, 11000)?.accuracy).toBe(400);
});
