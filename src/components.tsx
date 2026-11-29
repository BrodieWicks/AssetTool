import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
export const colors = {
  ink: "#173E3B",
  muted: "#627873",
  green: "#17675A",
  pale: "#E8F1EA",
  cream: "#F6F7F2",
  line: "#DCE5DC",
  orange: "#D46B3D",
  white: "#FFFFFF",
};
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  large = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  large?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        { minHeight: large ? 60 : 48 },
        secondary && styles.secondary,
        { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[styles.buttonText, secondary && { color: colors.ink }]}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#7B8B82"
        {...props}
        style={[
          styles.input,
          props.multiline && { minHeight: 92, textAlignVertical: "top" },
          props.style,
        ]}
      />
    </View>
  );
}
export function Badge({
  children,
  amber = false,
}: {
  children: React.ReactNode;
  amber?: boolean;
}) {
  return (
    <View style={[styles.badge, amber && { backgroundColor: "#FFF0DF" }]}>
      <Text style={[styles.badgeText, amber && { color: "#854222" }]}>
        {children}
      </Text>
    </View>
  );
}
export const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },
  card: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    padding: 22,
    gap: 14,
  },
  h1: { color: colors.ink, fontSize: 32, fontWeight: "700", letterSpacing: -1 },
  h2: { color: colors.ink, fontSize: 21, fontWeight: "700" },
  body: { fontSize: 15, color: colors.muted, lineHeight: 23 },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  field: { gap: 8, flexGrow: 1, minWidth: 180 },
  input: {
    color: colors.ink,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    backgroundColor: "#FCFDF9",
  },
  button: {
    backgroundColor: colors.green,
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 14, fontWeight: "600", color: colors.white },
  secondary: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: colors.pale,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  badgeText: {
    color: colors.green,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
});
