import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { newObservation } from "../src/domain";
import {
  hasCaptureContent,
  carryCaptureLabels,
  amendCapture,
} from "../src/captureWorkflow";
it("labels alone do not create persisted observations; notes or evidence do", () => {
  const o = newObservation(randomUUID());
  o.area = "Level 1";
  o.room = "East";
  expect(hasCaptureContent(o)).toBe(false);
  o.text = "   ";
  expect(hasCaptureContent(o)).toBe(false);
  o.text = "Inspector note";
  expect(hasCaptureContent(o)).toBe(true);
});
it("carries optional area and room forward without asset-specific metadata or evidence", () => {
  const o = newObservation(randomUUID(), {
    area: "North",
    room: "Plant",
    asset: "Pump",
  });
  const next = newObservation(randomUUID(), carryCaptureLabels(o));
  expect(next.area).toBe("North");
  expect(next.room).toBe("Plant");
  expect(next.asset).toBe("");
  expect(next.evidence).toEqual([]);
  expect(next.text).toBe("");
  expect(hasCaptureContent(next)).toBe(false);
});

it("new capture invalidates prior approval even after all content was cleared", () => {
  const o = newObservation(randomUUID());
  o.text = "Old note";
  o.verifiedText = "Verified old note";
  o.review = "approved";
  o.reviewedAt = new Date().toISOString();
  const empty = amendCapture(o, { text: "" }, true);
  expect(hasCaptureContent(empty)).toBe(false);
  const next = amendCapture(empty, { text: "Replacement" }, true);
  expect(next.review).toBe("pending");
  expect(next.verifiedText).toBe("");
  expect(next.reviewedAt).toBeNull();
});
