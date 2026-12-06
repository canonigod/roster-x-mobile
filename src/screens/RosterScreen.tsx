import React, { useCallback, useState } from "react";
import { Image, Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { AppNavigation } from "../lib/navigation";
import type { Player } from "../lib/match";
import type { Roster } from "../lib/data";
import {
  getRoster,
  getPlayers,
  createRoster,
  uploadPhoto,
  photoUrl,
  saveRosterLogo,
} from "../lib/data";
import { choosePhoto } from "../lib/photos";
import { useAuth } from "../lib/auth";
import {
  Busy,
  AdaptiveGrid,
  Button,
  ErrorMessage,
  Field,
  Page,
  s,
  message,
} from "../components/ui";
export function RosterScreen() {
  const { user } = useAuth(),
    navigation = useNavigation<AppNavigation>();
  const [roster, setRoster] = useState<Roster | null>(null),
    [players, setPlayers] = useState<Player[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [loaded, setLoaded] = useState(false);
  const [reload, setReload] = useState(0),
    [name, setName] = useState(""),
    [location, setLocation] = useState(""),
    [description, setDescription] = useState(""),
    [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null),
    [logo, setLogo] = useState<string | undefined>(),
    [owners, setOwners] = useState("");
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError("");
      void (async () => {
        try {
          const team = await getRoster(user!.id, user!.email);
          const members = team ? await getPlayers(team.id) : [],
            logoUrl = await photoUrl(team?.logo_path);
          if (active) {
            setLogo(logoUrl);
            setRoster(team);
            setPlayers(members);
            setLoaded(true);
          }
        } catch (e) {
          if (active) {
            setLoaded(false);
            setError(message(e));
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
  async function setup() {
    setBusy(true);
    setError("");
    try {
      if (!name.trim()) throw new Error("Enter a team name.");
      const emails = [
        ...new Set([
          user!.email!,
          ...owners
            .split(",")
            .map((e) => e.trim())
            .filter(Boolean),
        ]),
      ];
      if (
        emails.length > 5 ||
        emails.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
      )
        throw new Error(
          "Use valid owner emails, up to 5 owners including you.",
        );
      const path = photo ? await uploadPhoto(user!.id, photo) : undefined;
      await createRoster(user!.id, name, location, description, emails, path);
      setReload((n) => n + 1);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function pickLogo() {
    try {
      const uri = await choosePhoto();
      if (!uri) return;
      if (!roster) {
        setPhoto(uri);
        return;
      }
      setBusy(true);
      const path = await uploadPhoto(user!.id, uri);
      await saveRosterLogo(user!.id, roster.id, path);
      setReload((n) => n + 1);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Busy />;
  if (!loaded)
    return (
      <Page>
        <Text style={s.h1}>Your roster</Text>
        <ErrorMessage error={error} />
        <Button title="Try again" onPress={() => setReload((n) => n + 1)} />
      </Page>
    );
  if (!roster)
    return (
      <Page>
        <Text style={s.h1}>Set up your roster</Text>
        <Text style={s.muted}>
          Create your team, then add the people you play with regularly.
        </Text>
        <ErrorMessage error={error} />
        <Field label="Team name" value={name} onChangeText={setName} />
        <Field label="Location" value={location} onChangeText={setLocation} />
        <Field
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
        />
        <Field
          label="Other owner emails (optional, comma separated)"
          value={owners}
          onChangeText={setOwners}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        {photo && <Image source={{ uri: photo }} style={s.avatar} />}
        <Button
          title="Choose team photo"
          secondary
          disabled={busy}
          onPress={() => void pickLogo()}
        />
        <Button title="Create team" busy={busy} onPress={() => void setup()} />
      </Page>
    );
  return (
    <Page>
      <Text style={s.eyebrow}>YOUR REGULARS</Text>
      <Text style={s.h1}>{roster.name}</Text>
      {logo && (
        <Image
          source={{ uri: logo }}
          style={[s.avatar, { width: 90, height: 90, borderRadius: 45 }]}
        />
      )}{" "}
      {roster.owner_id === user!.id && (
        <Button
          title="Change team photo"
          secondary
          busy={busy}
          onPress={() => void pickLogo()}
        />
      )}
      {roster.location && <Text style={s.muted}>{roster.location}</Text>}
      {roster.description && <Text style={s.muted}>{roster.description}</Text>}
      <Text style={s.muted}>
        {players.length} players ·{" "}
        {players.filter((p) => p.status === "priority").length} priority
      </Text>
      <Button
        title="Add a player"
        onPress={() => navigation.navigate("Player", { teamId: roster.id })}
      />
      <ErrorMessage error={error} />
      {players.length === 0 && (
        <View style={s.card}>
          <Text style={s.h2}>Save your regulars</Text>
          <Text style={s.muted}>
            Add your first player so you can select them next time.
          </Text>
        </View>
      )}
      <AdaptiveGrid>
        {players.map((player) => (
          <View key={player.id} style={s.card}>
            <View style={s.row}>
              {player.avatar ? (
                <Image source={{ uri: player.avatar }} style={s.avatar} />
              ) : (
                <View
                  style={[
                    s.avatar,
                    { alignItems: "center", justifyContent: "center" },
                  ]}
                >
                  <Text style={s.h2}>{player.name.slice(0, 1)}</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={s.h2}>{player.name}</Text>
                <Text style={s.muted}>
                  {player.role} · {player.status}
                </Text>
              </View>
              <Text
                accessibilityLabel={`Skill rating ${player.rating} out of 10`}
                style={[s.body, { color: "#ff9473" }]}
              >
                {player.rating}/10
              </Text>
            </View>
            <Button
              title={`Edit ${player.name}`}
              secondary
              onPress={() =>
                navigation.navigate("Player", { teamId: roster.id, player })
              }
            />
          </View>
        ))}
      </AdaptiveGrid>
    </Page>
  );
}
