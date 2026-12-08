import React, { useEffect, useState } from "react";
import { View, Text, Image } from "react-native";
import { Button, Field, styles } from "./components";
import {
  brandingSchema,
  defaultBranding,
  type Branding,
} from "./reportSettings";
import { loadBranding, hydrateBranding, uploadBranding } from "./branding";
import { supabase } from "./supabase";
export default function ReportBranding({
  organisationId,
  onError,
}: {
  organisationId: string;
  onError: (v: string) => void;
}) {
  const [value, setValue] = useState<Branding>(defaultBranding),
    [preview, setPreview] = useState<Branding>(defaultBranding),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setValue(defaultBranding);
    loadBranding(organisationId)
      .then((b) => {
        if (active) setValue(b);
      })
      .catch((e) => onError(String(e)));
    return () => {
      active = false;
    };
  }, [organisationId]);
  useEffect(() => {
    let active = true;
    hydrateBranding(value)
      .then((b) => {
        if (active) setPreview(b);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value]);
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
  return (
    <View style={styles.card}>
      <Text style={styles.h2}>
        Organisation report branding · administrator
      </Text>
      {(
        [
          "companyName",
          "reportTitle",
          "primary",
          "secondary",
          "headingFont",
          "bodyFont",
          "abn",
          "contact",
          "footer",
          "disclaimers",
        ] as const
      ).map((key) => (
        <Field
          key={key}
          label={
            key +
            (["headingFont", "bodyFont"].includes(key)
              ? " · Arial, Calibri or Times New Roman"
              : "")
          }
          value={value[key]}
          editable={!busy}
          multiline={["contact", "footer", "disclaimers"].includes(key)}
          onChangeText={(text) => setValue({ ...value, [key]: text })}
        />
      ))}
      {(["logo", "headerImage"] as const).map((key) => (
        <Button
          key={key}
          title={"Upload " + key}
          disabled={busy || !supabase}
          onPress={() =>
            void run(async () => {
              const path = await uploadBranding(organisationId);
              if (path) setValue({ ...value, [key]: path });
            })
          }
        />
      ))}
      <Button
        title="Save organisation branding"
        disabled={busy || !supabase}
        onPress={() =>
          void run(async () => {
            const configuration = brandingSchema.parse(value);
            const { error } = await supabase!
              .from("report_branding")
              .upsert(
                { organisation_id: organisationId, configuration },
                { onConflict: "organisation_id" },
              );
            if (error) throw error;
            setValue(await loadBranding(organisationId));
            onError(
              "Branding saved. Issued reports retain their original version.",
            );
          })
        }
      />
      <Text style={styles.label}>Live preview</Text>
      <View
        style={{
          borderTopWidth: 4,
          borderColor: /^#[0-9a-f]{6}$/i.test(value.secondary)
            ? value.secondary
            : defaultBranding.secondary,
          padding: 16,
        }}
      >
        {!!preview.headerImage && (
          <Image
            source={{ uri: preview.headerImage }}
            style={{ height: 80, width: "100%" }}
            resizeMode="contain"
          />
        )}
        {!!preview.logo && (
          <Image
            source={{ uri: preview.logo }}
            style={{ height: 50, width: 120 }}
            resizeMode="contain"
          />
        )}
        <Text
          style={{
            fontFamily: preview.headingFont,
            color: preview.primary,
            fontSize: 24,
          }}
        >
          {value.companyName}
        </Text>
        <Text style={{ fontFamily: preview.headingFont, fontSize: 20 }}>
          {value.reportTitle}
        </Text>
        <Text>
          {value.contact} {value.abn}
        </Text>
        <Text style={{ fontFamily: preview.bodyFont }}>
          F001 · Inspector-approved finding
        </Text>
        <Text>{value.footer}</Text>
        <Text>{value.disclaimers}</Text>
      </View>
    </View>
  );
}
