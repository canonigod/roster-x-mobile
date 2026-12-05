import React from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
export const colors = {
  canvas: "#101112",
  surface: "#1b1c1f",
  raised: "#24262b",
  ink: "#f6f7f9",
  muted: "#b9bec9",
  line: "#484c55",
  accent: "#d63915",
  accentInk: "#ff9473",
  purple: "#554099",
  danger: "#ffb2ad",
};
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 20, gap: 20, paddingBottom: 40 },
  card: {
    padding: 20,
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  h1: { color: colors.ink, fontWeight: "800", fontSize: 32, letterSpacing: -1 },
  h2: { color: colors.ink, fontWeight: "700", fontSize: 22 },
  body: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  eyebrow: {
    color: colors.accentInk,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  between: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.canvas,
    color: colors.ink,
    borderRadius: 10,
    padding: 14,
    minHeight: 50,
    fontSize: 16,
  },
  label: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  button: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 13,
    backgroundColor: colors.accent,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  secondary: {
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
  },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.raised,
  },
  error: {
    color: colors.danger,
    backgroundColor: "#3e2226",
    padding: 14,
    borderRadius: 8,
    lineHeight: 22,
  },
});
export function Page({
  children,
  standalone = false,
}: React.PropsWithChildren<{ standalone?: boolean }>) {
  return (
    <SafeAreaView
      style={s.screen}
      edges={
        standalone ? ["top", "left", "right", "bottom"] : ["left", "right"]
      }
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={100}
      >
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  busy = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  busy?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        secondary && s.secondary,
        { opacity: disabled || busy ? 0.45 : pressed ? 0.75 : 1 },
      ]}
    >
      {busy && <ActivityIndicator color="#fff" />}
      <Text style={s.buttonText}>{title}</Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#858c99"
        style={s.input}
        {...props}
      />
    </View>
  );
}
export function Choices({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { label: string; value: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.row}>
        {options.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={`${label}: ${option.label}`}
            accessibilityState={{ selected: value === option.value }}
            onPress={() => onChange(option.value)}
            style={[
              s.button,
              s.secondary,
              value === option.value && {
                borderColor: colors.accentInk,
                backgroundColor: "#35231f",
              },
            ]}
          >
            <Text style={s.buttonText}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export function ErrorMessage({ error }: { error: string }) {
  return error ? (
    <Text accessibilityRole="alert" style={s.error}>
      {error}
    </Text>
  ) : null;
}
export function Brand() {
  return (
    <View style={s.row}>
      <Image
        source={require("../../assets/logo.png")}
        style={{ width: 40, height: 40 }}
      />
      <Text style={[s.h2, { letterSpacing: 1 }]}>
        ROSTER <Text style={{ color: colors.accentInk }}>X</Text>
      </Text>
    </View>
  );
}
export function Busy() {
  return (
    <View
      style={[s.screen, { alignItems: "center", justifyContent: "center" }]}
    >
      <ActivityIndicator size="large" color={colors.accentInk} />
    </View>
  );
}
export const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
