import React, { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SUPPORTED_LOCALES, useI18n, type Locale } from "../lib/i18n";
import { Button, colors, s, message } from "./ui";
export function LanguagePicker() {
  const { locale, setLocale, isRTL, t } = useI18n();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const selected = SUPPORTED_LOCALES.find(
    (language) => language.code === locale,
  )!;
  async function select(next: Locale) {
    setBusy(true);
    setError("");
    try {
      await setLocale(next);
      setOpen(false);
    } catch (error) {
      setError(
        `${t("Could not save your language. Please try again.")} ${message(error)}`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <SafeAreaView
      edges={["bottom", "left", "right"]}
      style={{
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.line,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("Language")}
        accessibilityValue={{ text: selected.name }}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          setError("");
          setOpen(true);
        }}
        style={{
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          paddingVertical: 10,
        }}
      >
        <Text
          style={[
            s.muted,
            { textAlign: "center", writingDirection: isRTL ? "rtl" : "ltr" },
          ]}
        >
          🌐 {selected.flag} {selected.name} ▾
        </Text>
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => { if (!busy) setOpen(false); }}
      >
        <SafeAreaView
          edges={["top", "bottom", "left", "right"]}
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "#0009",
            padding: 16,
          }}
        >
          <View
            accessibilityViewIsModal
            style={[
              s.card,
              {
                maxHeight: "90%",
                width: "100%",
                maxWidth: 560,
                alignSelf: "center",
                direction: isRTL ? "rtl" : "ltr",
              },
            ]}
          >
            <Text style={[s.h2, { writingDirection: isRTL ? "rtl" : "ltr" }]}>
              {t("Choose your language")}
            </Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 4 }}
            >
              {SUPPORTED_LOCALES.map((language) => (
                <Pressable
                  key={language.code}
                  accessibilityRole="radio"
                  accessibilityLabel={language.name}
                  accessibilityState={{
                    selected: locale === language.code,
                    disabled: busy,
                  }}
                  disabled={busy}
                  onPress={() => void select(language.code)}
                  style={[
                    s.between,
                    {
                      padding: 14,
                      minHeight: 52,
                      borderRadius: 12,
                      backgroundColor:
                        locale === language.code
                          ? colors.raised
                          : "transparent",
                    },
                  ]}
                >
                  <Text
                    style={[
                      s.body,
                      {
                        writingDirection: language.rtl ? "rtl" : "ltr",
                        flexShrink: 1,
                      },
                    ]}
                  >
                    {language.flag} {language.name}
                  </Text>
                  <Text style={s.body}>
                    {locale === language.code ? "✓" : ""}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {!!error && (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            )}
            <Button
              secondary
              title={t("Cancel")}
              disabled={busy}
              onPress={() => setOpen(false)}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
