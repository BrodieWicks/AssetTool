import React, { useEffect, useState, useRef } from "react";
import { View, Text } from "react-native";
import type { Inspection } from "./domain";
import { Button, Field, styles } from "./components";
import { blankDetails, defaultBranding } from "./reportSettings";
import { loadBranding, hydrateBranding } from "./branding";
import { supabase } from "./supabase";
import {
  readBytes,
  writeBytes,
  sha256,
  exportReport,
  exportWord,
  exportAudit,
} from "./files";
type Issued = {
  id: string;
  revision: number;
  source: Inspection;
  branding: unknown;
  template_version: string;
  issued_at: string;
};
export default function ReportControls({
  inspection,
  editable,
  onChange,
  onError,
  beforeExport,
}: {
  inspection: Inspection;
  editable: boolean;
  onChange: (patch: Partial<Inspection>) => void;
  onError: (s: string) => void;
  beforeExport: () => Promise<void>;
}) {
  const d = inspection.reportDetails || blankDetails;
  const [busy, setBusy] = useState(false),
    [history, setHistory] = useState<Issued[]>([]);
  const activeInspection = useRef(inspection.id);
  activeInspection.current = inspection.id;
  const refresh = async () => {
    const requestedId = inspection.id;
    if (!supabase) return;
    const { data, error } = await supabase
      .from("issued_reports")
      .select("id,revision,source,branding,issued_at,template_version")
      .eq("inspection_id", inspection.id)
      .order("revision", { ascending: false });
    if (error) throw error;
    if (activeInspection.current === requestedId) setHistory(data || []);
  };
  useEffect(() => {
    setHistory([]);
    void refresh().catch((e) => onError(String(e)));
  }, [inspection.id]);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      onError(String(e));
    } finally {
      setBusy(false);
    }
  };
  const patch = (key: string, value: string) =>
    onChange({
      reportDetails: { ...d, [key]: value, reviewedAt: null },
      status: "review",
    });
  return (
    <View style={styles.card}>
      <Text style={styles.h2}>Report content and issue</Text>
      {(
        [
          "reference",
          "inspector",
          "inspectionDate",
          "scope",
          "limitations",
        ] as const
      ).map((key) => (
        <Field
          key={key}
          label={"Report " + key}
          value={d[key]}
          multiline={["scope", "limitations"].includes(key)}
          editable={editable && !busy}
          onChangeText={(v) => patch(key, v)}
        />
      ))}
      <Text>Group approved findings by</Text>
      <View style={styles.row}>
        {(["location", "asset", "category"] as const).map((groupBy) => (
          <Button
            key={groupBy}
            title={groupBy + (d.groupBy === groupBy ? " ✓" : "")}
            secondary
            disabled={!editable || busy}
            onPress={() =>
              onChange({
                reportDetails: { ...d, groupBy, reviewedAt: null },
                status: "review",
              })
            }
          />
        ))}
      </View>
      <Button
        title="Load current organisation branding for this draft"
        disabled={!editable || busy}
        onPress={() =>
          void run(async () => {
            const branding = await loadBranding(inspection.organisationId);
            await hydrateBranding(branding, inspection.organisationId);
            onChange({
              reportDetails: { ...d, branding, reviewedAt: null },
              status: "review",
            });
          })
        }
      />
      <Text>
        Report-level approval confirms the summary, scope, limitations and
        inspector details. Finding approval also confirms its edited asset,
        category, actions, limitations and captions. Missing values remain
        unspecified.
      </Text>
      <Button
        title="Approve report summary and scope"
        disabled={
          !editable ||
          busy ||
          !d.inspector.trim() ||
          !d.reference.trim() ||
          inspection.observations.some((o) => o.review === "pending")
        }
        onPress={() =>
          onChange({
            reportDetails: {
              ...d,
              branding: d.branding || {
                ...defaultBranding,
                companyName: inspection.templateConfiguration.brand,
                reportTitle: inspection.templateConfiguration.reportTitle,
              },
              reviewedAt: new Date().toISOString(),
            },
            status: "approved",
          })
        }
      />
      <Button
        title="Export editable Word"
        disabled={busy}
        onPress={() =>
          void run(async () => {
            await beforeExport();
            await exportWord(inspection);
          })
        }
      />
      <Button
        title="Export detailed evidence audit (JSON)"
        disabled={busy}
        onPress={() =>
          void run(async () => {
            await beforeExport();
            await exportAudit(inspection);
          })
        }
      />
      <Button
        title="Issue immutable report revision"
        disabled={
          !editable ||
          busy ||
          !supabase ||
          !d.reviewedAt ||
          inspection.status !== "approved"
        }
        onPress={() =>
          void run(async () => {
            await beforeExport();
            const { data: row, error: e } = await supabase!
              .from("inspections")
              .select("revision,document")
              .eq("id", inspection.id)
              .single();
            if (e) throw e;
            if (row.document.updatedAt !== inspection.updatedAt)
              throw new Error("Synchronise this inspection before issuing.");
            const { error } = await supabase!.rpc("issue_report", {
              p_inspection: inspection.id,
              p_revision: row.revision,
            });
            if (error) throw error;
            await refresh();
            onError("Immutable report revision issued.");
          })
        }
      />
      {history.map((item) => (
        <View key={item.id}>
          <Text>
            Issued revision {item.revision} · {item.issued_at}
          </Text>
          {(["PDF", "Word"] as const).map((format) => (
            <Button
              key={format}
              title={"Export revision " + item.revision + " " + format}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  const branding = await hydrateBranding(
                    item.branding,
                    inspection.organisationId,
                  );
                  const source: Inspection = structuredClone({
                    ...item.source,
                    reportDetails: {
                      ...(item.source.reportDetails || blankDetails),
                      branding,
                      revision: item.revision,
                      renderVersion:
                        item.template_version === "impulse-master/1"
                          ? "1"
                          : "2",
                    },
                  });
                  for (const ev of source.observations.flatMap(
                    (o) => o.evidence,
                  )) {
                    if (ev.kind !== "photo") continue;
                    const local = inspection.observations
                      .flatMap((o) => o.evidence)
                      .find((e) => e.id === ev.id && e.sha256 === ev.sha256);
                    if (local?.originalUri) {
                      ev.originalUri = local.originalUri;
                      ev.aiUri = local.aiUri;
                      continue;
                    }
                    if (
                      !ev.originalPath?.startsWith(
                        `${source.organisationId}/${source.id}/${ev.id}/`,
                      )
                    )
                      throw new Error("Invalid historical evidence path.");
                    const { data, error } = await supabase!.storage
                      .from("inspection-evidence")
                      .download(ev.originalPath);
                    if (error) throw error;
                    const bytes = new Uint8Array(await data.arrayBuffer());
                    if ((await sha256(bytes)) !== ev.sha256)
                      throw new Error("Historical evidence checksum mismatch.");
                    ev.originalUri = await writeBytes(
                      bytes,
                      ev.id + "-report",
                      "jpg",
                    );
                    ev.aiUri = null;
                  }
                  if (format === "PDF") await exportReport(source);
                  else await exportWord(source);
                })
              }
            />
          ))}
        </View>
      ))}
    </View>
  );
}
