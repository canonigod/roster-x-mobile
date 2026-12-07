import * as Apple from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { supabase } from "../src/lib/supabase";
import { requestAppleCredential, signInWithApple } from "../src/lib/appleSignIn";
jest.mock("expo-apple-authentication", () => ({ isAvailableAsync: jest.fn(), signInAsync: jest.fn(), AppleAuthenticationScope: { EMAIL: 0 }, }));
jest.mock("expo-crypto", () => ({ getRandomBytesAsync: jest.fn(), digestStringAsync: jest.fn(), CryptoDigestAlgorithm: { SHA256: "SHA-256" } }));
jest.mock("../src/lib/supabase", () => ({ supabase: { auth: { signInWithIdToken: jest.fn() } } }));
beforeEach(() => {
  (Apple.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  (Crypto.getRandomBytesAsync as jest.Mock).mockResolvedValue(new Uint8Array(32).fill(10));
  (Crypto.digestStringAsync as jest.Mock).mockResolvedValue("hashed-nonce");
  (Apple.signInAsync as jest.Mock).mockResolvedValue({ identityToken: "apple-token", authorizationCode: "code", email: null, fullName: null });
  (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({ data: { session: { user: { is_anonymous: false } } }, error: null });
});
test("hashes a random nonce for Apple and verifies the raw nonce with Supabase, without requiring email or name", async () => {
  await expect(signInWithApple()).resolves.toBe(true);
  expect(Crypto.getRandomBytesAsync).toHaveBeenCalledWith(32);
  expect(Crypto.digestStringAsync).toHaveBeenCalledWith("SHA-256", "0a".repeat(32));
  expect(Apple.signInAsync).toHaveBeenCalledWith({ nonce: "hashed-nonce", requestedScopes: [Apple.AppleAuthenticationScope.EMAIL] });
  expect(supabase.auth.signInWithIdToken).toHaveBeenCalledWith({ provider: "apple", token: "apple-token", nonce: "0a".repeat(32) });
});
test("fresh credentials can be requested without changing the current Supabase session", async () => {
  await expect(requestAppleCredential()).resolves.toEqual({ identityToken: "apple-token", authorizationCode: "code", nonce: "0a".repeat(32) });
  expect(supabase.auth.signInWithIdToken).not.toHaveBeenCalled();
});
test("cancel is quiet and does not exchange a token", async () => {
  (Apple.signInAsync as jest.Mock).mockRejectedValue({ code: "ERR_REQUEST_CANCELED" });
  await expect(signInWithApple()).resolves.toBe(false);
  expect(supabase.auth.signInWithIdToken).not.toHaveBeenCalled();
});
test.each([null, ""])("missing identity token %s fails safely", async identityToken => {
  (Apple.signInAsync as jest.Mock).mockResolvedValue({ identityToken, authorizationCode: "code" });
  await expect(signInWithApple()).rejects.toThrow(/identity token/i);
  expect(supabase.auth.signInWithIdToken).not.toHaveBeenCalled();
});
test("unavailable Apple sign in fails before requesting credentials", async () => {
  (Apple.isAvailableAsync as jest.Mock).mockResolvedValue(false);
  await expect(signInWithApple()).rejects.toThrow(/unavailable/i);
  expect(Apple.signInAsync).not.toHaveBeenCalled();
});
test("Supabase errors are surfaced", async () => {
  (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({ error: new Error("Provider disabled") });
  await expect(signInWithApple()).rejects.toThrow("Provider disabled");
});
test("a missing Supabase session is not reported as successful", async () => {
  (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({ data: { session: null }, error: null });
  await expect(signInWithApple()).rejects.toThrow(/session/i);
});
