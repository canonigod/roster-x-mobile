import { useI18n } from "../../lib/i18n";
import React, { useCallback, useState, useEffect } from "react";
import { Text, View, Share } from "react-native";
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from "@react-navigation/native";
import {
  Button,
  Field,
  Page,
  useChampionshipStyles,
  ErrorMessage,
  message,
  Busy,
  AdaptiveGrid,
} from "./ui";
import {
  listChampionships,
  joinChampionship,
  notificationFeed,
  notificationCommand,
  Row,
} from "../../lib/championships";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { TeamBadge, Select, Toggle, pretty } from "./parts";
export function ChampionshipsScreen() {
  const { t: tr } = useI18n();
  const { user } = useAuth();
  const route = useRoute<any>();
  const s = useChampionshipStyles();
  const nav = useNavigation<any>();
  const [rows, R] = useState<Row[]>([]),
    [query, Q] = useState(""),
    [filter, F] = useState("all"),
    [error, E] = useState(""),
    [loading, L] = useState(true),
    [code, C] = useState(route.params?.code || ""),
    [feed, N] = useState<any>(),
    [show, NShow] = useState(false);
  const load = useCallback(() => {
    L(true);
    listChampionships()
      .then(R)
      .catch((e) => E(message(e)))
      .finally(() => L(false));
  }, []);
  useFocusEffect(load);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      void listChampionships()
        .then((r) => {
          if (active) R(r);
        })
        .catch((e) => {
          if (active) E(message(e));
        });
      if (user)
        void notificationFeed()
          .then((f) => {
            if (active) N(f);
          })
          .catch((e) => {
            if (active) E(message(e));
          });
    };
    let channel = supabase.channel(`championship-feed:${user?.id || "public"}`);
    for (const table of [
      "championships",
      "championship_matches",
      "championship_teams",
    ])
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        refresh,
      );
    if (user)
      channel = channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "championship_notifications",
          filter: `user_id=eq.${user.id}`,
        },
        refresh,
      );
    channel = channel.on("system", {}, (payload) => {
      if (payload.status === "ok" && payload.extension === "postgres_changes")
        refresh();
    });
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") refresh();
    });
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [user?.id]);
  async function notifications() {
    try {
      N(await notificationFeed());
      NShow(!show);
    } catch (e) {
      E(message(e));
    }
  }
  return (
    <Page>
      <Button title={tr("Safety / Blocked organizers")} onPress={()=>nav.navigate("Safety")}/>
      <Button secondary title={tr("Season stats · Golden Ball")} onPress={() => nav.navigate("Season")} />
      <Text style={s.h1}>{tr("Championships")}</Text>
      <Text style={s.muted}>{tr("Your next title starts here.")}</Text>
      <ErrorMessage error={error} />
      {user && (
        <>
          <Button
            title={tr("Create championship")}
            onPress={() => nav.navigate("ChampionshipWizard")}
          />
          <Button
            secondary
            title={tr("Notifications{value0} & preferences", {value0: (feed?.notifications?.filter((n: Row) => !n.read_at).length ? ` (${feed.notifications.filter((n: Row) => !n.read_at).length})` : "")})}
            onPress={() => void notifications()}
          />
          <Field
            label={tr("Join with invitation code")}
            value={code}
            onChangeText={C}
            autoCapitalize="none"
          />
          <Button
            secondary
            title={tr("Join championship")}
            disabled={!code.trim()}
            onPress={() => {
              void joinChampionship(code)
                .then((x) =>
                  nav.navigate("Championship", { id: x.championship.id }),
                )
                .catch((e) => E(message(e)));
            }}
          />
        </>
      )}
      {!user && (
        <Text style={s.body}>{tr("Follow public games live. Sign in to organize or join a championship.")}</Text>
      )}
      {show && feed && (
        <View style={s.card}>
          <Text style={s.h2}>{tr("Your notifications")}</Text>
          <Button
            secondary
            title={tr("Mark all read")}
            onPress={() =>
              void notificationCommand("mark_read", { all: true })
                .then(() => notificationFeed())
                .then(N)
                .catch((e) => E(message(e)))
            }
          />
          {feed.notifications.map((n: Row) => (
            <View key={n.id}>
              <Text style={s.body}>
                {n.read_at ? "" : "● "}
                {n.title}
              </Text>
              <Text style={s.muted}>{n.body}</Text>
              <Button
                secondary
                title={tr("Open")}
                onPress={() => {
                  void notificationCommand("mark_read", { id: n.id }).catch(
                    (e) => E(message(e)),
                  );
                  if (n.championship_id)
                    nav.navigate("Championship", { id: n.championship_id });
                }}
              />
            </View>
          ))}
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
                  .then(N)
                  .catch((e) => E(message(e)));
              }}
            />
          ))}
        </View>
      )}
      <Field label={tr("Search championships")} value={query} onChangeText={Q} />
      <Select
        label={tr("Show")}
        value={filter}
        options={[
          "all",
          "active",
          "upcoming",
          "completed",
          "draft",
          "organizer",
          "participant",
        ].map((value) => ({ value, label: pretty(value) }))}
        onChange={F}
      />
      {loading && <Busy />}
      <AdaptiveGrid>
      {rows
        .filter(
          (c) =>
            String(c.name).toLowerCase().includes(query.toLowerCase()) &&
            (filter === "all" ||
              c.status === filter ||
              (filter === "organizer" && c.user_role === "organizer") ||
              (filter === "participant" &&
                c.user_role &&
                c.user_role !== "spectator")),
        )
        .map((c) => (
          <View key={c.id} style={s.card}>
            <Text style={s.eyebrow}>
              {pretty(c.status)} · {pretty(c.user_role || "spectator")}
            </Text>
            <TeamBadge
              team={{ name: c.name, logo_path: c.logo_path }}
              size={48}
            />
            <Text style={s.body}>
              {c.team_count || 0}{tr(" teams · ")}{pretty(c.format)}
            </Text>
            <Text style={s.muted}>
              {c.start_at
                ? new Date(c.start_at).toLocaleString()
                : tr("Date to be confirmed")}
            </Text>
            {c.next_match && (
              <Text style={s.body}>{tr("Next:")}{" "}
                {c.next_match.kickoff_at
                  ? new Date(c.next_match.kickoff_at).toLocaleString()
                  : tr("To be scheduled")}
              </Text>
            )}
            {(c.winner || c.leader) && (
              <Text style={s.body}>
                {c.winner_team_id ? tr("🏆 Winner") : tr("Leader")}:{" "}
                {typeof (c.winner || c.leader) === "string"
                  ? c.winner || c.leader
                  : (c.winner || c.leader)?.name}
              </Text>
            )}
            <Button
              title={tr("Open championship")}
              onPress={() => nav.navigate("Championship", { id: c.id })}
            />
          </View>
        ))}
      </AdaptiveGrid>
      {!loading && !rows.length && (
        <Text style={s.body}>{tr("No championships yet. Create one or join with a code.")}</Text>
      )}
      <Button secondary title={tr("Refresh")} onPress={load} />
    </Page>
  );
}
