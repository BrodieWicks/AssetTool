import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { syntheticInspection } from "../src/synthetic";
import { mockSuggestion, reviewObservation } from "../src/domain";
import { reportHtml, auditReportHtml } from "../src/report";
it("exports editable manual findings without a provider and escapes untrusted content", () => {
  const i = syntheticInspection(randomUUID);
  const o = i.observations[0]!;
  o.text = '<script>alert("x")</script>';
  o.suggestion = mockSuggestion(o);
  const html = auditReportHtml(i);
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).toContain("UNVERIFIED");
  expect(html).toContain(o.evidence[0]!.id);
  expect(html).toContain("SYNTHETIC");
});
it("requires explicit inspector approval with non-empty text", () => {
  const i = syntheticInspection(randomUUID);
  const o = i.observations[0]!;
  expect(() => reviewObservation(o, "approved", "")).toThrow("verified");
  i.observations[0] = reviewObservation(
    o,
    "approved",
    "Inspector reviewed and entered this finding.",
  );
  expect(reportHtml(i)).toContain("VERIFIED BY INSPECTOR");
  expect(i.observations[0].text).toBe(o.text);
});
