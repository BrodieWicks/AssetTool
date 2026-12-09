import { imageKeys, imageOptions, ink, type ImageKey } from "./reportLayout";
import { cropBranding } from "./brandingCrop";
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
    hydrateBranding(value, organisationId)
      .then((b) => {
        if (active) setPreview(b);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, organisationId]);
  const [crops, setCrops] = useState<
    Partial<
      Record<ImageKey, Record<"left" | "top" | "right" | "bottom", string>>
    >
  >({});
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
  const previewImage = (key: ImageKey) => {
    const uri = preview[key];
    if (!uri) return null;
    const options = imageOptions(preview, key);
    return (
      <Image
        key={key}
        accessibilityLabel={key + " in report preview"}
        source={{ uri }}
        resizeMode="contain"
        style={{
          width: Math.min(options.width, 300),
          height: options.height,
          alignSelf:
            options.alignment === "center"
              ? "center"
              : options.alignment === "right"
                ? "flex-end"
                : "flex-start",
        }}
      />
    );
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
      {imageKeys.map((key) => {
        const opt = imageOptions(value, key);
        const crop = crops[key] || {
          left: "0",
          top: "0",
          right: "0",
          bottom: "0",
        };
        const options = (patch: Partial<typeof opt>) =>
          setValue({
            ...value,
            imageSettings: {
              ...value.imageSettings,
              logo: imageOptions(value, "logo"),
              headerImage: imageOptions(value, "headerImage"),
              footerImage: imageOptions(value, "footerImage"),
              [key]: { ...opt, ...patch },
            },
          });
        return (
          <View key={key} style={styles.card}>
            <Text style={styles.h2}>
              {key === "logo"
                ? "Company logo"
                : key === "headerImage"
                  ? "Custom header image"
                  : "Custom footer image"}
            </Text>
            {!!preview[key] && (
              <Image
                source={{ uri: preview[key] }}
                resizeMode="contain"
                style={{
                  height: opt.height,
                  width: Math.min(opt.width, 300),
                  alignSelf:
                    opt.alignment === "center"
                      ? "center"
                      : opt.alignment === "right"
                        ? "flex-end"
                        : "flex-start",
                }}
              />
            )}
            <Button
              title={"Upload / replace " + key}
              disabled={busy || !supabase}
              onPress={() =>
                void run(async () => {
                  const path = await uploadBranding(organisationId);
                  if (path)
                    setValue({
                      ...value,
                      [key]: path,
                      imageSettings: {
                        logo: imageOptions(value, "logo"),
                        headerImage: imageOptions(value, "headerImage"),
                        footerImage: imageOptions(value, "footerImage"),
                        ...value.imageSettings,
                        [key]: { ...opt, original: path },
                      },
                    });
                })
              }
            />
            <Button
              title={"Remove " + key}
              disabled={busy || !value[key]}
              secondary
              onPress={() => setValue({ ...value, [key]: "" })}
            />
            <View style={styles.row}>
              {(["left", "center", "right"] as const).map((alignment) => (
                <Button
                  key={alignment}
                  title={
                    alignment + (opt.alignment === alignment ? " selected" : "")
                  }
                  secondary
                  disabled={busy}
                  onPress={() => options({ alignment })}
                />
              ))}
            </View>
            <Field
              label={key + " maximum width (40–640 px)"}
              keyboardType="numeric"
              value={String(opt.width)}
              onChangeText={(v) => {
                const width = Number(v);
                if (Number.isFinite(width)) options({ width });
              }}
            />
            <Field
              label={key + " maximum height (20–120 px)"}
              keyboardType="numeric"
              value={String(opt.height)}
              onChangeText={(v) => {
                const height = Number(v);
                if (Number.isFinite(height)) options({ height });
              }}
            />
            <Text>Aspect ratio preserved. The image fits within this box.</Text>
            <Button
              title={opt.repeat ? "Repeats on every page" : "First page only"}
              secondary
              onPress={() => options({ repeat: !opt.repeat })}
            />
            <Text>
              Branding crop · percent removed from each edge. Original upload is
              retained privately.
            </Text>
            {(["left", "top", "right", "bottom"] as const).map((edge) => (
              <Field
                key={edge}
                label={key + " crop " + edge + " %"}
                keyboardType="numeric"
                value={crop[edge]}
                onChangeText={(v) =>
                  setCrops({ ...crops, [key]: { ...crop, [edge]: v } })
                }
              />
            ))}
            <Button
              title={"Apply crop to " + key}
              disabled={busy || !value[key] || !supabase}
              onPress={() =>
                void run(async () => {
                  const original = opt.original || value[key]!;
                  const next = await cropBranding(organisationId, original, {
                    left: Number(crop.left),
                    top: Number(crop.top),
                    right: Number(crop.right),
                    bottom: Number(crop.bottom),
                  });
                  setValue({
                    ...value,
                    [key]: next,
                    imageSettings: {
                      logo: imageOptions(value, "logo"),
                      headerImage: imageOptions(value, "headerImage"),
                      footerImage: imageOptions(value, "footerImage"),
                      ...value.imageSettings,
                      [key]: { ...opt, original },
                    },
                  });
                })
              }
            />
            <Button
              title={"Restore original " + key}
              disabled={!opt.original || busy}
              secondary
              onPress={() => setValue({ ...value, [key]: opt.original })}
            />
          </View>
        );
      })}
      <Button
        title={"Photographs: " + (value.photoColumns || 2) + " per row"}
        secondary
        onPress={() =>
          setValue({ ...value, photoColumns: value.photoColumns === 1 ? 2 : 1 })
        }
      />
      {(["showCompanyDetails", "showFooterText", "pageNumbers"] as const).map(
        (key) => (
          <Button
            key={key}
            title={key + ": " + (value[key] === false ? "off" : "on")}
            secondary
            onPress={() => setValue({ ...value, [key]: value[key] === false })}
          />
        ),
      )}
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
        {imageKeys
          .filter((key) => key !== "footerImage")
          .map((key) => previewImage(key))}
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
        {value.showCompanyDetails !== false && (
          <Text>{[value.contact, value.abn].filter(Boolean).join(" / ")}</Text>
        )}
        <View style={{ flexDirection: "row", marginVertical: 12 }}>
          <Text
            style={{
              padding: 10,
              backgroundColor: preview.secondary,
              color: ink(preview.secondary),
              fontWeight: "bold",
            }}
          >
            F001
          </Text>
          <Text
            style={{
              flex: 1,
              padding: 10,
              backgroundColor: preview.primary,
              color: ink(preview.primary),
              fontFamily: preview.headingFont,
              fontWeight: "bold",
            }}
          >
            Sample asset
          </Text>
        </View>
        <Text style={{ fontFamily: preview.bodyFont }}>
          Example verified finding
        </Text>
        {previewImage("footerImage")}
        {value.showFooterText !== false && <Text>{value.footer}</Text>}
        {value.pageNumbers !== false && (
          <Text style={{ textAlign: "right" }}>Page 1</Text>
        )}
        <Text>{value.disclaimers}</Text>
      </View>
    </View>
  );
}
