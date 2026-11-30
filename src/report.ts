import type { Inspection } from "./domain";
export const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function draftGroups(i: Inspection) {
  const groups = new Map<
    string,
    { section: string; label: string; observationIds: string[] }
  >();
  for (const o of i.observations) {
    const usable = o.review !== "rejected" ? o.suggestion : null;
    const section = usable?.reportSection || "Recorded observations";
    const label =
      usable?.groupLabel ||
      [o.area, o.room].filter(Boolean).join(" / ") ||
      "Ungrouped";
    const key = (section + "|" + label).trim().toLowerCase();
    const group = groups.get(key) || { section, label, observationIds: [] };
    group.observationIds.push(o.id);
    groups.set(key, group);
  }
  return [...groups.values()];
}
export function reportHtml(
  i: Inspection,
  evidenceImages: Record<string, string> = {},
  brand = i.templateConfiguration.brand,
): string {
  const e = escapeHtml;
  const grouped = draftGroups(i).flatMap((g) =>
    g.observationIds.map((id) => i.observations.find((o) => o.id === id)!),
  );
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page{size:A4;margin:18mm}body{font-family:Arial,sans-serif;color:#173436;font-size:11px;line-height:1.6}
    h1{font-size:29px;margin:4px 0}h2{font-size:18px}h3{font-size:14px}.brand{letter-spacing:3px;color:#167165;font-weight:bold}
    .meta{color:#506664}.tag{border:1px solid #a9b9b2;padding:4px 8px;display:inline-block;font-size:10px}
    article{border-top:1px solid #c8d9d1;padding-top:12px;margin-top:20px;break-inside:avoid}p{white-space:pre-wrap}
    img{max-width:220px;max-height:170px;margin:6px}.evidence{font-size:9px;color:#52645d}footer{margin-top:30px;border-top:1px solid #bbb;font-size:9px}
  </style></head><body><div class="brand">${e(brand)}</div><h1>${e(i.templateConfiguration.reportTitle)}</h1>
  <span class="tag">${i.synthetic ? "SYNTHETIC DEMONSTRATION · " : ""}${i.status === "approved" ? "INSPECTOR REVIEWED" : "DRAFT · REVIEW REQUIRED"}</span>
  <h2>${e(i.site || "Site not entered")}</h2><div class="meta">Customer: ${e(i.customer)}<br>Inspection: ${e(i.id)}<br>Captured: ${e(i.createdAt)}<br>Type: ${e(i.template)}</div>
  ${i.localImport ? `<p class="meta">Imported local mock snapshot. Imported AI suggestions were simulated drafts. Original local inspection: ${e(i.localImport.sourceInspectionId)}. Inspector findings require review.</p>` : ""}
  <p>Location readings describe the device position, not a precise asset location.</p>
  <p>${e(i.description)}</p><h2>Inspector report summary</h2><p>${e(i.reportSummary)}</p>
  <h2>AI executive summary · unverified draft</h2><p>${e(
    i.observations
      .filter((o) => o.review !== "rejected")
      .map((o) => o.suggestion?.executiveSummary || "")
      .filter(Boolean)
      .join("\n"),
  )}</p>
  ${grouped
    .map(
      (
        o,
        index,
      ) => `<article><h2>AI suggested section/group · unverified: ${e(o.review !== "rejected" ? [o.suggestion?.reportSection, o.suggestion?.groupLabel].filter(Boolean).join(" / ") || "Recorded observations" : "Recorded observations")}</h2><h3>${index + 1}. ${e([o.area, o.room, o.asset].filter(Boolean).join(" / ") || "Observation")}</h3>
  <span class="tag">${o.review === "approved" ? "VERIFIED BY INSPECTOR" : o.review === "rejected" ? "AI SUGGESTION REJECTED" : "UNVERIFIED · REVIEW REQUIRED"}</span>
  <p>${e(o.review === "approved" ? o.verifiedText : o.text || "No inspector text recorded.")}</p>
  ${o.suggestion && o.review !== "rejected" ? '<div class="meta"><strong>AI draft · unverified</strong><p>' + e(o.suggestion.professionalDescription || "") + "</p><p>Likely asset: " + e(o.suggestion.likelyAssetType || "Unknown") + " · Group: " + e(o.suggestion.groupLabel || "Ungrouped") + "</p><p>Suggested follow-ups: " + e((o.suggestion.followUpActions || []).join("; ")) + "</p><p>Limitations: " + e((o.suggestion.limitations || []).join("; ")) + "</p><p>Supporting evidence: " + e((o.suggestion.supportingEvidenceIds || []).join(", ")) + "</p></div>" : ""}
  ${o.suggestion && o.review !== "rejected" ? `<p class="meta">AI suggested category (unverified): ${e(o.suggestion.category)}</p>` : ""}
  ${o.transcript ? `<p>AI transcript — unverified: ${e(o.transcript)}</p>` : ""}
  ${o.evidence.map((ev) => `<div class="evidence">${e(ev.kind)} evidence ${e(ev.id)}${ev.synthetic ? " · SYNTHETIC" : ""}<br>${e(ev.capturedAt)} · ${ev.location ? `${ev.location.latitude}, ${ev.location.longitude} · device reading ${e(ev.location.timestamp || "time unavailable")} (${e(ev.location.provenance || "legacy-device-reading")}) · reported accuracy ${ev.location.accuracy === null ? "unknown" : `${ev.location.accuracy} m`}` : "Location unavailable"}<br>SHA-256: ${e(ev.sha256 || "not available")}${!evidenceImages[ev.id] && ev.kind === "photo" ? "<br>Photo preview unavailable; original evidence reference retained." : ""}${evidenceImages[ev.id] && ev.kind === "photo" ? `<br><img src="${e(evidenceImages[ev.id]!)}">` : ""}</div>`).join("")}
  </article>`,
    )
    .join("")}
  <footer>Original evidence is retained separately. AI assistance does not establish defects, dimensions, condition ratings or compliance. Only inspector-approved findings are marked verified. ${e(i.id)}</footer></body></html>`;
}
