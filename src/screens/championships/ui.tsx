import { useI18n } from "../../lib/i18n";
import React, { useContext } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import type { TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { HeaderHeightContext } from "@react-navigation/elements";
import { s as original } from "../../components/ui";
export { Button, ErrorMessage, message, AdaptiveGrid } from "../../components/ui";
export function useChampionshipStyles() {
  const light = useColorScheme() === "light";
  return {
    ...original,
    screen: [original.screen, light && { backgroundColor: "#f5f6f8" }],
    card: [
      original.card,
      light && { backgroundColor: "#ffffff", borderColor: "#d7dae0" },
    ],
    h1: [original.h1, light && { color: "#15171b" }],
    h2: [original.h2, light && { color: "#15171b" }],
    body: [original.body, light && { color: "#20242b" }],
    muted: [original.muted, light && { color: "#596171" }],
    label: [original.label, light && { color: "#20242b" }],
    input: [
      original.input,
      light && {
        backgroundColor: "#ffffff",
        color: "#15171b",
        borderColor: "#b7bdc9",
      },
    ],
    eyebrow: [original.eyebrow, light && { color: "#a92d13" }],
  };
}
export function Page({ children, scrollRef }: React.PropsWithChildren<{ scrollRef?: React.Ref<React.ElementRef<typeof ScrollView>> }>) {
  const s = useChampionshipStyles(),
    { width } = useWindowDimensions(),
    header = useContext(HeaderHeightContext) || 0;
  return (
    <SafeAreaView style={s.screen} edges={["left", "right", "bottom"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={header}
      >
        <ScrollView
          ref={scrollRef}
          testID="page-scroll"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={[
            original.content,
            { paddingHorizontal: width < 380 ? 12 : 20 },
          ]}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function Field({ label, inputRef, onFieldLayout, ...props }: TextInputProps & { label: string; onFieldLayout?: React.ComponentProps<typeof View>["onLayout"]; inputRef?: React.Ref<React.ElementRef<typeof TextInput>> }) {
  const s = useChampionshipStyles();
  return (
    <View style={{ gap: 8 }} onLayout={onFieldLayout}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        style={s.input}
        placeholderTextColor="#858c99"
        {...props}
      />
    </View>
  );
}
export function Busy() {
  const { t: tr } = useI18n();
  return (
    <View accessibilityLabel={tr("Loading championships")} style={{ padding: 32 }}>
      <ActivityIndicator size="large" />
    </View>
  );
}
