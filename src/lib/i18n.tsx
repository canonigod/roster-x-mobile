import React, { createContext, useContext, useEffect, useState } from "react";
import { ActivityIndicator, Platform, Settings, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { translations } from "./translations";

export const SUPPORTED_LOCALES = [
  { code: "en-US", name: "English (US)", flag: "🇺🇸", rtl: false },
  { code: "pt-BR", name: "Português (Brasil)", flag: "🇧🇷", rtl: false },
  { code: "es-ES", name: "Español", flag: "🇪🇸", rtl: false },
  { code: "it-IT", name: "Italiano", flag: "🇮🇹", rtl: false },
  { code: "fr-FR", name: "Français", flag: "🇫🇷", rtl: false },
  { code: "zh-CN", name: "简体中文", flag: "🇨🇳", rtl: false },
  { code: "ar-SA", name: "العربية", flag: "🇸🇦", rtl: true },
  { code: "de-DE", name: "Deutsch", flag: "🇩🇪", rtl: false },
  { code: "nl-NL", name: "Nederlands", flag: "🇳🇱", rtl: false },
] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number]["code"];
export type TranslationParams = Record<string, string | number>;
export const LOCALE_STORAGE_KEY = "rosterx.locale";
export function isSupportedLocale(value: unknown): value is Locale {
  return SUPPORTED_LOCALES.some((locale) => locale.code === value);
}
export function resolveLocale(preferences: readonly string[]): Locale {
  for (const preference of preferences) {
    const normalized = preference
      .replace(/_/g, "-")
      .split("@")[0]
      .toLowerCase();
    const exact = SUPPORTED_LOCALES.find(
      (locale) => locale.code.toLowerCase() === normalized,
    );
    if (exact) return exact.code;
    const language = normalized.split("-")[0];
    const match = SUPPORTED_LOCALES.find(
      (locale) => locale.code.split("-")[0] === language,
    );
    if (match) return match.code;
  }
  return "en-US";
}
export function deviceLocale(): Locale {
  const preferences: string[] = [];
  if (Platform.OS === "ios") {
    const languages: unknown = Settings.get("AppleLanguages");
    if (Array.isArray(languages))
      preferences.push(
        ...languages.filter(
          (value): value is string => typeof value === "string",
        ),
      );
    const appleLocale: unknown = Settings.get("AppleLocale");
    if (typeof appleLocale === "string") preferences.push(appleLocale);
  }
  try {
    preferences.push(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {}
  return resolveLocale(preferences);
}
let currentLocale: Locale = "en-US";
export const getLocale = () => currentLocale;
export function translate(
  source: string,
  params: TranslationParams = {},
): string {
  const catalog = (
    translations as Partial<Record<Locale, Record<string, string>>>
  )[currentLocale];
  const translated = catalog?.[source] ?? catalog?.[source.trim()];
  const text =
    translated === undefined
      ? source
      : source.replace(source.trim(), translated);
  return text.replace(/\{([\w]+)\}/g, (placeholder, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key)
      ? String(params[key])
      : placeholder,
  );
}
export const t = translate;
type I18nValue = {
  locale: Locale;
  isRTL: boolean;
  ready: boolean;
  t: typeof translate;
  setLocale: (locale: Locale) => Promise<void>;
};
const I18nContext = createContext<I18nValue>({
  locale: "en-US",
  isRTL: false,
  ready: true,
  t: (source, params = {}) =>
    source.replace(/\{([\w]+)\}/g, (placeholder, key: string) =>
      Object.prototype.hasOwnProperty.call(params, key)
        ? String(params[key])
        : placeholder,
    ),
  setLocale: async () => {},
});
export const useI18n = () => useContext(I18nContext);
export function I18nProvider({ children }: React.PropsWithChildren) {
  const [locale, updateLocale] = useState<Locale>(deviceLocale);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(LOCALE_STORAGE_KEY)
      .then((saved) => {
        if (active && isSupportedLocale(saved)) {
          currentLocale = saved;
          updateLocale(saved);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  currentLocale = locale;
  async function setLocale(next: Locale) {
    if (!isSupportedLocale(next)) throw new Error("Unsupported language");
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, next);
    currentLocale = next;
    updateLocale(next);
  }
  if (!ready)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#101112",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="large" />
      </View>
    );
  return (
    <I18nContext.Provider
      value={{
        locale,
        isRTL: locale === "ar-SA",
        ready,
        t: translate,
        setLocale,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}
