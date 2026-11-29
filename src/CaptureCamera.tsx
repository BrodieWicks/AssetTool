import React, { useRef, useState } from "react";
import { Modal, Text, View, Image } from "react-native";
import { randomUUID } from "expo-crypto";
import { CameraView, useCameraPermissions } from "expo-camera";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, styles } from "./components";
export default function CaptureCamera({
  onCapture,
  onClose,
}: {
  onCapture: (
    photo: { uri: string; width: number; height: number },
    timestamp: string,
    captureId: string,
  ) => Promise<void>;
  onClose: () => void;
}) {
  const camera = useRef<CameraView>(null);
  const [permission, request] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const pending = useRef<{
    photo: { uri: string; width: number; height: number };
    timestamp: string;
    id: string;
  } | null>(null);
  const [attached, setAttached] = useState(0);
  const [thumbnail, setThumbnail] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal
      animationType="slide"
      onRequestClose={() => {
        if (!lock.current) onClose();
      }}
    >
      <SafeAreaView
        style={{ flex: 1, backgroundColor: "#112D2A", padding: 18, gap: 12 }}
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
        <View style={styles.row}>
          {!!thumbnail && (
            <Image
              source={{ uri: thumbnail }}
              style={{ width: 48, height: 48 }}
              accessibilityLabel="Latest attached photograph"
            />
          )}
          <Text accessibilityLiveRegion="polite" style={{ color: "white" }}>
            {busy
              ? "Saving photo on this device…"
              : attached
                ? "Photo attached · " + attached + " in this session"
                : "Ready to capture"}
          </Text>
        </View>
        {!!error && (
          <Text accessibilityRole="alert" style={{ color: "#FFD3B0" }}>
            {error}
          </Text>
        )}
        <View style={styles.row}>
          <Button
            title={
              busy
                ? "Saving evidence…"
                : pending.current
                  ? "Retry photo attachment"
                  : "Take photograph"
            }
            disabled={busy || !permission?.granted}
            onPress={() => {
              void (async () => {
                if (lock.current) return;
                lock.current = true;
                setBusy(true);
                setError("");
                try {
                  if (!pending.current) {
                    const timestamp = new Date().toISOString();
                    const photo = await camera.current?.takePictureAsync({
                      quality: 1,
                      imageType: "jpg",
                    });
                    if (!photo)
                      throw new Error("Camera did not return an image.");
                    pending.current = { photo, timestamp, id: randomUUID() };
                  }
                  const { photo, timestamp, id } = pending.current;
                  await onCapture(photo, timestamp, id);
                  pending.current = null;
                  setAttached((n) => n + 1);
                  setThumbnail(photo.uri);
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Capture failed.");
                } finally {
                  lock.current = false;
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
      </SafeAreaView>
    </Modal>
  );
}
