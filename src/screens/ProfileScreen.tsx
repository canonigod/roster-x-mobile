import React, { useCallback, useState } from "react";
import { Alert, Image, Text, View, Pressable, Linking } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ChampionshipHistory } from "./championships/ChampionshipHistory";
import { useFocusEffect } from "@react-navigation/native";
import {
  getProfile,
  getRoster,
  getPlayers,
  photoUrl,
  saveProfile,
  uploadPhoto,
} from "../lib/data";
import { choosePhoto } from "../lib/photos";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import {
  Busy,
  Button,
  ErrorMessage,
  Field,
  Page,
  s,
  message,
} from "../components/ui";
import { deleteAccount } from "../lib/accountDeletion";
export function ProfileScreen() {
  const { user } = useAuth();
  const [name, setName] = useState(user?.user_metadata.name || ""),
    [phone, setPhone] = useState(""),
    [avatarPath, setAvatarPath] = useState<string | null>(null),
    [avatar, setAvatar] = useState<string | undefined>(),
    [photo, setPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [loaded, setLoaded] = useState(false),
    [reload, setReload] = useState(0);
  const [stats, setStats] = useState({ team: "", total: 0, priority: 0 }),
    [currentPassword, setCurrentPassword] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState("");
  const checklistLabels = [
    "Confirm venue",
    "Pack bibs and balls",
    "Share the lineup",
    "Check the weather",
  ];
  const [checklist, setChecklist] = useState<string[]>([]);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError("");
      void (async () => {
        try {
          const [profile, roster, savedChecklist] = await Promise.all([
            getProfile(user!.id),
            getRoster(user!.id, user!.email),
            AsyncStorage.getItem(`matchChecklist:${user!.id}`),
          ]);
          let checked: string[] = [];
          try {
            const saved = JSON.parse(savedChecklist || "[]");
            if (Array.isArray(saved))
              checked = saved.filter(
                (v: unknown) =>
                  typeof v === "string" && checklistLabels.includes(v),
              );
          } catch {}
          const members = roster ? await getPlayers(roster.id) : [],
            url = await photoUrl(profile?.avatar_path);
          if (active) {
            setChecklist(checked);
            if (profile) {
              setName(profile.name || user?.user_metadata.name || "");
              setPhone(profile.phone_number);
              setAvatarPath(profile.avatar_path);
            }
            setAvatar(url);
            setStats({
              team: roster?.name || "",
              total: members.length,
              priority: members.filter((p) => p.status === "priority").length,
            });
            setLoaded(true);
          }
        } catch (e) {
          if (active) {
            setError(message(e));
            setLoaded(false);
          }
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [user!.id, reload]),
  );
  async function pick() {
    try {
      const uri = await choosePhoto();
      if (uri) setPhoto(uri);
    } catch (e) {
      setError(message(e));
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const path = photo ? await uploadPhoto(user!.id, photo) : avatarPath;
      await saveProfile(user!.id, {
        name,
        phone_number: phone,
        avatar_path: path,
      });
      setAvatarPath(path);
      setPhoto(null);
      setAvatar(await photoUrl(path));
      setNotice("Profile saved.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function changePassword() {
    setError("");
    setNotice("");
    if (!currentPassword || password.length < 6 || password !== confirm) {
      setError(
        "Enter your current password and matching new passwords of at least 6 characters.",
      );
      return;
    }
    setBusy(true);
    try {
      const result = await supabase.auth.signInWithPassword({
        email: user!.email!,
        password: currentPassword,
      });
      if (result.error) throw result.error;
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setCurrentPassword("");
      setPassword("");
      setConfirm("");
      setNotice("Password updated.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function removeAccount() {
    setBusy(true); setError("");
    try { await deleteAccount(); }
    catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function toggleChecklist(label: string) {
    const next = checklist.includes(label)
      ? checklist.filter((item) => item !== label)
      : [...checklist, label];
    setBusy(true);
    setError("");
    try {
      await AsyncStorage.setItem(
        `matchChecklist:${user!.id}`,
        JSON.stringify(next),
      );
      setChecklist(next);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Busy />;
  return (
    <Page>
      <Text style={s.h1}>Your profile</Text>
      <ErrorMessage error={error} />
      {notice && (
        <Text accessibilityLiveRegion="polite" style={s.body}>
          {notice}
        </Text>
      )}
      {!loaded ? (
        <Button title="Try again" onPress={() => setReload((n) => n + 1)} />
      ) : (
        <>
          <View style={s.card}>
            {(photo || avatar) && (
              <Image
                source={{ uri: photo || avatar }}
                style={[s.avatar, { width: 90, height: 90, borderRadius: 45 }]}
              />
            )}
            <Text style={s.muted}>{user!.email}</Text>
            <Button
              secondary
              title="Choose profile photo"
              onPress={() => void pick()}
              disabled={busy}
            />
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              editable={!busy}
            />
            <Field
              label="Phone number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              editable={!busy}
            />
            <Button
              title="Save profile"
              busy={busy}
              onPress={() => void save()}
            />
          </View>
          <View style={s.card}>
            <Text style={s.h2}>{stats.team || "Your team"}</Text>
            <Text style={s.body}>
              {stats.total} players · {stats.priority} priority ·{" "}
              {stats.total - stats.priority} non-priority
            </Text>
          </View>
          <ChampionshipHistory />
          <View style={s.card}>
            <Text style={s.h2}>Matchday checklist</Text>
            {checklistLabels.map((label) => (
              <Pressable
                key={label}
                accessibilityRole="checkbox"
                accessibilityState={{
                  checked: checklist.includes(label),
                  disabled: busy,
                }}
                disabled={busy}
                onPress={() => void toggleChecklist(label)}
                style={[s.row, { minHeight: 44 }]}
              >
                <Text style={s.body}>
                  {checklist.includes(label) ? "✓" : "○"} {label}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={s.card}>
            <Text style={s.h2}>Change password</Text>
            <Field
              label="Current password"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              editable={!busy}
            />
            <Field
              label="New password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              editable={!busy}
            />
            <Field
              label="Confirm new password"
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              editable={!busy}
            />
            <Button
              title="Update password"
              secondary
              busy={busy}
              onPress={() => void changePassword()}
            />
          </View>
        </>
      )}
      <View style={s.card}><Text style={s.h2}>Help & privacy</Text><Button secondary title="Privacy policy" onPress={()=>{void Linking.openURL("https://roster-x.vercel.app/privacy").catch(e=>setError(message(e)));}}/><Button secondary title="Contact support" onPress={()=>{void Linking.openURL("https://roster-x.vercel.app/support").catch(e=>setError(message(e)));}}/></View>
      <View style={s.card}>
        <Text style={s.h2}>Delete account</Text>
        <Text style={s.body}>Permanently delete your account, photos, saved match, rosters and championships you organize. Other organizers keep historical match results with your identity removed. This cannot be undone.</Text>
        <Button title="Delete account" disabled={busy} onPress={() => Alert.alert("Permanently delete account?", "Your account and all the data you own will be permanently deleted. Apple accounts must authorize with Apple again.", [{ text: "Cancel", style: "cancel" }, { text: "Delete account", style: "destructive", onPress: () => void removeAccount() }])} />
      </View>
      <Button
        secondary
        title="Sign out"
        disabled={busy}
        onPress={() =>
          Alert.alert(
            "Sign out?",
            "Your account data stays synced. Sign in again to access it.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Sign out", onPress: () => void logout() },
            ],
          )
        }
      />
    </Page>
  );
}
