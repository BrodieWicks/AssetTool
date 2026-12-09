import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Field, colors, styles } from "./components";
import { recoveryLinkError, supabase } from "./supabase";

export default function PasswordRecovery({ onDone }: { onDone: () => void }) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("Checking your recovery link…");
  useEffect(() => {
    let active = true;
    // URL fragments never go to the server. Remove them from browser history,
    // including error fragments; the SDK has already captured the recovery URL.
    void (async () => {
      if (!supabase || recoveryLinkError) {
        if (active)
          setMessage(
            "This recovery link is invalid or expired. Request a new email and open its link once.",
          );
      } else {
        const { data, error } = await supabase.auth.getUser();
        if (active) {
          setReady(!error && !!data.user);
          setMessage(
            error || !data.user
              ? "This recovery link is invalid or expired. Request a new email."
              : "Choose a new password for your existing account. Your organisation and permissions stay unchanged.",
          );
        }
      }
      if (Platform.OS === "web")
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
    })();
    return () => {
      active = false;
    };
  }, []);
  async function savePassword() {
    if (!ready || busy || !supabase) return;
    if (password.length < 12) {
      setMessage("Use at least 12 characters.");
      return;
    }
    if (password !== confirmation) {
      setMessage("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      // Only the authenticated user's password is updated. No admin API,
      // account recreation, database membership writes or application API calls.
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setMessage(
          "Password could not be updated. Check the password requirements or request a fresh recovery email.",
        );
        return;
      }
      setPassword("");
      setConfirmation("");
      setReady(false);
      setDone(true);
      await supabase.auth.signOut({ scope: "local" });
      setMessage("Password updated. Sign in with your new password.");
    } catch {
      setMessage(
        "Connection failed. Try again or request a fresh recovery email.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 24,
          }}
        >
          <View style={[styles.card, { width: "100%", maxWidth: 460 }]}>
            <Text style={styles.h1}>Reset your password</Text>
            <Text accessibilityRole="alert" style={styles.body}>
              {message}
            </Text>
            {ready && (
              <>
                <Field
                  label="New password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoComplete="new-password"
                  autoCapitalize="none"
                  editable={!busy}
                />
                <Field
                  label="Confirm new password"
                  value={confirmation}
                  onChangeText={setConfirmation}
                  secureTextEntry
                  autoComplete="new-password"
                  autoCapitalize="none"
                  editable={!busy}
                />
                <Button
                  title={busy ? "Updating password…" : "Update password"}
                  disabled={busy}
                  onPress={() => void savePassword()}
                />
              </>
            )}
            <Button
              title={
                done ? "Return to sign in" : "Cancel and return to sign in"
              }
              secondary
              disabled={busy}
              onPress={() => {
                void supabase?.auth.signOut({ scope: "local" }).then(onDone);
              }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
