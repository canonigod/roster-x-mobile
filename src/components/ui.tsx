import { useI18n } from "../lib/i18n";
import React, { useContext, useState } from "react";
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
  useWindowDimensions,
} from "react-native";
import { HeaderHeightContext } from "@react-navigation/elements";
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
  content: {
    padding: 20,
    gap: 20,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
  },
  card: {
    borderRadius: 20,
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
    flexWrap: "wrap",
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
    borderRadius: 12,
    padding: 14,
    minHeight: 50,
    fontSize: 16,
  },
  label: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  button: {
    maxWidth: "100%",
    flexShrink: 1,
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 13,
    backgroundColor: colors.accent,
    borderRadius: 12,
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
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "700", flexShrink: 1, textAlign: "center" },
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
    borderRadius: 12,
    lineHeight: 22,
  },
});
export function Page({
  children,
  standalone = false,
  scrollRef,
}: React.PropsWithChildren<{ standalone?: boolean; scrollRef?: React.Ref<React.ElementRef<typeof ScrollView>> }>) {
  const { width } = useWindowDimensions();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  return (
    <SafeAreaView
      style={s.screen}
      edges={
        standalone ? ["top", "left", "right", "bottom"] : ["left", "right", "bottom"]
      }
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={headerHeight}
      >
        <ScrollView
          ref={scrollRef}
          testID="page-scroll"
          contentContainerStyle={[
            s.content,
            { paddingHorizontal: width < 380 ? 12 : 20 },
            standalone && { maxWidth: 640 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
// Measure available content, including space reserved by safe areas and navigation rails.
export function AdaptiveGrid({ children }: React.PropsWithChildren) {
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const columns = width >= 660 * Math.max(1, fontScale) ? 2 : 1;
  return (
    <View
      testID="adaptive-grid"
      style={[s.row, { alignItems: "stretch", gap: 20 }]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {React.Children.toArray(children).map((child) => (
        <View
          key={React.isValidElement(child) ? child.key : undefined}
          testID="adaptive-grid-item"
          style={{ width: columns === 1 ? "100%" : (width - 20) / 2, minWidth: 0 }}
        >
          {child}
        </View>
      ))}
    </View>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  compact = false,
  accessibilityLabel,
  google = false,
  busy = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
  google?: boolean;
  busy?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        secondary && s.secondary,
        compact && { minHeight: 44, paddingHorizontal: 10, paddingVertical: 6 },
        google && { backgroundColor: "#fff", borderWidth: 1, borderColor: "#dadce0" },
        { opacity: disabled || busy ? 0.45 : pressed ? 0.75 : 1 },
      ]}
    >
      {busy ? <ActivityIndicator color={google ? "#1f1f1f" : "#fff"} /> : google && (
        <Image source={require("../../assets/google.png")} accessible={false}
          testID="google-sign-in-icon" style={{ width: 20, height: 20 }} resizeMode="contain" />
      )}
      <Text style={[s.buttonText, compact && { fontSize: 13 }, google && { color: "#1f1f1f" }]}>{title}</Text>
    </Pressable>
  );
}
export function Field({ label, inputRef, onFieldLayout, ...props }: TextInputProps & { label: string; onFieldLayout?: React.ComponentProps<typeof View>["onLayout"]; inputRef?: React.Ref<React.ElementRef<typeof TextInput>> }) {
  return (
    <View style={{ gap: 8 }} onLayout={onFieldLayout}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        ref={inputRef}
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
  const { t: tr } = useI18n();
  return error ? (
    <Text accessibilityRole="alert" style={s.error}>
      {tr(error)}
    </Text>
  ) : null;
}
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <View style={s.row}>
      <Image
        source={require("../../assets/logo.png")}
        style={{ width: compact ? 28 : 40, height: compact ? 28 : 40 }}
      />
      <Text style={[compact ? s.label : s.h2, { letterSpacing: 1 }]}>ROSTER<Text style={{ color: colors.accentInk }}>zX</Text>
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
