import { useI18n } from "../../lib/i18n";
import React, { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Button, useChampionshipStyles, message, ErrorMessage } from "./ui";
import { listChampionships, Row } from "../../lib/championships";
import { pretty } from "./parts";
export function ChampionshipHistory() {
  const { t: tr } = useI18n();
  const s = useChampionshipStyles();
  const nav = useNavigation<any>(),
    [rows, R] = useState<Row[]>([]),
    [error, E] = useState("");
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void listChampionships()
        .then((rows) => {
          if (active)
            R(rows.filter((r) => r.user_role && r.user_role !== "spectator"));
        })
        .catch((e) => {
          if (active) E(message(e));
        });
      return () => {
        active = false;
      };
    }, []),
  );
  return (
    <View style={s.card}>
      <Text style={s.h2}>{tr("Championship history")}</Text>
      <ErrorMessage error={error} />
      {!rows.length && (
        <Text style={s.muted}>{tr("Your championship appearances and titles will appear here.")}</Text>
      )}
      {rows.map((c) => (
        <View key={c.id}>
          <Text style={s.body}>
            {c.winner_team_id ? "🏆 " : ""}
            {c.name} · {pretty(c.status)}
          </Text>
          <Text style={s.muted}>
            {pretty(c.user_role)} · {pretty(c.format)}
          </Text>
          <Button
            secondary
            title={tr("View {value0}", {value0: (c.name)})}
            onPress={() => nav.navigate("Championship", { id: c.id })}
          />
        </View>
      ))}
    </View>
  );
}
