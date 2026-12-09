import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { RosterInvitations } from "../../components/RosterSharing";
import type { AppNavigation } from "../../lib/navigation";
import { notificationCommand, notificationFeed, type Row } from "../../lib/championships";
import { useI18n } from "../../lib/i18n";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { Button, ErrorMessage, Page, message, useChampionshipStyles } from "./ui";
import { Toggle, pretty } from "./parts";

export function NotificationsScreen() {
  const { t: tr } = useI18n();
  const { user } = useAuth();
  const nav = useNavigation<AppNavigation>();
  const s = useChampionshipStyles();
  const [feed, setFeed] = useState<Awaited<ReturnType<typeof notificationFeed>>>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const refresh = () => {
      void notificationFeed().then(data => {
        if (active) { setFeed(data); setError(""); }
      }).catch(error => {
        if (active) setError(message(error));
      });
    };
    refresh();
    const channel = supabase.channel(`notifications:${user.id}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "championship_notifications",
        filter: `user_id=eq.${user.id}`,
      }, refresh)
      .on("system", {}, payload => {
        if (payload.status === "ok" && payload.extension === "postgres_changes") refresh();
      })
      .subscribe(status => { if (status === "SUBSCRIBED") refresh(); });
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [user?.id]);

  return (
    <Page>
      <RosterInvitations />
      <ErrorMessage error={error} />
      {feed && (
        <View style={s.card}>
          <Text style={s.h2}>{tr("Match updates")}</Text>
          <Button
            secondary
            title={tr("Mark all read")}
            onPress={() =>
              void notificationCommand("mark_read", { all: true })
                .then(() => notificationFeed())
                .then(setFeed)
                .catch((e) => setError(message(e)))
            }
          />
          {!feed.notifications.length && (
            <Text style={s.muted}>{tr("You are all caught up. Match updates will appear here.")}</Text>
          )}
          {feed.notifications.map((n: Row) => (
            <View key={n.id}>
              <Text style={s.body}>
                {n.read_at ? "" : "● "}
                {tr(n.title)}
              </Text>
              <Text style={s.muted}>{n.body}</Text>
              <Button
                secondary
                title={tr("Open")}
                onPress={() => {
                  void notificationCommand("mark_read", { id: n.id }).catch(
                    (e) => setError(message(e)),
                  );
                  if (n.championship_id)
                    nav.navigate("Championship", { id: n.championship_id });
                }}
              />
            </View>
          ))}
          <Text style={s.h2}>{tr("Notification preferences")}</Text>
          {[
            "championship_invitation",
            "team_participation_confirmed",
            "upcoming_match_reminder",
            "match_rescheduled",
            "match_started",
            "final_result_available",
            "knockout_advancement",
            "championship_completed",
            "champion_announced",
          ].map((k) => (
            <Toggle
              key={k}
              label={pretty(k)}
              value={feed.preferences[k] !== false}
              onChange={(v) => {
                void notificationCommand("preferences", {
                  ...feed.preferences,
                  [k]: v,
                })
                  .then(() => notificationFeed())
                  .then(setFeed)
                  .catch((e) => setError(message(e)));
              }}
            />
          ))}
        </View>
      )}
    </Page>
  );
}
