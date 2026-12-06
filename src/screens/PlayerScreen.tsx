import React, { useEffect, useState } from "react";
import { Alert, Image, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStack } from "../lib/navigation";
import type { Player } from "../lib/match";
import { validatePlayer } from "../lib/match";
import { getRosters, type Roster, savePlayer, deletePlayer, uploadPhoto } from "../lib/data";
import { choosePhoto } from "../lib/photos";
import { useAuth } from "../lib/auth";
import {
  Button,
  Choices,
  ErrorMessage,
  Field,
  Page,
  s,
  message,
} from "../components/ui";
export const roles = [
  "player",
  "goalkeeper",
  "defender",
  "right-back",
  "left-back",
  "cdm",
  "midfielder",
  "left-winger",
  "striker",
  "right-winger",
];
export function PlayerScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootStack, "Player">) {
  const { teamId, player } = route.params,
    { user } = useAuth();
  const [rosters,setRosters]=useState<Roster[]>([]), [assignedTeam,setAssignedTeam]=useState<string|null>(teamId);
  useEffect(()=>{void getRosters(user!.id,user!.email).then(setRosters).catch(e=>setError(message(e)));},[user!.id]);
  const [form, setForm] = useState<Player>(
    player || {
      id: "",
      name: "",
      rating: 0,
      role: "player",
      status: "non-priority",
      email: "",
      phoneNumber: "",
    },
  );
  const [rating, setRating] = useState(player ? String(player.rating) : ""),
    [photo, setPhoto] = useState<string | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const field = (key: keyof Player, value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));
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
    try {
      if (!rating.trim()) throw new Error("Enter a rating from 0 to 10.");
      const record = { ...form, rating: Number(rating) };
      validatePlayer(record);
      const path = photo ? await uploadPhoto(user!.id, photo) : undefined;
      await savePlayer(assignedTeam, record, path);
      navigation.goBack();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await deletePlayer(teamId, form.id);
      navigation.goBack();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Text style={s.h1}>{player ? "Edit player" : "Add player"}</Text>
      <ErrorMessage error={error} />
      <View
        style={{ gap: 16, opacity: busy ? 0.6 : 1 }}
        pointerEvents={busy ? "none" : "auto"}
      >
        {(photo || form.avatar) && (
          <Image
            source={{ uri: photo || form.avatar }}
            style={[s.avatar, { width: 90, height: 90, borderRadius: 45 }]}
          />
        )}
        <Button
          title="Choose player photo"
          secondary
          onPress={() => void pick()}
        />
        <Field
          label="Name"
          value={form.name}
          onChangeText={(value) => field("name", value)}
        />
        <Field
          label="Email (optional)"
          value={form.email}
          onChangeText={(value) => field("email", value)}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Choices label="Roster" value={assignedTeam || ""} options={[{label:"Global pool (unassigned)",value:""},...rosters.map(t=>({label:t.name,value:t.id}))]} onChange={value=>setAssignedTeam(value || null)} />
        <Choices
          label="Role"
          value={form.role}
          options={roles.map((role) => ({ label: role, value: role }))}
          onChange={(value) => field("role", value)}
        />
        <Choices
          label="Status"
          value={form.status || "non-priority"}
          options={[
            { label: "Priority", value: "priority" },
            { label: "Non-priority", value: "non-priority" },
          ]}
          onChange={(value) => field("status", value)}
        />
        <Field
          label="Phone number (optional)"
          value={form.phoneNumber}
          onChangeText={(value) => field("phoneNumber", value)}
          keyboardType="phone-pad"
        />
        <Field
          label="Skill rating (0–10)"
          value={rating}
          onChangeText={setRating}
          keyboardType="decimal-pad"
        />
      </View>
      <Button
        title={player ? "Save player" : "Add player"}
        busy={busy}
        onPress={() => void save()}
      />
      {player && (
        <Button
          title="Delete player"
          secondary
          disabled={busy}
          onPress={() =>
            Alert.alert(
              "Delete player?",
              `${form.name} will be removed from your roster.`,
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete",
                  style: "destructive",
                  onPress: () => void remove(),
                },
              ],
            )
          }
        />
      )}
    </Page>
  );
}
