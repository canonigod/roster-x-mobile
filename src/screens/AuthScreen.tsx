import React, { useRef, useState } from "react";
import { Image, Text, View, Linking, useWindowDimensions } from "react-native";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { TwoPanePage } from "../components/TwoPanePage";
import { signInWithGoogle } from "../lib/googleSignIn";
import { signInWithApple } from "../lib/appleSignIn";
import { AppleSignInButton } from "../components/AppleSignInButton";
import {
  Brand,
  Button,
  ErrorMessage,
  Field,
  Page,
  s,
  message,
} from "../components/ui";
export function AuthScreen() {
  const { error: authError } = useAuth();
  const { width, height } = useWindowDimensions();
  const compactHero = width >= 600 && height < 750;
  const [mode, setMode] = useState<"login" | "register" | "recover">("login");
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const submitting = useRef(false);
  async function providerSignIn(provider: () => Promise<boolean>) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await provider();
    } catch (e) {
      setError(message(e));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function submit() {
    if (submitting.current) return;
    setError("");
    setNotice("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (
      mode === "register" &&
      (!name.trim() || password.length < 6 || password !== confirm)
    ) {
      setError(
        "Enter your name and matching passwords of at least 6 characters.",
      );
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      if (mode === "recover") {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: "rosterx://auth/callback" },
        );
        if (error) throw error;
        setNotice(
          "If an account exists, a recovery email is on its way. Open its link on this iPhone.",
        );
      } else if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { name: name.trim() },
            emailRedirectTo: "rosterx://auth/callback",
          },
        });
        if (error) throw error;
        if (!data.session)
          setNotice("Check your email to confirm your account, then sign in.");
        setPassword("");
        setConfirm("");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (e) {
      setError(message(e));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  function change(next: typeof mode) {
    setMode(next);
    setError("");
    setNotice("");
    setPassword("");
    setConfirm("");
  }
  return (
    <TwoPanePage standalone primary={<>
      <Brand />
      <View style={[s.card, compactHero && { gap: 10, padding: 14 }]}>
        {!compactHero && <Text style={s.eyebrow}>PICKUP GAME TEAM GENERATOR</Text>}
        <Text style={[s.h1, compactHero && { fontSize: 26 }]}>FAIR TEAMS.{compactHero ? " " : "\n"}MORE PLAY.</Text>
        {!compactHero && (
          <Text style={s.muted}>
            Save your players and generate fair teams for pickup games.
          </Text>
        )}
        <View style={{ aspectRatio: 1, alignSelf: "stretch", borderRadius: 14, overflow: "hidden" }}>
          <Image
            source={require("../../assets/neymar.jpg")}
            style={{ width: "100%", height: "100%" }}
            resizeMode="contain"
            accessible={false}
          />
        </View>
      </View>
    </>} secondary={
      <View style={s.card}>
        <Text style={s.h2}>
          {mode === "register"
            ? "Create your account"
            : mode === "recover"
              ? "Recover your password"
              : "Good to have you back."}
        </Text>
        <ErrorMessage error={error || authError} />
        {notice && (
          <Text accessibilityLiveRegion="polite" style={s.body}>
            {notice}
          </Text>
        )}
        {mode === "register" && (
          <Field
            label="Name"
            value={name}
            onChangeText={setName}
            autoComplete="name"
            editable={!busy}
          />
        )}
        <Field
          label="Email address"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          editable={!busy}
        />
        {mode !== "recover" && (
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={
              mode === "register" ? "new-password" : "current-password"
            }
            editable={!busy}
          />
        )}
        {mode === "register" && (
          <Field
            label="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoCapitalize="none"
            editable={!busy}
          />
        )}
        <Button
          title={
            mode === "register"
              ? "Create account"
              : mode === "recover"
                ? "Send recovery email"
                : "Sign in"
          }
          onPress={() => void submit()}
          busy={busy}
        />
        {mode !== "recover" && (
          <Button
            google
            title="Continue with Google"
            onPress={() => void providerSignIn(signInWithGoogle)}
            disabled={busy}
          />
        )}
        {mode !== "recover" && (
          <AppleSignInButton busy={busy} onPress={() => void providerSignIn(signInWithApple)} />
        )}
        <Button
          secondary
          title={mode === "login" ? "Create an account" : "Back to sign in"}
          onPress={() => change(mode === "login" ? "register" : "login")}
          disabled={busy}
        />
        {mode === "login" && (
          <Button
            secondary
            title="Forgot your password?"
            onPress={() => change("recover")}
            disabled={busy}
          />
        )}
        <Text style={s.muted}>By continuing, you agree to our Community rules. Apple can hide your personal email address.</Text>
        <Button secondary title="Privacy policy" onPress={()=>{void Linking.openURL("https://roster-x.vercel.app/privacy").catch(e=>setError(message(e)));}}/>
        <Button secondary title="Community rules" onPress={()=>{void Linking.openURL("https://roster-x.vercel.app/terms").catch(e=>setError(message(e)));}}/>
        <Button secondary title="Contact support" onPress={()=>{void Linking.openURL("https://roster-x.vercel.app/support").catch(e=>setError(message(e)));}}/>
      </View>
    } />
  );
}
export function ResetPasswordScreen() {
  const { finishRecovery } = useAuth();
  const [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function save() {
    if (password.length < 6 || password !== confirm) {
      setError("Use matching passwords of at least 6 characters.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      finishRecovery();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page standalone>
      <Brand />
      <Text style={s.h1}>Set a new password</Text>
      <ErrorMessage error={error} />
      <Field
        label="New password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />
      <Field
        label="Confirm password"
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
      />
      <Button title="Save password" onPress={() => void save()} busy={busy} />
      <Button
        secondary
        title="Cancel"
        onPress={finishRecovery}
        disabled={busy}
      />
    </Page>
  );
}
