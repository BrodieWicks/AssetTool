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
export function auditReportHtml(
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
import { buildReport, type ReportDocument } from "./reportModel";
export { buildReport } from "./reportModel";
export function clientReportHtml(
  r: ReportDocument,
  images: Record<string, string> = {},
): string {
  const e = escapeHtml,
    b = r.branding;
  const footerCss =
    '"' +
    Array.from(
      `${b.companyName} | ${r.reference} / Revision ${r.revision}\n${b.footer}`,
    )
      .map((c) => "\\" + c.codePointAt(0)!.toString(16) + " ")
      .join("") +
    '"';
  const asset = (v: string) =>
    /^data:image\/(png|jpeg);base64,[a-z0-9+/=]+$/i.test(v) ? v : "";
  const img = (v: string, cls = "") =>
    asset(v) ? `<img class="${cls}" src="${asset(v)}">` : "";
  const p = (v: string) => `<p>${e(v || "Not provided")}</p>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
 @page{size:A4;margin:27mm 19mm 23mm;@bottom-left{content:${footerCss};font-family:Arial;font-size:8pt;white-space:pre-wrap;vertical-align:middle;width:85%}@bottom-right{content:'Page ' counter(page);font-size:8pt;width:15%}}
 *{box-sizing:border-box}body{font-family:'${b.bodyFont}';color:#263c3b;font-size:10pt;line-height:1.5;margin:0}h1,h2,h3{font-family:'${b.headingFont}';color:${b.primary};break-after:avoid}h1{font-size:28pt;line-height:1.15}h2{font-size:17pt;margin-top:22pt;border-bottom:1px solid ${b.secondary};padding-bottom:5pt}h3{font-size:13pt}p{white-space:pre-wrap;overflow-wrap:anywhere;orphans:3;widows:3}header{border-bottom:3px solid ${b.secondary};padding-bottom:12pt}header img{max-width:160px;max-height:65px}header .banner{max-width:100%;max-height:120px}table{border-collapse:collapse;width:100%;table-layout:fixed;margin:12pt 0}th,td{border-bottom:1px solid #ced9d5;text-align:left;vertical-align:top;padding:7pt;overflow-wrap:anywhere}th{background:${b.primary};color:white}thead{display:table-header-group}tr{break-inside:avoid}.photo{break-inside:avoid;margin:12pt 0}.photo img{max-width:100%;max-height:240pt;object-fit:contain}.caption,footer,.status{font-size:9pt;color:#52645d}footer{display:none}.label{letter-spacing:1.5px;color:${b.secondary};font-size:9pt;font-weight:bold}
 </style></head><body><header>${img(b.headerImage, "banner")}${img(b.logo)}<strong>${e(b.companyName)}</strong><div>${e(b.contact)}${b.abn ? " · ABN " + e(b.abn) : ""}</div></header><p class="label">FIELD INSPECTION / REPORT</p><h1>${e(r.title)}</h1><h3>${e(r.site || "Site not provided")}</h3><p class="status">${r.synthetic ? "SYNTHETIC EXAMPLE · " : ""}${r.issued ? "INSPECTOR REVIEWED" : "DRAFT · REVIEW REQUIRED"} · Revision ${r.revision}</p>
 <table>${[
   ["Client", r.client],
   ["Site / address", r.site],
   ["Inspection date", r.date],
   ["Prepared / reviewed by", r.inspector],
   ["Report reference", r.reference],
 ]
   .map(
     ([k, v]) => `<tr><td>${e(k!)}</td><td>${e(v || "Not provided")}</td></tr>`,
   )
   .join("")}</table>
 <h2>01 Executive summary</h2>${p(r.summary)}<h2>02 Scope and limitations</h2>${p(r.scope)}${p(r.limitations)}
 <h2>03 Findings overview</h2><p>${r.findings.length} inspector-approved findings. ${r.pending} pending and ${r.rejected} rejected observations excluded.</p><table><thead><tr><th>Ref.</th><th>Area / asset</th><th>Verified finding</th><th>Reviewed action</th></tr></thead><tbody>${r.findings.map((f) => `<tr><td>${e(f.reference)}</td><td>${e([f.location, f.asset].filter(Boolean).join(" / "))}</td><td>${e(f.description.length > 180 ? f.description.slice(0, 180) + "…" : f.description)}</td><td>${e(f.actions.length > 120 ? f.actions.slice(0, 120) + "…" : f.actions)}</td></tr>`).join("")}</tbody></table>
 ${[...new Set(r.findings.map((f) => f.group))]
   .map(
     (group) =>
       `<h2>${e(group)}</h2>${r.findings
         .filter((f) => f.group === group)
         .map(
           (f) =>
             `<section><h3>${e(f.reference)} | ${e(f.location || f.asset || "Finding")}</h3><p class="status">VERIFIED BY INSPECTOR${f.category ? " · " + e(f.category) : ""}${f.asset ? " · " + e(f.asset) : ""}</p>${p(f.description)}${f.actions ? "<h3>Recommended action · reviewed</h3>" + p(f.actions) : ""}${f.limitations ? "<h3>Finding-specific limitations</h3>" + p(f.limitations) : ""}${f.photos.map((ph) => `<figure class="photo">${images[ph.id] ? img(images[ph.id]!) : "<p>Photograph unavailable in this export.</p>"}<figcaption class="caption">${e(f.reference + " · " + ph.caption)}</figcaption></figure>`).join("")}</section>`,
         )
         .join("")}`,
   )
   .join("")}
 <h2>04 Review and issue</h2>${p(r.inspector)}${p(r.reviewedAt ? "Reviewed " + r.reviewedAt : "Report-level review pending. Unverified AI suggestions are excluded.")}${p(b.disclaimers)}<footer>${e(b.companyName)} | ${e(r.reference)} · Revision ${r.revision}<p>${e(b.footer)}</p></footer></body></html>`;
}
export function reportHtml(
  i: Inspection,
  images: Record<string, string> = {},
  brand?: string,
) {
  const r = buildReport(i);
  if (brand) r.branding = { ...r.branding, companyName: brand };
  return clientReportHtml(r, images);
}
