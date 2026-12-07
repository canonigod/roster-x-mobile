import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "./supabase";

export const authRedirectUrl = "rosterx://auth/callback";
export function isAuthCallback(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "rosterx:" && parsed.hostname === "auth" &&
      parsed.pathname === "/callback" && !parsed.port && !parsed.username && !parsed.password;
  } catch { return false; }
}

// Linking and the browser session may both deliver the same callback. A code
// must only be exchanged once. Keep only the most recent callback in memory.
let lastCallback: string | undefined;
let callbackResult: Promise<boolean> | undefined;
export function clearAuthCallbackCache() {
  lastCallback = undefined;
  callbackResult = undefined;
}
export function consumeAuthCallback(url: string): Promise<boolean> {
  if (!isAuthCallback(url)) return Promise.reject(new Error("Invalid sign-in callback. Please try again."));
  if (url === lastCallback && callbackResult) return callbackResult;
  lastCallback = url;
  const pending = (async () => {
    const parsed = new URL(url);
    const params = new URLSearchParams(parsed.search);
    new URLSearchParams(parsed.hash.slice(1)).forEach((value, key) => params.set(key, value));
    const providerError = params.get("error_description") || params.get("error");
    if (providerError) throw new Error(providerError);
    const code = params.get("code");
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
    } else {
      const access_token = params.get("access_token"), refresh_token = params.get("refresh_token");
      if (!access_token || !refresh_token) throw new Error("The sign-in link is incomplete. Please try again.");
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      if (error) throw error;
    }
    return params.get("type") === "recovery";
  })();
  callbackResult = pending;
  void pending.catch(() => {
    // An older failure must not erase a newer callback's deduplication state.
    if (callbackResult === pending) clearAuthCallbackCache();
  });
  return pending;
}

export async function signInWithGoogle(): Promise<boolean> {
  if (Constants.appOwnership === "expo") {
    throw new Error("Google sign-in requires a RosterzX development build or installed app. It is unavailable in Expo Go.");
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: authRedirectUrl, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data.url) throw new Error("Google sign-in is unavailable. Please try again.");
  const result = await WebBrowser.openAuthSessionAsync(data.url, authRedirectUrl);
  if (result.type !== "success") return false;
  await consumeAuthCallback(result.url);
  return true;
}
