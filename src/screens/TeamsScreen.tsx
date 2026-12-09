import { RosterInvitations, RosterSharing } from "../components/RosterSharing";
import { myOrganizerRosters } from "../lib/rosterSharing";
import { useI18n } from "../lib/i18n";
import React, { useCallback, useEffect, useState } from "react";
import { Image, Modal, Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import {
  getRosters, getAllPlayers, updateRoster, createRoster, uploadPhoto, saveRosterLogo, photoUrl, type Roster,
} from "../lib/data";
import type { AppNavigation } from "../lib/navigation";
import type { Player } from "../lib/match";
import { choosePhoto } from "../lib/photos";
import { useAuth } from "../lib/auth";
import { Page, Button, Field, ErrorMessage, s, message } from "../components/ui";

export function TeamsScreen() {
  const { t: tr, locale } = useI18n();
  const ratingFormat = new Intl.NumberFormat(locale);
  const { user } = useAuth();
  const navigation = useNavigation<AppNavigation>();
  const [organizerRosters, setOrganizerRosters] = useState<string[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [editing, setEditing] = useState<Roster | null>(null);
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
    void Promise.all([getRosters(user!.id, user!.email), getAllPlayers(user!.id)]).then(([teams, players]) => {
      if (active) { setTeams(teams); setPlayers(players); setError(""); }
    }).catch(e => { if (active) setError(message(e)); });
    void myOrganizerRosters().then(ids => { if (active) setOrganizerRosters(ids); }).catch(() => {});
    return () => { active = false; };
  }, [user!.id, user!.email, reload]));

  function resetForm() {
    setError(""); setEditing(null); setOwners(""); setName(""); setLocation(""); setDescription("");
  }
  function edit(team: Roster) {
    setError(""); setEditing(team); setName(team.name); setLocation(team.location || "");
    setDescription(team.description || "");
    setOwners((team.owner_emails || []).filter(email => email.toLowerCase() !== user!.email?.toLowerCase()).join(", "));
  }
  async function create() {
    setBusy(true);
    setError("");
    try {
      const emails = [...new Set([user!.email || "", ...owners.split(",")]
        .map(email => email.trim().toLowerCase()).filter(Boolean))];
      if (emails.length > 5 || emails.some(email => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
        throw Error("Use valid owner emails, up to 5 owners including you.");
      if (editing) {
        const updated = await updateRoster(editing.id, user!.id, { name, location, description, owner_emails: emails });
        setTeams(previous => previous.map(team => team.id === updated.id ? updated : team));
      } else await createRoster(user!.id, name, location, description, emails);
      resetForm();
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
  const teamForm = (
        <View style={s.card}>
          <Text style={s.h2}>{editing ? tr("Edit {value0}", {value0: (editing.name)}) : tr("Create a team")}</Text>
          {editing && <ErrorMessage error={error} />}
          <Field editable={!busy} label={tr("Team name")} value={name} onChangeText={setName} />
          <Field editable={!busy} label={tr("Location")} value={location} onChangeText={setLocation} />
          <Field editable={!busy} label={tr("Description")} value={description} onChangeText={setDescription} />
          <Field editable={!busy} label={tr("Other owner emails (optional, comma separated)")} value={owners} onChangeText={setOwners} autoCapitalize="none" keyboardType="email-address" />
          <Button title={editing ? tr("Save team") : tr("Create team")} busy={busy} onPress={() => void create()} />
          {editing && <Button title={tr("Cancel editing team")} secondary disabled={busy} onPress={resetForm} />}
        </View>
  );
  return (
    <>
    <Page>
      <Text style={s.h1}>{tr("Teams")}</Text>
      <Text style={s.muted}>{tr("Your regular rosters, like CPF. Match sides such as Red and Blue are generated separately.")}{" "}{owned}{tr("/5 teams created.")}</Text>
      {!editing && <ErrorMessage error={error} />}
      <RosterInvitations onJoined={() => setReload(n => n + 1)} />
      {teams.map(team => (
        <View key={team.id} style={s.card}>
          <TeamLogo path={team.logo_path} />
          <Text style={s.h2}>{team.name}</Text>
          {team.owner_id === user!.id && <Button title={tr("Change team photo")} secondary busy={busy} onPress={() => void pickLogo(team)} />}
          {!!team.location && <Text style={s.muted}>{team.location}</Text>}
          {!!team.description && <Text style={s.body}>{team.description}</Text>}
          {team.owner_id === user!.id && <Button title={tr("Edit team {value0}", {value0: (team.name)})} secondary disabled={busy} onPress={() => edit(team)} />}
          {team.owner_id === user!.id && <RosterSharing id={team.id} />}
          {organizerRosters.includes(team.id) ? <Text style={s.muted}>{tr("Organizer access. Player ratings are private.")}</Text> : <>
          <Text style={s.h2}>{tr("Players")}</Text>
          {players.filter(player => player.teamId === team.id).map(player => (
            <View key={player.id} style={[s.row, { flexWrap: "nowrap" }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.body}>{player.name}</Text>
                {!player.privateRating && <Text style={s.muted}>{ratingFormat.format(player.rating)}/10</Text>}
              </View>
              <Button
                title={tr("Edit")}
                accessibilityLabel={tr("Edit / delete {value0}", { value0: player.name })}
                compact
                secondary
                disabled={busy}
                onPress={() => navigation.navigate("Player", { teamId: team.id, player })}
              />
            </View>
          ))}
          {!players.some(player => player.teamId === team.id) && <Text style={s.muted}>{tr("No players assigned yet.")}</Text>}
          <Button title={tr("Add player to {value0}", {value0: (team.name)})} disabled={busy} onPress={() => navigation.navigate("Player", { teamId: team.id })} />
          </>}
        </View>
      ))}
      {!editing && owned < 5 && teamForm}
    </Page>
    {editing && (
      <Modal testID="edit-team-modal" visible animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => { if (!busy) resetForm(); }}>
        <Page standalone>{teamForm}</Page>
      </Modal>
    )}
    </>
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
