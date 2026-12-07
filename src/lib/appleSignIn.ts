import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { supabase } from "./supabase";

// This also supplies fresh Apple proof for deletion without replacing the current session.
export async function requestAppleCredential(): Promise<{
  identityToken: string;
  authorizationCode: string | null;
  nonce: string;
} | null> {
  if (!await AppleAuthentication.isAvailableAsync()) {
    throw new Error("Sign in with Apple is unavailable on this device.");
  }
  const nonce = Array.from(await Crypto.getRandomBytesAsync(32), byte => byte.toString(16).padStart(2, "0")).join("");
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) throw new Error("Apple did not return an identity token. Please try again.");
    return { identityToken: credential.identityToken, authorizationCode: credential.authorizationCode, nonce };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ERR_REQUEST_CANCELED") return null;
    throw error;
  }
}

export async function signInWithApple(): Promise<boolean> {
  const credential = await requestAppleCredential();
  if (!credential) return false;
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "apple", token: credential.identityToken, nonce: credential.nonce,
  });
  if (error) throw error;
  if (!data.session) throw new Error("Apple sign-in did not create a session. Please try again.");
  return true;
}
