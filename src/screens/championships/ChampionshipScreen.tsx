import { ChampionCelebration } from "./ChampionCelebration";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Image,
  ScrollView,
  Share,
  Text,
  View,
} from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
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
  championshipState,
  championshipCommand,
  requestId,
  subscribeChampionship,
  elapsed,
  liveStatuses,
  ChampionshipState,
  Row,
} from "../../lib/championships";
import { getAllPlayers, photoUrl } from "../../lib/data";
import { useAuth } from "../../lib/auth";
import {
  TeamBadge,
  DateTimeField,
  Select,
  NumberField,
  pretty,
  Toggle,
} from "./parts";
export function ChampionshipScreen() {
  const s = useChampionshipStyles();
  const { id } = useRoute<any>().params,
    { user } = useAuth(),
    nav = useNavigation<any>();
  const [state, S] = useState<ChampionshipState>(),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [connection, C] = useState("Connecting"),
    [tab, T] = useState("matches"),
    [manageSection, ManageSection] = useState("invitations"),
    [selected, M] = useState(""),
    [tick, Tick] = useState(Date.now()),
    [offset, O] = useState(0),
    [pending, P] = useState<any>(),
    [notice, N] = useState(""),
    [logo, Logo] = useState<string>(),
    [form, F] = useState<any>({}),
    [eventKind, K] = useState("goal"),
    [team, Team] = useState(""),
    [player, Player] = useState(""),
    [assist, Assist] = useState(""),
    [basePlayers, BP] = useState<any[]>([]),
    [rosterPlayer, RP] = useState("");
  const version = useRef(-1),
    inflight = useRef(false),
    graphic = useRef<React.ElementRef<typeof View>>(null);
  const pendingKey = `championship-pending:${user?.id}:${id}`;
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(pendingKey)
      .then((raw) => {
        if (raw && active) {
          const op = JSON.parse(raw);
          if (op.request && op.action) P(op);
        }
      })
      .catch((e) => E(`Could not restore an unsaved operation: ${message(e)}`));
    return () => {
      active = false;
    };
  }, [pendingKey]);
  const apply = useCallback((next: ChampionshipState) => {
    if (Number(next.championship.version) < version.current) return;
    version.current = Number(next.championship.version);
    S(next);
    const now = Date.now();
    O(Date.parse(next.server_now) - now);
    Tick(now);
  }, []);
  const reload = useCallback(() => {
    void championshipState(id)
      .then(apply)
      .catch((e) => E(message(e)));
  }, [id, apply]);
  useEffect(() => {
    reload();
    const stop = subscribeChampionship(id, reload, C),
      sub = AppState.addEventListener("change", (s) => {
        if (s === "active") reload();
      });
    const timer = setInterval(() => Tick(Date.now()), 1000);
    return () => {
      stop();
      sub.remove();
      clearInterval(timer);
    };
  }, [id, reload]);
  useEffect(() => {
    if (state?.championship.logo_path)
      void photoUrl(state.championship.logo_path).then(Logo);
  }, [state?.championship.logo_path]);
  const [deleted,Deleted]=useState(false);
  async function command(action: string, payload: any = {}, retry?: any) {
    if (inflight.current) return;
    if (pending && !retry) {
      E("Retry the unsaved change before entering another one.");
      return false;
    }
    inflight.current = true;
    B(true);
    E("");
    N("");
    const operation = retry || { action, payload, request: requestId() };
    try {
      await AsyncStorage.setItem(pendingKey, JSON.stringify(operation));
      const result=await championshipCommand(id,operation.action,operation.payload,operation.request);
      if((result as any).deleted) Deleted(true); else apply(result);
      await AsyncStorage.removeItem(pendingKey);
      P(undefined);
      N("Saved for everyone.");
      return true;
    } catch (e) {
      const code=(e as {code?:string})?.code;
      if(code && ["P0001","40001","42501","22023","22P02","23505","23514","23503"].includes(code)){
        P(undefined);
        await AsyncStorage.removeItem(pendingKey);
        reload();
        E(`${message(e)} The server rejected this change; it was not saved. You can correct it and try again.`);
      } else {
        P(operation);
        E(`${message(e)} This change has not been confirmed saved. Retry uses the same request.`);
      }
      return false;
    } finally {
      inflight.current = false;
      B(false);
    }
  }
  const value = (key: string, label: string, initial = "") =>
    ["kickoff_at", "expires_at"].includes(key) ? (
      <DateTimeField
        key={key}
        label={label.replace(" (YYYY-MM-DDTHH:mm)", "")}
        value={form[key] || ""}
        onChange={(v) => F({ ...form, [key]: v })}
      />
    ) : (
      <Field
        key={key}
        label={label}
        value={String(form[key] ?? initial)}
        onChangeText={(v) => F({ ...form, [key]: v })}
      />
    );
  if(deleted) return <Page><Text style={s.h1}>Championship deleted.</Text><Button title="Back to championships" onPress={()=>nav.navigate("PublicChampionships")}/></Page>;
  if (!state)
    return (
      <Page>
        <Busy />
        <ErrorMessage error={error} />
        <Button title="Retry" onPress={reload} />
      </Page>
    );
  const c = state.championship,
    p = state.permissions,
    m = state.matches.find((x) => x.id === selected),
    canScore =
      p.organizer ||
      (m && p.score_match_ids
        ? p.score_match_ids.includes(m.id)
        : p.scorekeeper),
    name = (id?: string) =>
      state.teams.find((t) => t.id === id)?.name || "To be decided",
    players = (id: string) =>
      state.players.filter((p) => p.team_id === id && p.active !== false),
    matchEvents = m
      ? state.events
          .filter((e) => e.match_id === m.id && !e.deleted_at)
          .sort((a, b) => a.elapsed_seconds - b.elapsed_seconds)
      : [];
  const live = state.matches.filter((m) => liveStatuses.includes(m.status)),
    winner = state.teams.find((t) => t.id === c.winner_team_id);
  function matchCard(match: Row) {
    return (
      <View key={match.id} style={s.card}>
        <Text style={s.eyebrow}>
          {liveStatuses.includes(match.status) ? "● LIVE · " : ""}
          {pretty(match.status)} · Round {match.round}
        </Text>
        <View style={s.between}>
          <TeamBadge
            team={state?.teams.find((t) => t.id === match.home_team_id)}
          />
          <Text style={s.h2}>
            {match.home_score} – {match.away_score}
          </Text>
          <TeamBadge
            team={state?.teams.find((t) => t.id === match.away_team_id)}
          />
        </View>
        <Text style={s.muted}>
          {match.kickoff_at
            ? new Date(match.kickoff_at).toLocaleString()
            : "Time to be confirmed"}{" "}
          · {match.field || "Field to be confirmed"}
          {liveStatuses.includes(match.status)
            ? ` · ${Math.floor(elapsed(match, tick, offset) / 60)}′`
            : ""}
        </Text>
        <Button
          title="Open match"
          onPress={() => {
            M(match.id);
            T("live");
          }}
        />
      </View>
    );
  }
  return (
    <Page>
      <Button title="Report content / Block organizer" onPress={()=>nav.navigate("Safety",{championshipId:id,organizerId:c.organizer_id})}/>
      <Text style={s.eyebrow}>
        {connection} · {c.privacy}
      </Text>
      <ErrorMessage error={error} />
      {pending && (
        <View style={s.card}>
          <Text style={s.body}>
            Unsaved operation: {pretty(pending.action)}
          </Text>
          <Button
            title="Retry unsaved change"
            busy={busy}
            onPress={() => void command("", {}, pending)}
          />
          <Button secondary title="Reload saved state" onPress={reload} />
          <Button secondary title="Reload & discard pending retry" disabled={busy} onPress={()=>Alert.alert("Discard this pending retry?","Saved server data will be reloaded first. This removes the pending retry without undoing any change already saved on the server.",[{text:"Keep retry",style:"cancel"},{text:"Reload & discard",style:"destructive",onPress:()=>{void (async()=>{B(true);try{apply(await championshipState(id));await AsyncStorage.removeItem(pendingKey);P(undefined);E("");N("Saved state reloaded. Pending retry discarded.")}catch(e){E(`Could not verify saved state. The pending retry was kept. ${message(e)}`)}finally{B(false)}})()}}])}/>
        </View>
      )}
      {notice && (
        <Text accessibilityLiveRegion="polite" style={s.body}>
          {notice}
        </Text>
      )}
      <View ref={graphic} collapsable={false} style={s.card}>
        {logo && (
          <Image
            source={{ uri: logo }}
            style={{ width: 72, height: 72, borderRadius: 18 }}
          />
        )}
        <Text style={s.h1}>
          {winner ? "🏆 " : ""}
          {c.name}
        </Text>
        <Text style={s.body}>
          {pretty(c.format)} · {pretty(c.status)} · {state.teams.length} teams
        </Text>
        {c.description && <Text style={s.muted}>{c.description}</Text>}
      </View>
      {p.organizer && (
        <Button
          secondary
          title="Delete championship"
          disabled={busy || !!pending}
          onPress={() => Alert.alert(
            "Delete championship permanently?",
            "This removes its fixtures, results, statistics and invitations. Your saved rosters and players are kept.",
            [
              { text: "Keep championship", style: "cancel" },
              { text: "Delete championship", style: "destructive", onPress: () => void command("delete_championship", { confirm: true }) },
            ],
          )}
        />
      )}
      {c.status === "completed" && winner && <ChampionCelebration championship={c} winner={winner} matches={state.matches} />}
      <View style={s.row}>
        <Button
          secondary
          title="Share"
          onPress={() =>
            void Share.share({
              message: `${c.name}\nrosterx://championship/${c.id}\n${tab === "standings" ? state.standings.map((r, i) => `${r.group_key ? `Group ${r.group_key} · ` : ""}${r.rank || i + 1}. ${r.name || name(r.team_id)} · ${r.points} pts · GD ${r.goal_difference}`).join("\n") : tab === "players" ? state.statistics.map((r) => `${r.name}: ${r.goals} goals · ${r.assists} assists`).join("\n") : state.matches.map((m) => `${pretty(m.stage)} · Round ${m.round}: ${name(m.home_team_id)} ${m.home_score}–${m.away_score} ${name(m.away_team_id)} (${pretty(m.status)})${m.kickoff_at ? ` · ${new Date(m.kickoff_at).toLocaleString()}` : ""}`).join("\n")}\n${winner ? `🏆 ${winner.name}` : ""}`,
            })
          }
        />
        <Button
          secondary
          title="Share PNG"
          onPress={() => {
            void (async () => {
              try {
                const uri = await captureRef(graphic, {
                  format: "png",
                  quality: 1,
                });
                await Sharing.shareAsync(uri, { mimeType: "image/png" });
              } catch (e) {
                E(message(e));
              }
            })();
          }}
        />
      </View>
      <Select
        label="View"
        value={tab}
        options={[
          "matches",
          "standings",
          "bracket",
          "players",
          "teams",
          "history",
          ...(p.organizer ? ["manage"] : []),
        ].map((value) => ({ value, label: pretty(value) }))}
        onChange={T}
      />
      {tab === "matches" && (
        <>
          {live.length > 0 && (
            <>
              <Text style={s.h2}>Live now</Text>
              <AdaptiveGrid>{live.map(matchCard)}</AdaptiveGrid>
            </>
          )}
          <Text style={s.h2}>Fixtures & results</Text>
          {!state.matches.length && (
            <Text style={s.body}>
              No fixtures yet. The organizer can publish or add games.
            </Text>
          )}
          <AdaptiveGrid>{state.matches
            .filter((m) => !liveStatuses.includes(m.status))
            .map(matchCard)}</AdaptiveGrid>
          {state.teams.length === 2 && (
            <View style={s.card}>
              <Text style={s.h2}>Series</Text>
              {state.teams.map((t) => (
                <Text key={t.id} style={s.body}>
                  {t.name}:{" "}
                  {
                    state.matches.filter(
                      (m) =>
                        ["completed", "forfeit"].includes(m.status) &&
                        m.winner_team_id === t.id,
                    ).length
                  }{" "}
                  wins ·{" "}
                  {state.matches
                    .filter((m) => ["completed", "forfeit"].includes(m.status))
                    .reduce(
                      (n, m) =>
                        n +
                        (m.home_team_id === t.id
                          ? m.home_score
                          : m.away_team_id === t.id
                            ? m.away_score
                            : 0),
                      0,
                    )}{" "}
                  goals
                </Text>
              ))}
            </View>
          )}
        </>
      )}
      {tab === "standings" && (
        <>
          <Text style={s.h2}>Official standings</Text>
          <Text style={s.muted}>
            Completed results only · P / W / D / L · GF / GA / GD · Points
          </Text>
          {(Array.isArray(state.standings)
            ? state.standings
            : Object.values(state.standings || {}).flat()
          ).map((r: any, i) => (
            <View key={r.team_id || i} style={s.card}>
              <Text style={s.h2}>
                {r.rank || i + 1}. {r.name || name(r.team_id)}{" "}
                {r.group_key ? `· Group ${r.group_key}` : ""}
              </Text>
              <Text style={s.body}>
                {r.played} / {r.won} / {r.drawn} / {r.lost} · {r.goals_for} /{" "}
                {r.goals_against} / {r.goal_difference} · {r.points} pts
              </Text>
              {r.tied && (
                <Text style={s.muted}>Tied · organizer tiebreak required</Text>
              )}
            </View>
          ))}
        </>
      )}
      {tab === "bracket" && (
        <ScrollView horizontal>
          <View style={{ flexDirection: "row", gap: 20 }}>
            {[
              ...new Set(
                state.matches
                  .filter((m) => m.stage === "knockout")
                  .map((m) => m.round),
              ),
            ]
              .sort((a, b) => a - b)
              .map((round) => (
                <View key={round} style={{ width: 300, gap: 12 }}>
                  <Text style={s.h2}>Round {round}</Text>
                  {state.matches
                    .filter((m) => m.stage === "knockout" && m.round === round)
                    .map(matchCard)}
                </View>
              ))}
          </View>
        </ScrollView>
      )}
      {tab === "players" && (
        <>
          {["goals", "assists", "matches_played", "clean_sheets"].map(
            (metric) => (
              <View key={metric} style={s.card}>
                <Text style={s.h2}>{pretty(metric)}</Text>
                {[...state.statistics]
                  .sort(
                    (a, b) => Number(b[metric] || 0) - Number(a[metric] || 0),
                  )
                  .map((r, i) => (
                    <Text key={r.player_id || i} style={s.body}>
                      {i + 1}.{" "}
                      {r.name ||
                        state.players.find((p) => p.id === r.player_id)
                          ?.name}{" "}
                      · {r[metric] || 0}
                      {metric === "matches_played"
                        ? ` · W ${r.wins || 0} L ${r.losses || 0} · YC ${r.yellow_cards || 0} RC ${r.red_cards || 0}`
                        : ""}
                    </Text>
                  ))}
              </View>
            ),
          )}
          <Text style={s.h2}>Awards</Text>
          {state.awards.map((a) => (
            <Text key={a.id} style={s.body}>
              🏅 {a.label || pretty(a.kind)} ·{" "}
              {a.player_id
                ? state.players.find((p) => p.id === a.player_id)?.name
                : name(a.team_id)}
            </Text>
          ))}
        </>
      )}
      {tab === "teams" &&
        state.teams.map((t) => (
          <View key={t.id} style={s.card}>
            <TeamBadge size={48} team={t} />
            <Text style={s.muted}>
              {t.confirmed
                ? "✓ Confirmed"
                : "Awaiting participation confirmation"}
              {t.withdrawn ? " · Withdrawn" : ""} ·{" "}
              {t.group_key ? `Group ${t.group_key}` : ""}
            </Text>
            {players(t.id).map((player) => (
              <Text key={player.id} style={s.body}>
                {player.name} · {player.role || "Player"}{" "}
                {player.is_substitute ? "· substitute" : ""}
              </Text>
            ))}
            {(p.organizer || t.captain_id === user?.id) && (
              <>
                <Button
                  secondary
                  disabled={busy || t.confirmed}
                  title="Confirm participation"
                  onPress={() =>
                    void command("confirm_team", { team_id: t.id })
                  }
                />
                <Button
                  secondary
                  title="Manage roster"
                  onPress={() => {
                    Team(t.id);
                    void getAllPlayers()
                      .then(BP)
                      .catch((e) => E(message(e)));
                    T("roster");
                  }}
                />
              </>
            )}
          </View>
        ))}
      {tab === "roster" && (
        <>
          <Text style={s.h2}>{name(team)} roster</Text>
          <Text style={s.muted}>
            Roster changes preserve saved match history. Active championships
            require an organizer exception.
          </Text>
          {value("unlock_reason", "Reason for roster exception")}
          <Select
            label="Add existing player"
            value={rosterPlayer}
            options={[
              { value: "", label: "Choose" },
              ...basePlayers
                .filter(
                  (b) =>
                    !state.players.some(
                      (p) => p.member_id === b.id && p.active !== false,
                    ),
                )
                .map((b) => ({ value: b.id, label: b.name })),
            ]}
            onChange={RP}
          />
          <Button
            title="Add player"
            disabled={busy || !rosterPlayer}
            onPress={() =>
              void command("set_roster", {
                team_id: team,
                unlock_reason: form.unlock_reason,
                players: [
                  ...players(team).map((p) => ({
                    id: p.id,
                    member_id: p.member_id,
                    name: p.name,
                    role: p.role,
                    is_substitute: p.is_substitute,
                  })),
                  { member_id: rosterPlayer },
                ],
              })
            }
          />
          {players(team).map((player) => (
            <View key={player.id} style={s.card}>
              <Text style={s.body}>{player.name}</Text>
              <Button
                secondary
                title={
                  player.is_substitute ? "Make starter" : "Make substitute"
                }
                disabled={busy}
                onPress={() =>
                  void command("set_roster", {
                    team_id: team,
                    unlock_reason: form.unlock_reason,
                    players: players(team).map((p) => ({
                      id: p.id,
                      member_id: p.member_id,
                      name: p.name,
                      role: p.role,
                      is_substitute:
                        p.id === player.id ? !p.is_substitute : p.is_substitute,
                    })),
                  })
                }
              />
              <Button
                secondary
                title="Remove from active roster"
                disabled={busy}
                onPress={() =>
                  void command("set_roster", {
                    team_id: team,
                    unlock_reason: form.unlock_reason,
                    players: players(team)
                      .filter((p) => p.id !== player.id)
                      .map((p) => ({
                        id: p.id,
                        member_id: p.member_id,
                        name: p.name,
                        role: p.role,
                        is_substitute: p.is_substitute,
                      })),
                  })
                }
              />
            </View>
          ))}
        </>
      )}
      {tab === "history" && (
        <>
          <Text style={s.h2}>Rivalry history</Text>
          {!Array.isArray(state.rivalry) &&
            state.rivalry?.teams?.map((t: any) => (
              <View key={t.roster_id || t.id} style={s.card}>
                <Text style={s.h2}>{t.name}</Text>
                <Text style={s.body}>
                  {t.titles || 0} titles · {t.matches || 0} matches ·{" "}
                  {t.wins || 0} wins · {t.draws || 0} draws · {t.goals || 0}{" "}
                  goals
                </Text>
              </View>
            ))}
          {(Array.isArray(state.rivalry)
            ? state.rivalry
            : state.rivalry?.championships || []
          ).map((r: any) => (
            <View key={r.id} style={s.card}>
              <Text style={s.h2}>{r.name}</Text>
              <Text style={s.body}>
                {pretty(r.status)} · {pretty(r.format)}{" "}
                {r.winner_name ? `· 🏆 ${r.winner_name}` : ""}
              </Text>
              <Text style={s.muted}>
                {r.start_at ? new Date(r.start_at).toLocaleDateString() : ""}
              </Text>
              <Button
                secondary
                title="Open past championship"
                onPress={() => nav.push("Championship", { id: r.id })}
              />
            </View>
          ))}
          <Text style={s.h2}>Activity</Text>
          {state.activity.map((a) => (
            <View key={a.id} style={s.card}>
              <Text style={s.body}>{pretty(a.action)}</Text>
              <Text style={s.muted}>
                {new Date(a.created_at).toLocaleString()} ·{" "}
                {JSON.stringify(a.details)}
              </Text>
            </View>
          ))}
        </>
      )}
      {tab === "live" && m && (
        <>
          <View style={s.card}>
            <Text style={s.eyebrow}>
              {liveStatuses.includes(m.status) ? "● LIVE · " : ""}
              {pretty(m.status)}
            </Text>
            <View style={s.between}>
              <TeamBadge
                size={48}
                team={state.teams.find((t) => t.id === m.home_team_id)}
              />
              <TeamBadge
                size={48}
                team={state.teams.find((t) => t.id === m.away_team_id)}
              />
            </View>
            <Text style={[s.h1, { fontSize: 64, textAlign: "center" }]}>
              {m.home_score} – {m.away_score}
            </Text>
            <Text style={[s.h1, { fontVariant: ["tabular-nums"] }]}>
              {Math.floor(elapsed(m, tick, offset) / 60)}:
              {String(elapsed(m, tick, offset) % 60).padStart(2, "0")}
            </Text>
            {m.home_penalties != null && (
              <Text style={s.body}>
                Penalties {m.home_penalties} – {m.away_penalties}
              </Text>
            )}
          </View>
          {canScore && (
            <>
              <View style={s.row}>
                {[
                  ["scheduled", "start_match", "Start match"],
                  ["postponed", "start_match", "Start match"],
                  ["first_half", "pause_match", "Pause"],
                  ["second_half", "pause_match", "Pause"],
                  ["extra_time", "pause_match", "Pause"],
                  ["paused", "resume_match", "Resume"],
                  ["first_half", "halftime", "Halftime"],
                  ["halftime", "second_half", "Start second half"],
                  ["second_half", "extra_time", "Extra time"],
                  ["extra_time", "penalties", "Penalties"],
                  ["second_half", "penalties", "Penalties"],
                ]
                  .filter(([status]) => m.status === status)
                  .map(([_, action, label]) => (
                    <Button
                      key={action}
                      title={label}
                      disabled={busy || !!pending}
                      onPress={() =>
                        void command(action, {
                          match_id: m.id,
                          expected_version: m.version,
                        })
                      }
                    />
                  ))}
              </View>
              {(liveStatuses.includes(m.status) || (p.organizer && m.status === "completed")) && (
                <>
                  <View style={s.row}>
                    {[m.home_team_id, m.away_team_id].map((id) => (
                      <Button
                        key={id}
                        title={`+ ${m.status === "penalties" ? "Penalty" : "Goal"} ${name(id)}`}
                        disabled={busy || !!pending}
                        onPress={() => {
                          Team(id);
                          Player("");
                          Assist("");
                          F({});
                          K(
                            m.status === "penalties"
                              ? "penalty_scored"
                              : "goal",
                          );
                          T("event");
                        }}
                      />
                    ))}
                  </View>
                  <Button
                    secondary
                    title={m.status === "completed" ? "Add missed match event" : "Add card, penalty or substitution"}
                    disabled={busy}
                    onPress={() => {
                      Team(m.home_team_id);
                      Player("");
                      Assist("");
                      F({});
                      K("yellow_card");
                      T("event");
                    }}
                  />
                  {liveStatuses.includes(m.status) && (<>
                  {value(
                    "home_penalties",
                    "Home shootout goals (if applicable)",
                  )}
                  {value(
                    "away_penalties",
                    "Away shootout goals (if applicable)",
                  )}
                  <Button
                    title="End match"
                    disabled={busy || !!pending}
                    onPress={() =>
                      Alert.alert(
                        "Confirm final score",
                        `${name(m.home_team_id)} ${m.home_score} – ${m.away_score} ${name(m.away_team_id)}. Required ties must be resolved with extra time or penalties.`,
                        [
                          { text: "Keep playing", style: "cancel" },
                          {
                            text: "Save official result",
                            onPress: () =>
                              void command("end_match", {
                                match_id: m.id,
                                confirm: true,
                                expected_version: m.version,
                                ...(form.home_penalties !== undefined &&
                                form.home_penalties !== ""
                                  ? {
                                      home_penalties: Number(
                                        form.home_penalties,
                                      ),
                                      away_penalties: Number(
                                        form.away_penalties,
                                      ),
                                    }
                                  : {}),
                              }),
                          },
                        ],
                      )
                    }
                  />
                  </>)}
                </>
              )}
              {p.organizer && (
                <>
                  <Button
                    secondary
                    title="Correct result / clock / schedule"
                    onPress={() => {
                      F({
                        home_score: m.home_score,
                        away_score: m.away_score,
                        kickoff_at: m.kickoff_at || "",
                        field: m.field || "",
                        seconds: elapsed(m, tick, offset),
                      });
                      T("correction");
                    }}
                  />
                </>
              )}
            </>
          )}
          <Text style={s.h2}>Match timeline</Text>
          {matchEvents.length === 0 && (
            <Text style={s.muted}>Events appear here as they are saved.</Text>
          )}
          {matchEvents.map((e) => (
            <View key={e.id} style={s.card}>
              <Text style={s.body}>
                {Math.floor(e.elapsed_seconds / 60)}′ · {pretty(e.kind)} ·{" "}
                {state.players.find((p) => p.id === e.player_id)?.name ||
                  name(e.team_id)}
              </Text>
              {e.assist_player_id && (
                <Text style={s.muted}>
                  Assist:{" "}
                  {state.players.find((p) => p.id === e.assist_player_id)?.name}
                </Text>
              )}
              {["goal","own_goal","assist","yellow_card","red_card","substitution","penalty_awarded","penalty_scored","penalty_missed"].includes(e.kind) && (p.organizer || (canScore && liveStatuses.includes(m.status))) && (
                <View style={s.row}>
                  <Button
                    secondary
                    title="Edit event"
                    disabled={busy}
                    onPress={() => {
                      F({
                        event_id: e.id,
                        event_version: e.version,
                        event_data:e.data,
                        elapsed_seconds: e.elapsed_seconds,
                        reason: "",
                      });
                      K(e.kind);
                      Team(
                        e.kind === "own_goal"
                          ? e.team_id === m.home_team_id
                            ? m.away_team_id
                            : m.home_team_id
                          : e.team_id || "",
                      );
                      Player(e.player_id || "");
                      Assist((e.kind==="substitution"?e.related_player_id:e.assist_player_id) || "");
                      T("event");
                    }}
                  />
                  <Button
                    secondary
                    title="Delete event"
                    disabled={busy}
                    onPress={() =>
                      Alert.alert(
                        "Delete incorrect event?",
                        "The saved score and player statistics will be recalculated. Later rounds already played may prevent a correction.",
                        [
                          { text: "Cancel", style: "cancel" },
                          {
                            text: "Delete",
                            style: "destructive",
                            onPress: () =>
                              void command("delete_event", {
                                event_id: e.id,
                                expected_version: e.version,
                                reason: "Incorrect event removed by organizer",
                              }),
                          },
                        ],
                      )
                    }
                  />
                </View>
              )}
            </View>
          ))}
        </>
      )}
      {tab === "event" && m && canScore && (
        <>
          <Text style={s.h2}>
            {form.event_id ? "Correct event" : "Record match event"}
          </Text>
          <Select
            label="Event"
            value={eventKind}
            options={[
              "goal",
              "own_goal",
              "assist",
              "yellow_card",
              "red_card",
              "substitution",
              "penalty_awarded",
              "penalty_scored",
              "penalty_missed",
            ].map((value) => ({ value, label: pretty(value) }))}
            onChange={K}
          />
          <Select
            label="Team"
            value={team}
            options={[m.home_team_id, m.away_team_id].map((value) => ({
              value,
              label: name(value),
            }))}
            onChange={(v) => {
              Team(v);
              Player("");
              Assist("");
            }}
          />
          <Text style={s.muted}>
            {eventKind === "own_goal"
              ? "Select the player’s own team. The opposing side receives the goal."
              : "The scorer is optional. You can save a team goal immediately."}
          </Text>
          <Select
            label="Player (optional)"
            value={player}
            options={[
              { value: "", label: "No player recorded" },
              ...players(team).map((p) => ({ value: p.id, label: p.name })),
            ]}
            onChange={Player}
          />
          <Select
            label={
              eventKind === "substitution"
                ? "Player coming on"
                : "Assist (optional)"
            }
            value={assist}
            options={[
              { value: "", label: "None" },
              ...players(team)
                .filter((p) => p.id !== player)
                .map((p) => ({ value: p.id, label: p.name })),
            ]}
            onChange={Assist}
          />
          {form.event_id && value("elapsed_seconds", "Event time in seconds")}
          {value("reason", "Correction note (optional)")}
          <Button
            title="Save event"
            busy={busy}
            disabled={!!pending}
            onPress={() => {
              void command(form.event_id ? "edit_event" : "record_event", {
                ...(form.event_id
                  ? {
                      event_id: form.event_id,
                      expected_version: form.event_version,
                      elapsed_seconds: Number(form.elapsed_seconds),
                      reason: form.reason,
                    }
                  : { match_id: m.id }),
                kind: eventKind,
                team_id:
                  eventKind === "own_goal"
                    ? team === m.home_team_id
                      ? m.away_team_id
                      : m.home_team_id
                    : team,
                player_id: player || null,
                ...(eventKind === "substitution"
                  ? { related_player_id: assist || null }
                  : { assist_player_id: assist || null }),
                data: {...(form.event_data||{}),shootout:form.event_id?!!form.event_data?.shootout:m.status === "penalties"},
              }).then((saved) => {
                if (saved) {
                  T("live");
                  F({});
                }
              });
            }}
          />
          <Button
            secondary
            title="Back to match"
            onPress={() => {
              T("live");
              F({});
            }}
          />
        </>
      )}
      {tab === "correction" && m && p.organizer && (
        <>
          <Text style={s.h2}>Match management</Text>
          {value("reason", "Required reason")}
          {value("home_score", "Home score")}
          {value("away_score", "Away score")}
          {value("home_penalties", "Home penalties (optional)")}
          {value("away_penalties", "Away penalties (optional)")}
          <Button
            title="Save corrected result"
            disabled={busy || !form.reason}
            onPress={() =>
              void command("correct_result", {
                match_id: m.id,
                home_score: Number(form.home_score),
                away_score: Number(form.away_score),
                ...(form.home_penalties !== undefined &&
                form.home_penalties !== ""
                  ? {
                      home_penalties: Number(form.home_penalties),
                      away_penalties: Number(form.away_penalties),
                    }
                  : {}),
                reason: form.reason,
                expected_version: m.version,
              })
            }
          />
          {value("seconds", "Clock elapsed seconds")}
          <Button
            secondary
            title="Correct clock"
            disabled={busy}
            onPress={() =>
              void command("correct_clock", {
                match_id: m.id,
                seconds: Number(form.seconds),
                expected_version: m.version,
              })
            }
          />
          {value("kickoff_at", "New kickoff (YYYY-MM-DDTHH:mm)")}
          {value("field", "Field")}
          <Button
            secondary
            title="Reschedule"
            disabled={busy}
            onPress={() => {
              try {
                void command("schedule_match", {
                  match_id: m.id,
                  kickoff_at: form.kickoff_at
                    ? new Date(form.kickoff_at).toISOString()
                    : null,
                  field: form.field,
                  reason: form.reason,
                  expected_version: m.version,
                });
              } catch (e) {
                E(message(e));
              }
            }}
          />
          <Button
            secondary
            title="Postpone match"
            disabled={busy || !form.reason}
            onPress={() =>
              void command("postpone_match", {
                match_id: m.id,
                reason: form.reason,
                expected_version: m.version,
              })
            }
          />
          <Button
            secondary
            title="Cancel match"
            disabled={busy || !form.reason}
            onPress={() =>
              Alert.alert(
                "Cancel this match?",
                "This action is recorded in the activity history.",
                [
                  { text: "Keep match", style: "cancel" },
                  {
                    text: "Cancel match",
                    style: "destructive",
                    onPress: () =>
                      void command("cancel_match", {
                        match_id: m.id,
                        reason: form.reason,
                        expected_version: m.version,
                      }),
                  },
                ],
              )
            }
          />
          <Select
            label="Forfeiting team"
            value={team}
            options={[m.home_team_id, m.away_team_id].map((value) => ({
              value,
              label: name(value),
            }))}
            onChange={Team}
          />
          <Button
            secondary
            title="Record forfeit"
            disabled={busy || !team || !form.reason}
            onPress={() =>
              void command("forfeit", {
                match_id: m.id,
                forfeit_team_id: team,
                reason: form.reason,
                expected_version: m.version,
              })
            }
          />
        </>
      )}
      {tab === "manage" && p.organizer && (
        <>
          <Text style={s.h2}>Organize championship</Text>
          <Select
            label="Manage"
            value={manageSection}
            options={[
              { value: "invitations", label: "Invitations" },
              { value: "people", label: "People & permissions" },
              { value: "fixtures", label: "Custom fixtures" },
              { value: "settings", label: "Settings & awards" },
              { value: "actions", label: "Organizer actions" },
            ]}
            onChange={ManageSection}
          />
          {c.status === "draft" && (
            <>
              <Button
                secondary
                title="Continue editing draft"
                onPress={() => nav.navigate("ChampionshipWizard", { id: c.id })}
              />
              <Text style={s.muted}>
                Publishing generates the schedule. Public championships show
                player names, logos and scores. Contacts stay private.
              </Text>
              <Button
                title="Publish championship"
                busy={busy}
                onPress={() => void command("publish")}
              />
            </>
          )}
          {manageSection === "invitations" && (
            <View style={s.card}>
              <Text style={s.h2}>Invitation</Text>
              {value("email", "Email (optional)")}
              <Select
                label="Role"
                value={form.role || "spectator"}
                options={["spectator", "player", "captain", "scorekeeper"].map(
                  (value) => ({ value, label: pretty(value) }),
                )}
                onChange={(role) => F({ ...form, role })}
              />
              <Select
                label="Team (optional)"
                value={team}
                options={[
                  { value: "", label: "No team" },
                  ...state.teams.map((t) => ({ value: t.id, label: t.name })),
                ]}
                onChange={Team}
              />
              {value("use_limit", "Maximum uses", "1")}
              {value("expires_at", "Expires (optional date/time)")}
              <Button
                title="Create join code"
                disabled={busy}
                onPress={() =>
                  void command("invite", {
                    email: form.email || null,
                    role: form.role || "spectator",
                    team_id: team || null,
                    use_limit: Number(form.use_limit || 1),
                    ...(form.expires_at
                      ? { expires_at: new Date(form.expires_at).toISOString() }
                      : {}),
                  })
                }
              />
              {state.invitations.map((i) => (
                <View key={i.id}>
                  <Text selectable style={s.body}>
                    {pretty(i.role)} · {i.code} · {i.status} · {i.use_count}/
                    {i.use_limit}
                  </Text>
                  <Button
                    secondary
                    title="Share invitation"
                    onPress={() =>
                      void Share.share({
                        message: `Join ${c.name} in RosterzX with code ${i.code}\nrosterx://join/${i.code}`,
                      })
                    }
                  />
                </View>
              ))}
            </View>
          )}
          {manageSection === "people" && (
            <View style={s.card}>
              <Text style={s.h2}>People & permissions</Text>
              {value("email", "Email address")}
              <Select
                label="Role"
                value={form.role || "spectator"}
                options={["spectator", "player", "captain", "scorekeeper"].map(
                  (value) => ({ value, label: pretty(value) }),
                )}
                onChange={(role) => F({ ...form, role })}
              />
              <Select
                label="Their team"
                value={team}
                options={[
                  { value: "", label: "No team" },
                  ...state.teams.map((t) => ({ value: t.id, label: t.name })),
                ]}
                onChange={Team}
              />
              {form.role === "captain" && (
                <Toggle
                  label="Allow this captain to keep score for their team's matches"
                  value={!!form.can_score}
                  onChange={(v) => F({ ...form, can_score: v })}
                />
              )}
              {value("user_id", "Account ID (or use email above)")}
              <Button
                secondary
                title="Grant selected role"
                disabled={busy || !(form.user_id || form.email)}
                onPress={() =>
                  void command("grant_role", {
                    user_id: form.user_id || null,
                    email: form.email || null,
                    role: form.role || "spectator",
                    team_id: team || null,
                    can_score: form.role === "scorekeeper" || !!form.can_score,
                  })
                }
              />
              {state.members.map((member) => (
                <Text key={member.user_id} style={s.body}>
                  {member.user_id} · {pretty(member.role)}{" "}
                  {member.can_score ? "· Can score" : ""}
                </Text>
              ))}
            </View>
          )}
          {manageSection === "fixtures" && (
            <View style={s.card}>
              <Text style={s.h2}>Custom fixture</Text>
              <Select
                label="Home team"
                value={form.home_team_id || ""}
                options={state.teams.map((t) => ({
                  value: t.id,
                  label: t.name,
                }))}
                onChange={(v) => F({ ...form, home_team_id: v })}
              />
              <Select
                label="Away team"
                value={form.away_team_id || ""}
                options={state.teams
                  .filter((t) => t.id !== form.home_team_id)
                  .map((t) => ({ value: t.id, label: t.name }))}
                onChange={(v) => F({ ...form, away_team_id: v })}
              />
              {value("kickoff_at", "Kickoff (YYYY-MM-DDTHH:mm)")}
              {value("field", "Field")}
              {value("round", "Round", "1")}
              <Button
                title="Add fixture"
                disabled={busy || !form.home_team_id || !form.away_team_id}
                onPress={() => {
                  try {
                    void command("add_fixture", {
                      home_team_id: form.home_team_id,
                      away_team_id: form.away_team_id,
                      kickoff_at: form.kickoff_at
                        ? new Date(form.kickoff_at).toISOString()
                        : null,
                      field: form.field,
                      round: Number(form.round || 1),
                    });
                  } catch (e) {
                    E(message(e));
                  }
                }}
              />
            </View>
          )}
          {manageSection === "settings" && (
            <View style={s.card}>
              <Text style={s.h2}>Settings & awards</Text>
              {value("name", "Championship name", c.name)}
              {value("description", "Description", c.description || "")}
              {value("location", "Location", c.location || "")}
              <Select
                label="Privacy"
                value={form.privacy ?? c.privacy}
                options={[
                  { value: "private", label: "Private" },
                  { value: "public", label: "Public" },
                ]}
                onChange={(privacy) => F({ ...form, privacy })}
              />
              {c.status === "draft" && (
                <Button
                  secondary
                  title={
                    form.edit_rules ? "Hide match rules" : "Edit match rules"
                  }
                  onPress={() => F({ ...form, edit_rules: !form.edit_rules })}
                />
              )}
              {c.status !== "draft" && (
                <Text style={s.muted}>
                  Published match rules are locked to preserve official results.
                </Text>
              )}
              {c.status === "draft" && form.edit_rules && (
                <>
                  {[
                    "duration_minutes",
                    "halves",
                    "halftime_minutes",
                    "forfeit_score",
                  ].map((k) => (
                    <NumberField
                      key={k}
                      label={pretty(k)}
                      value={(form.rules || c.rules)[k]}
                      onChange={(v) =>
                        F({
                          ...form,
                          rules: { ...(form.rules || c.rules), [k]: v },
                        })
                      }
                    />
                  ))}
                  {[
                    "draws_allowed",
                    "extra_time",
                    "penalties",
                    "substitutions",
                    "cards",
                    "goals",
                    "assists",
                    "clean_sheets",
                  ].map((k) => (
                    <Toggle
                      key={k}
                      label={pretty(k)}
                      value={!!(form.rules || c.rules)[k]}
                      onChange={(v) =>
                        F({
                          ...form,
                          rules: { ...(form.rules || c.rules), [k]: v },
                        })
                      }
                    />
                  ))}
                </>
              )}
              <Button
                secondary
                title="Save settings"
                disabled={busy}
                onPress={() =>
                  void command("update_settings", {
                    name: form.name ?? c.name,
                    description: form.description ?? c.description,
                    location: form.location ?? c.location,
                    privacy: form.privacy ?? c.privacy,
                    ...(c.status === "draft"
                      ? { rules: form.rules ?? c.rules }
                      : {}),
                  })
                }
              />
              <Select
                label="Team"
                value={team}
                options={state.teams.map((t) => ({
                  value: t.id,
                  label: t.name,
                }))}
                onChange={Team}
              />
              {value("rank", "Tiebreak rank")}
              <Button
                secondary
                title="Resolve tied position"
                disabled={busy || !team || !form.rank}
                onPress={() =>
                  void command("set_tie_break", {
                    team_id: team,
                    rank: Number(form.rank),
                  })
                }
              />
              <Select
                label="Award"
                value={form.award || "mvp"}
                options={[
                  "champion",
                  "runner_up",
                  "third_place",
                  "golden_boot",
                  "top_assists",
                  "best_goalkeeper",
                  "mvp",
                ].map((value) => ({ value, label: pretty(value) }))}
                onChange={(v) => F({ ...form, award: v })}
              />
              {value("award_label", "Award label")}
              <Select
                label="Award player (optional)"
                value={player}
                options={[
                  { value: "", label: "Team award" },
                  ...state.players.map((p) => ({ value: p.id, label: p.name })),
                ]}
                onChange={Player}
              />
              <Button
                secondary
                title="Save award"
                disabled={busy || (!team && !player)}
                onPress={() =>
                  void command("award", {
                    kind: form.award || "mvp",
                    label: form.award_label || pretty(form.award || "mvp"),
                    team_id: team || null,
                    player_id: player || null,
                  })
                }
              />
            </View>
          )}
          {manageSection === "actions" && (
            <View style={s.card}>
              <Text style={s.h2}>Organizer actions</Text>
              <Select
                label="Team"
                value={team}
                options={state.teams.map((t) => ({
                  value: t.id,
                  label: t.name,
                }))}
                onChange={Team}
              />
              {value("reason", "Reason")}
              <Button
                secondary
                title="Withdraw selected team"
                disabled={busy || !team || !form.reason}
                onPress={() =>
                  Alert.alert(
                    "Withdraw team?",
                    `${name(team)} retains past results. Upcoming fixtures become forfeits.`,
                    [
                      { text: "Keep team", style: "cancel" },
                      {
                        text: "Withdraw",
                        style: "destructive",
                        onPress: () =>
                          void command("withdraw_team", {
                            team_id: team,
                            reason: form.reason,
                          }),
                      },
                    ],
                  )
                }
              />
              <Select
                label="New organizer"
                value={form.transfer || ""}
                options={state.members
                  .filter(
                    (m) => m.user_id !== user?.id && m.status === "active",
                  )
                  .map((m) => ({
                    value: m.user_id,
                    label: `${m.user_id} · ${m.role}`,
                  }))}
                onChange={(v) => F({ ...form, transfer: v })}
              />
              <Button
                secondary
                title="Transfer organizer role"
                disabled={busy || !form.transfer}
                onPress={() =>
                  Alert.alert(
                    "Transfer organizer role?",
                    "The selected member will manage this championship.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Transfer",
                        onPress: () =>
                          void command("transfer_organizer", {
                            user_id: form.transfer,
                          }),
                      },
                    ],
                  )
                }
              />
              <Button
                secondary
                title="Cancel championship"
                disabled={busy || !form.reason}
                onPress={() =>
                  Alert.alert(
                    "Cancel championship?",
                    "Saved records and history are retained.",
                    [
                      { text: "Keep playing", style: "cancel" },
                      {
                        text: "Cancel championship",
                        style: "destructive",
                        onPress: () =>
                          void command("cancel_championship", {
                            reason: form.reason,
                          }),
                      },
                    ],
                  )
                }
              />
            </View>
          )}
        </>
      )}
    </Page>
  );
}
