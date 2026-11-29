import React, { useRef, useState } from "react";
import { Modal, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Button, styles } from "./components";
export default function CaptureCamera({
  onCapture,
  onClose,
}: {
  onCapture: (
    photo: { uri: string; width: number; height: number },
    timestamp: string,
  ) => Promise<void>;
  onClose: () => void;
}) {
  const camera = useRef<CameraView>(null);
  const [permission, request] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View
        style={{ flex: 1, backgroundColor: "#112D2A", padding: 22, gap: 18 }}
      >
        <Text style={[styles.h2, { color: "white", marginTop: 30 }]}>
          Capture original evidence
        </Text>
        {permission?.granted ? (
          <CameraView
            ref={camera}
            style={{ flex: 1, borderRadius: 16 }}
            facing="back"
          />
        ) : (
          <View style={{ flex: 1, justifyContent: "center" }}>
            <Text style={[styles.body, { color: "white" }]}>
              Allow camera access to photograph the observation.
            </Text>
            <Button title="Allow camera" onPress={() => void request()} />
          </View>
        )}
        {!!error && <Text style={{ color: "#FFD3B0" }}>{error}</Text>}
        <View style={styles.row}>
          <Button
            title={busy ? "Saving evidence…" : "Take photograph"}
            disabled={busy || !permission?.granted}
            onPress={() => {
              void (async () => {
                setBusy(true);
                try {
                  const timestamp = new Date().toISOString();
                  const photo = await camera.current?.takePictureAsync({
                    quality: 1,
                  });
                  if (!photo)
                    throw new Error("Camera did not return an image.");
                  await onCapture(photo, timestamp);
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Capture failed.");
                } finally {
                  setBusy(false);
                }
              })();
            }}
          />
          <Button
            title="Close camera"
            onPress={onClose}
            secondary
            disabled={busy}
          />
        </View>
      </View>
    </Modal>
  );
}
