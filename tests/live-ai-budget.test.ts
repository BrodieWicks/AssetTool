import { expect, it } from "vitest";
import { guardLiveSubmission } from "../scripts/live-ai-budget";

it("blocks uncertain retries and every unacknowledged submission", () => {
  expect(() =>
    guardLiveSubmission(
      [{ state: "unknown", inspectionId: "held" }],
      "held",
      0.01,
      0.01,
    ),
  ).toThrow("reconciliation");
  expect(() =>
    guardLiveSubmission([{ state: "unknown" }], "new", 0.01, 0.01),
  ).toThrow("reconciliation");
  expect(() =>
    guardLiveSubmission(
      [{ state: "pending", inspectionId: "held" }],
      "new",
      0.01,
      0.01,
    ),
  ).toThrow("reconciliation");
});
it("counts old reservations when testing an independent inspection", () => {
  const held = [{ state: "unknown", inspectionId: "held" }];
  expect(() => guardLiveSubmission(held, "independent", 0.99, 0.02)).toThrow(
    "spend",
  );
  expect(() =>
    guardLiveSubmission(held, "independent", 0.99, 0.005),
  ).not.toThrow();
  expect(() => guardLiveSubmission(held, "independent", 1, 0)).toThrow("spend");
});
it("stops at twenty submissions and rejects invalid monetary inputs", () => {
  expect(() =>
    guardLiveSubmission(Array(20).fill({ state: "completed" }), "new", 0, 0.01),
  ).toThrow("20-submission");
  for (const value of [NaN, Infinity, -1]) {
    expect(() => guardLiveSubmission([], "new", value, 0.01)).toThrow("spend");
    expect(() => guardLiveSubmission([], "new", 0, value)).toThrow("spend");
  }
});
