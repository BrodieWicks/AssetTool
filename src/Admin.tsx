import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Badge, Button, Field, styles } from "./components";
import { apiRequest } from "./supabase";
import {
  defaultSettings,
  settingsSchema,
  type Settings,
} from "../server/config";
import type { Job } from "../server/store";
export default function Admin({
  organisationId,
  onError,
}: {
  organisationId: string;
  onError: (message: string) => void;
}) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paidEnabled, setPaidEnabled] = useState(false);
  const [firstTestApproved, setFirstTestApproved] = useState(false);
  async function refresh() {
    setBusy(true);
    try {
      const data = await apiRequest(
        `/admin/${organisationId}/usage`,
        organisationId,
      );
      setJobs(data.jobs);
      setSettings(data.settings);
      setPaidEnabled(data.policy?.paidProcessingEnabled === true);
      setFirstTestApproved(data.policy?.firstPaidTestApproved === true);
      setLoaded(true);
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : "Cannot load administration. Start the backend for mock administration.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, [organisationId]);
  async function save() {
    setBusy(true);
    try {
      await apiRequest(`/admin/${organisationId}/settings`, organisationId, {
        method: "PUT",
        body: JSON.stringify(settingsSchema.parse(settings)),
      });
      await refresh();
    } catch (error) {
      onError(
        error instanceof Error ? error.message : "Settings could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  const total = jobs.reduce((n, j) => n + j.usage.estimatedUsd, 0);
  const held = jobs
    .filter((j) => ["running", "uncertain"].includes(j.state))
    .reduce((n, j) => n + Math.max(j.reservedUsd, j.usage.estimatedUsd), 0);
  const inspectionIds = [...new Set(jobs.map((j) => j.inspectionId))];
  return (
    <View style={{ gap: 22 }}>
      <View style={styles.row}>
        <Text style={styles.h1}>Processing expenditure</Text>
        <Badge>ADMINISTRATOR</Badge>
      </View>
      <Text style={styles.body}>
        Organisation lifetime usage in USD. Token counts are provider-reported;
        audio duration is measured. Costs are estimates using configured prices,
        not provider invoices. Estimates use the configured price schedule; held
        reservations remain unavailable until reconciled.
      </Text>
      <View style={styles.row}>
        {[
          ["Estimated spend", `$${total.toFixed(4)}`],
          [
            "Advance upper estimates",
            `${jobs.reduce((n, j) => n + j.reservedUsd, 0).toFixed(4)}`,
          ],
          ["Held reservations", `$${held.toFixed(4)}`],
          ["Provider operations", String(jobs.length)],
        ].map(([label, value]) => (
          <View key={label} style={[styles.card, { flex: 1, minWidth: 170 }]}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.h1}>{value}</Text>
          </View>
        ))}
      </View>
      <Button
        title="Refresh usage"
        onPress={() => void refresh()}
        secondary
        disabled={busy}
      />
      {loaded && (
        <View style={styles.card}>
          <Text style={styles.h2}>Models & allowances</Text>
          <Badge amber={!paidEnabled || !firstTestApproved}>
            {paidEnabled
              ? firstTestApproved
                ? "PAID PROCESSING ENABLED · CONFIRM EACH REQUEST"
                : "LIVE CONFIGURED · FIRST TEST AWAITING APPROVAL"
              : "PAID PROCESSING LOCKED OFF ON BACKEND"}
          </Badge>
          {paidEnabled && !firstTestApproved && (
            <Text style={styles.body}>
              Live AI is configured. Paid dispatch is locked until the owner
              explicitly approves the first inspection test.
            </Text>
          )}
          <Text style={styles.body}>
            Changes apply to future requests. A new model creates a new cache
            entry. Set current prices before enabling OpenAI.
          </Text>
          <View style={styles.row}>
            {(["mock", "openai"] as const).map((p) => (
              <Button
                key={p}
                title={p === "mock" ? "Mock · $0" : "OpenAI"}
                secondary={settings.provider !== p}
                onPress={() => setSettings({ ...settings, provider: p })}
              />
            ))}
          </View>
          <Field
            label="Vision / structured output model"
            value={settings.model}
            onChangeText={(model) => setSettings({ ...settings, model })}
          />
          <Field
            label="Transcription model"
            value={settings.transcriptionModel}
            onChangeText={(transcriptionModel) =>
              setSettings({ ...settings, transcriptionModel })
            }
          />
          <Text style={styles.label}>
            Reasoning effort (model must support it)
          </Text>
          <View style={styles.row}>
            {([undefined, "none", "low", "medium", "high"] as const).map(
              (effort) => (
                <Button
                  key={effort || "default"}
                  title={effort || "Model default"}
                  secondary={settings.reasoningEffort !== effort}
                  onPress={() =>
                    setSettings({ ...settings, reasoningEffort: effort })
                  }
                />
              ),
            )}
          </View>
          {Object.entries({
            inputUsdPerMillion: "Input USD / million tokens",
            outputUsdPerMillion: "Output USD / million tokens",
            audioUsdPerMinute: "Audio USD / minute",
            organisationBudgetUsd: "Organisation lifetime spending limit (USD)",
            inspectionBudgetUsd: "Per-inspection spending limit (USD)",
            maxOperationsPerInspection:
              "Maximum provider operations / inspection",
            maxPhotosPerInspection: "Maximum photos / inspection",
            maxAudioSecondsPerInspection: "Maximum audio seconds / inspection",
            maxOutputTokens: "Maximum output tokens / operation",
          }).map(([key, label]) => (
            <Field
              key={key}
              label={label}
              keyboardType="decimal-pad"
              value={String(settings[key as keyof Settings])}
              onChangeText={(value) =>
                setSettings({
                  ...settings,
                  [key]: value === "" ? 0 : Number(value),
                })
              }
            />
          ))}
          <Button
            title="Save configuration"
            onPress={() => void save()}
            disabled={busy}
          />
        </View>
      )}
      <View style={styles.card}>
        <Text style={styles.h2}>Usage by inspection</Text>
        {!inspectionIds.length && (
          <Text style={styles.body}>
            No backend processing recorded. Offline mock processing has no API
            expenditure.
          </Text>
        )}
        {inspectionIds.map((id) => {
          const rows = jobs.filter((j) => j.inspectionId === id);
          return (
            <View key={id} style={{ gap: 7 }}>
              <Text selectable style={styles.label}>
                {id}
              </Text>
              <Text style={styles.body}>
                {rows.reduce((n, j) => n + j.usage.inputTokens, 0)} input tokens
                · {rows.reduce((n, j) => n + j.usage.outputTokens, 0)} output
                tokens ·{" "}
                {rows.reduce((n, j) => n + j.usage.audioSeconds, 0).toFixed(1)}{" "}
                audio seconds · $
                {rows.reduce((n, j) => n + j.usage.estimatedUsd, 0).toFixed(4)}{" "}
                estimated
                {rows.some((j) => j.usage.tokenReporting === "unavailable")
                  ? " · Provider did not report tokens for some audio jobs."
                  : ""}
              </Text>
              {rows
                .filter((j) => j.state === "uncertain" || j.state === "running")
                .map((j) => (
                  <Badge key={j.key} amber>
                    {j.state.toUpperCase()} · RECONCILIATION REQUIRED
                  </Badge>
                ))}
            </View>
          );
        })}
      </View>
    </View>
  );
}
