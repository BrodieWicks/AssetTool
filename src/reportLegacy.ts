export const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
import type { ReportDocument } from "./reportModel";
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
