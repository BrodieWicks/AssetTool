import type { Inspection } from "./domain";
import {
  defaultBranding,
  blankDetails,
  blankFinding,
  templateVersion,
  type Branding,
} from "./reportSettings";
export type ReportPhoto = {
  id: string;
  caption: string;
  large?: boolean;
  width: number;
  height: number;
};
export type ReportFinding = {
  reference: string;
  group: string;
  location: string;
  asset: string;
  category: string;
  description: string;
  actions: string;
  limitations: string;
  photos: ReportPhoto[];
};
export type ReportDocument = {
  templateVersion: string;
  branding: Branding;
  reference: string;
  revision: number;
  title: string;
  client: string;
  site: string;
  date: string;
  inspector: string;
  summary: string;
  scope: string;
  limitations: string;
  reviewedAt: string | null;
  issued: boolean;
  synthetic: boolean;
  pending: number;
  rejected: number;
  findings: ReportFinding[];
};
export function buildReport(i: Inspection): ReportDocument {
  const d = i.reportDetails || blankDetails;
  const b = d.branding || {
    ...defaultBranding,
    companyName: i.templateConfiguration.brand,
    reportTitle: i.templateConfiguration.reportTitle,
  };
  const reviewed =
    !!d.reviewedAt &&
    i.status === "approved" &&
    !i.observations.some((o) => o.review === "pending");
  return {
    templateVersion:
      d.renderVersion === "1" ? "impulse-master/1" : templateVersion,
    branding: b,
    reference: d.reference,
    revision: d.revision,
    title: b.reportTitle,
    client: i.customer,
    site: i.site,
    date: d.inspectionDate,
    inspector: d.inspector,
    summary: reviewed ? i.reportSummary : "",
    scope: reviewed ? d.scope : "",
    limitations: reviewed ? d.limitations : "",
    reviewedAt: reviewed ? d.reviewedAt : null,
    issued: reviewed,
    synthetic: i.synthetic,
    pending: i.observations.filter((o) => o.review === "pending").length,
    rejected: i.observations.filter((o) => o.review === "rejected").length,
    findings: i.observations
      .filter((o) => o.review === "approved" && o.verifiedText.trim())
      .map((o, n) => {
        const c = o.reportContent || blankFinding;
        const location = [o.area, o.room].filter(Boolean).join(" / ");
        return {
          reference: `F${String(n + 1).padStart(3, "0")}`,
          location,
          asset: c.asset,
          category: c.category,
          group:
            (d.groupBy === "asset"
              ? c.asset
              : d.groupBy === "category"
                ? c.category
                : location) || "Other findings",
          description: o.verifiedText,
          actions: c.actions,
          limitations: c.limitations,
          photos: o.evidence
            .filter((e) => e.kind === "photo")
            .map((e, k) => ({
              id: e.id,
              caption: c.captions[e.id] || `Photograph ${k + 1}`,
              width: e.width,
              height: e.height,
              large: c.largePhotos?.includes(e.id),
            })),
        };
      }),
  };
}
