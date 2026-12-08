import { useI18n } from "../lib/i18n";
import React, { useCallback, useState } from "react";
import { Image, Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { AppNavigation } from "../lib/navigation";
import type { Player } from "../lib/match";
import { getRosters, getAllPlayers, type Roster } from "../lib/data";
import { useAuth } from "../lib/auth";
import { AdaptiveGrid, Page, Button, ErrorMessage, s, message } from "../components/ui";

export function RosterScreen() {
  const { t: tr } = useI18n();
  const { user } = useAuth(), navigation = useNavigation<AppNavigation>();
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Roster[]>([]);
  const [error, setError] = useState("");
  useFocusEffect(useCallback(() => {
    let active = true;
    void Promise.all([getAllPlayers(user!.id), getRosters(user!.id, user!.email)])
      .then(([players, teams]) => {
        if (active) { setPlayers(players); setTeams(teams); setError(""); }
      }).catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, [user!.id]));
  return (
    <Page>
      <Text style={s.h1}>{tr("Players")}</Text>
      <Text style={s.muted}>{tr("Assign players to a roster or keep them in the global pool, available for every match.")}</Text>
      <ErrorMessage error={error} />
      <Button title={tr("Add player")} onPress={() => navigation.navigate("Player", { teamId: null })} />
      <AdaptiveGrid>
      {players.map(player => (
        <View key={player.id} style={s.card}>
          <View style={s.row}>
            {player.avatar && <Image source={{ uri: player.avatar }} style={s.avatar} />}
            <Text style={s.h2}>{player.name}</Text>
          </View>
          <Text style={s.muted}>
            {teams.find(team => team.id === player.teamId)?.name || "Global pool"} · {player.role} · {player.rating}/10
          </Text>
          <Button secondary title={tr("Edit {value0}", {value0: (player.name)})} onPress={() => navigation.navigate("Player", { teamId: player.teamId || null, player })} />
        </View>
      ))}
      </AdaptiveGrid>
    </Page>
  );
}
