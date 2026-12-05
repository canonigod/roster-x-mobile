import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "../src/lib/supabase";
import { signInWithGoogle, consumeAuthCallback, clearAuthCallbackCache } from "../src/lib/googleSignIn";
jest.mock("expo-constants", () => ({ __esModule: true, default: { appOwnership: null } }));
jest.mock("expo-web-browser", () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock("../src/lib/supabase", () => ({ supabase: { auth: {
  signInWithOAuth: jest.fn(), setSession: jest.fn(), exchangeCodeForSession: jest.fn(),
} } }));
beforeEach(() => {
  (Constants as any).appOwnership = null;
  (supabase.auth.signInWithOAuth as jest.Mock).mockResolvedValue({ data: { url: "https://provider.test/login" }, error: null });
  (supabase.auth.setSession as jest.Mock).mockResolvedValue({ error: null });
  (supabase.auth.exchangeCodeForSession as jest.Mock).mockResolvedValue({ error: null });
});
test.each(["cancel", "dismiss"])("%s leaves the session untouched", async type => {
  (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({ type });
  await expect(signInWithGoogle()).resolves.toBe(false);
  expect(supabase.auth.setSession).not.toHaveBeenCalled();
});
test("requests Google OAuth and installs returned callback tokens", async () => {
  (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({ type: "success", url: "rosterx://auth/callback#access_token=access&refresh_token=refresh" });
  await expect(signInWithGoogle()).resolves.toBe(true);
  expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({ provider: "google", options: { redirectTo: "rosterx://auth/callback", skipBrowserRedirect: true } });
  expect(supabase.auth.setSession).toHaveBeenCalledWith({ access_token: "access", refresh_token: "refresh" });
});
test.each(["rosterx://auth/callback-evil#access_token=a&refresh_token=b", "https://auth/callback#access_token=a&refresh_token=b", "rosterx://auth/callback#access_token=only"])("rejects invalid or incomplete callback %s", async url => {
  await expect(consumeAuthCallback(url)).rejects.toThrow();
  expect(supabase.auth.setSession).not.toHaveBeenCalled();
});
test("surfaces provider errors without installing a session", async () => {
  await expect(consumeAuthCallback("rosterx://auth/callback?error=access_denied&error_description=Google%20denied")).rejects.toThrow("Google denied");
  expect(supabase.auth.setSession).not.toHaveBeenCalled();
});
test("handles PKCE codes and deduplicates the Linking and browser callbacks", async () => {
  const url = "rosterx://auth/callback?code=code-123";
  await Promise.all([consumeAuthCallback(url), consumeAuthCallback(url)]);
  expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
  expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledWith("code-123");
});
test("explains that Expo Go requires a development build", async () => {
  (Constants as any).appOwnership = "expo";
  await expect(signInWithGoogle()).rejects.toThrow(/development build/i);
  expect(supabase.auth.signInWithOAuth).not.toHaveBeenCalled();
});

test("a transient session error allows the same callback to be retried", async () => {
  const url = "rosterx://auth/callback#access_token=retry&refresh_token=retry-refresh";
  (supabase.auth.setSession as jest.Mock).mockResolvedValueOnce({ error: new Error("offline") });
  await expect(consumeAuthCallback(url)).rejects.toThrow("offline");
  await expect(consumeAuthCallback(url)).resolves.toBe(false);
  expect(supabase.auth.setSession).toHaveBeenCalledTimes(2);
});
test("clearing callbacks on sign-out installs a reopened link instead of reusing the old session result", async () => {
  const url = "rosterx://auth/callback#access_token=reopen&refresh_token=reopen-refresh&type=recovery";
  await expect(consumeAuthCallback(url)).resolves.toBe(true);
  clearAuthCallbackCache();
  await expect(consumeAuthCallback(url)).resolves.toBe(true);
  expect(supabase.auth.setSession).toHaveBeenCalledTimes(2);
});
