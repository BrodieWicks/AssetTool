import React from "react";
import { Text, View } from "react-native";
import { Button, colors, styles } from "./components";
export default function CaptureDock(p: {
  editing: boolean;
  count: number;
  status: string;
  feedback: string;
  recording: boolean;
  preparing: boolean;
  elapsed: number;
  disabled: boolean;
  onAdd: () => void;
  onPhoto: () => void;
  onVoice: () => void;
  onNext: () => void;
  onReturn: () => void;
  onFinish: () => void;
}) {
  return (
    <View
      testID="capture-dock"
      style={{
        backgroundColor: colors.white,
        borderTopWidth: 1,
        borderColor: colors.line,
        padding: 12,
        gap: 8,
      }}
    >
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.body, { fontSize: 12 }]}
      >
        {p.count} observations · {p.status}
      </Text>
      {!!p.feedback && (
        <Text accessibilityLiveRegion="polite" style={styles.label}>
          {p.feedback}
        </Text>
      )}
      {p.editing ? (
        <>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button
                large
                title="◎ Take photograph"
                disabled={p.disabled || p.recording}
                onPress={p.onPhoto}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                large
                title={
                  p.preparing
                    ? "Preparing microphone…"
                    : p.recording
                      ? "■ Stop recording · " +
                        Math.floor(p.elapsed / 1000) +
                        "s"
                      : "♫ Record voice note"
                }
                disabled={p.disabled || p.preparing}
                onPress={p.onVoice}
              />
            </View>
          </View>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button
                title="Save & Next Observation"
                secondary
                disabled={p.disabled || p.recording}
                onPress={p.onNext}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Save & Return"
                secondary
                disabled={p.disabled || p.recording}
                onPress={p.onReturn}
              />
            </View>
          </View>
        </>
      ) : (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Button
              title="＋ Add observation"
              disabled={p.disabled}
              onPress={p.onAdd}
            />
          </View>
          <Button
            title="Finish inspection"
            secondary
            disabled={p.disabled || !p.count}
            onPress={p.onFinish}
          />
        </View>
      )}
    </View>
  );
}
