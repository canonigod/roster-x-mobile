import React, { useCallback, useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  getRosters, createRoster, uploadPhoto, saveRosterLogo, photoUrl, type Roster,
} from "../lib/data";
import { choosePhoto } from "../lib/photos";
import { useAuth } from "../lib/auth";
import { Page, Button, Field, ErrorMessage, s, message } from "../components/ui";

export function TeamsScreen() {
  const { user } = useAuth();
  const [teams, setTeams] = useState<Roster[]>([]);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [owners, setOwners] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    void getRosters(user!.id, user!.email).then(teams => {
      if (active) { setTeams(teams); setError(""); }
    }).catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, [user!.id, reload]));

  async function create() {
    setBusy(true);
    setError("");
    try {
      const emails = [...new Set([user!.email || "", ...owners.split(",")]
        .map(email => email.trim().toLowerCase()).filter(Boolean))];
      if (emails.length > 5 || emails.some(email => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
        throw Error("Use valid owner emails, up to 5 owners including you.");
      await createRoster(user!.id, name, location, description, emails);
      setOwners(""); setName(""); setLocation(""); setDescription("");
      setReload(n => n + 1);
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  async function pickLogo(team: Roster) {
    setError("");
    setBusy(true);
    try {
      const uri = await choosePhoto();
      if (uri) {
        const path = await uploadPhoto(user!.id, uri);
        await saveRosterLogo(user!.id, team.id, path);
        setReload(n => n + 1);
      }
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  const owned = teams.filter(team => team.owner_id === user!.id).length;
  return (
    <Page>
      <Text style={s.h1}>Teams</Text>
      <Text style={s.muted}>
        Your regular rosters, like CPF. Match sides such as Red and Blue are generated separately.
        {" "}{owned}/5 teams created.
      </Text>
      <ErrorMessage error={error} />
      {teams.map(team => (
        <View key={team.id} style={s.card}>
          <TeamLogo path={team.logo_path} />
          <Text style={s.h2}>{team.name}</Text>
          {team.owner_id === user!.id && <Button title="Change team photo" secondary busy={busy} onPress={() => void pickLogo(team)} />}
          {!!team.location && <Text style={s.muted}>{team.location}</Text>}
          {!!team.description && <Text style={s.body}>{team.description}</Text>}
          <Text style={s.muted}>Manage this roster's members in Players.</Text>
        </View>
      ))}
      {owned < 5 && (
        <View style={s.card}>
          <Text style={s.h2}>Create a team</Text>
          <Field label="Team name" value={name} onChangeText={setName} />
          <Field label="Location" value={location} onChangeText={setLocation} />
          <Field label="Description" value={description} onChangeText={setDescription} />
          <Field label="Other owner emails (optional, comma separated)" value={owners} onChangeText={setOwners} autoCapitalize="none" keyboardType="email-address" />
          <Button title="Create team" busy={busy} onPress={() => void create()} />
        </View>
      )}
    </Page>
  );
}
function TeamLogo({ path }: { path: string | null }) {
  const [uri, setUri] = useState<string>();
  useEffect(() => {
    let active = true;
    void photoUrl(path).then(uri => { if (active) setUri(uri); });
    return () => { active = false; };
  }, [path]);
  return uri ? <Image source={{ uri }} style={[s.avatar, { width: 80, height: 80, borderRadius: 40 }]} /> : null;
}
