import { balanceSharedRoster } from "../../lib/rosterSharing";
import { useI18n } from "../../lib/i18n";
import React, { useEffect, useState, useRef } from "react";
import { Text, View, Modal, ScrollView, Share, TextInput } from "react-native";
import { GameTimePicker } from "../../components/GameTimePicker";
import { useNavigation, useRoute } from "@react-navigation/native";
import {
  Button,
  Field,
  Page,
  useChampionshipStyles,
  ErrorMessage,
  message,
} from "./ui";
import {
  getRosters,
  getAllPlayers,
  uploadPhoto,
  createRoster,
  savePlayer,
} from "../../lib/data";
import { championshipSidesFromRoster } from "../../lib/match";
import { choosePhoto } from "../../lib/photos";
import { useAuth } from "../../lib/auth";
import {
  createChampionship,
  championshipState,
  championshipCommand,
  requestId,
  Row,
} from "../../lib/championships";
import { DateTimeField, Select, Toggle, NumberField, pretty } from "./parts";
const formats = [
  "league",
  "knockout",
  "groups",
  "single_final",
  "two_leg",
  "best_of",
  "rivalry",
  "custom",
];
export function ChampionshipWizard() {
  const { t: tr } = useI18n();
  const s = useChampionshipStyles();
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const teamNameRefs = useRef<Record<number, React.ElementRef<typeof TextInput> | null>>({});
  const teamOffsets = useRef<Record<number, number>>({});
  const [invalidTeam, setInvalidTeam] = useState(0);
  const [invalidStep, setInvalidStep] = useState<number | null>(null);
  const route = useRoute<any>(),
    creationPayload = useRef<any>(null);
  const nav = useNavigation<any>(),
    { user } = useAuth();
  const [step, S] = useState(0),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [rosters, R] = useState<Row[]>([]),
    [players, P] = useState<any[]>([]),
    [teams, T] = useState<any[]>([]),
    [draft, D] = useState<string>(),
    [preview, Preview] = useState<Row[]>([]),
    [teamCount, Count] = useState(2),
    [rid] = useState(requestId);
  useEffect(() => {
    if (invalidStep === null) return;
    const timer = setTimeout(() => { scrollRef.current?.scrollTo({ y: invalidStep === 2 ? teamOffsets.current[invalidTeam] || 0 : 0, animated: true }); if (invalidStep === 2) teamNameRefs.current[invalidTeam]?.focus(); }, 100);
    return () => clearTimeout(timer);
  }, [step, invalidStep, invalidTeam, error]);
  const [base, F] = useState<any>({
    name: "",
    description: "",
    privacy: "private",
    format: "league",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    location: "",
    start_at: "",
    end_at: "",
    entry_fee: 0,
    prize: "",
    logo_path: null,
  });
  const [rules, U] = useState<any>({
    duration_minutes: 40,
    halves: 2,
    halftime_minutes: 5,
    draws_allowed: true,
    extra_time: false,
    penalties: true,
    substitutions: true,
    cards: true,
    goals: true,
    assists: true,
    clean_sheets: true,
    points: { win: 3, draw: 1, loss: 0 },
    tiebreakers: ["points", "goal_difference", "goals_for", "head_to_head"],
    forfeit_score: 3,
  });
  const [settings, V] = useState<any>({
    meetings: 1,
    best_of: 3,
    games: 5,
    group_count: 2,
    qualifiers: 2,
    third_place: false,
    away_goals: false,
    team_size: 5,
    roster_locked: true,
    schedule: {
      start_at: "",
      slot_minutes: 60,
      rest_minutes: 20,
      fields: ["Main field"],
      weekdays: [0, 6],
      daily_start: "09:00",
      daily_end: "21:00",
      recurrence_days: 7,
    },
  });
  const [newKind, NewKind] = useState(""),
    [newName, NewName] = useState(""),
    [newEmail, NewEmail] = useState(""),
    [newRole, NewRole] = useState("player");
  const [target, Target] = useState(""),
    [rosterChoice, RC] = useState(""),
    [playerChoice, PC] = useState(""),
    [advanced, A] = useState(false);
  useEffect(() => {
    if (route.params?.id)
      void championshipState(route.params.id)
        .then((result) => {
          if (result.championship.status !== "draft")
            throw Error("Only drafts can be edited here.");
          D(result.championship.id);
          F(result.championship);
          U(result.championship.rules);
          V(result.championship.settings);
          Count(result.teams.length);
          T(
            result.teams.map((t) => ({
              ...t,
              players: result.players.filter((p) => p.team_id === t.id),
            })),
          );
        })
        .catch((e) => E(message(e)));
  }, [route.params?.id]);
  useEffect(() => {
    Promise.all([getRosters(user!.id), getAllPlayers(undefined, true)])
      .then(([r, p]) => {
        R(r);
        P(p);
        if(r.length===1) RC(r[0].id);
      })
      .catch((e) => E(message(e)));
  }, []);
  const field = (key: string, label: string) =>
    ["start_at", "end_at"].includes(key) ? (
      <DateTimeField
        key={key}
        label={label}
        value={base[key]}
        onChange={(v) => F({ ...base, [key]: v })}
      />
    ) : (
      <Field
        key={key}
        label={label}
        value={String(base[key] ?? "")}
        onChangeText={(v) => F({ ...base, [key]: v })}
      />
    );
  function addTeam(roster?: Row) {
    const row = {
      name: roster?.name || `Team ${teams.length + 1}`,
      color: ["#e55335", "#4b88ee", "#55b977"][teams.length % 3],
      roster_id: roster?.id || null,
      logo_path: roster?.logo_path,
      confirmed: false,
      captain_id: null,
      players: roster
        ? players
            .filter(
              (p) =>
                p.teamId === roster.id &&
                !teams.some((t) =>
                  t.players.some((x: any) => x.member_id === p.id),
                ),
            )
            .map((p) => ({
              member_id: p.id,
              name: p.name,
              role: p.role,
              is_substitute: false,
            }))
        : [],
    };
    const empty = roster ? teams.findIndex(t=>!t.roster_id && !t.players.length) : -1;
    if(empty>=0){T(teams.map((team,index)=>index===empty?row:team));Target(String(empty));}
    else {T([...teams,row]);Target(String(teams.length));}
  }
  async function splitRoster() {
    try {
      const roster=rosters.find(r=>r.id===rosterChoice);
      if(!roster) throw Error("Choose your player roster first.");
      const pool = players.filter(player => player.teamId === roster.id);
      const sides=championshipSidesFromRoster({id:roster.id,name:roster.name},players);
      if (pool.some(player => player.privateRating)) {
        const groups = await balanceSharedRoster(pool, 2);
        sides.forEach((side, index) => {
          side.players = groups[index].map(player => ({ member_id: player.id, name: player.name, role: player.role, is_substitute: false }));
        });
      }
      T(sides);Count(2);V({...settings,team_size:Math.ceil(sides.reduce((n,t)=>n+t.players.length,0)/2)});
      F({...base,format:["single_final","two_leg","best_of","rivalry"].includes(base.format)?base.format:"single_final"});
      creationPayload.current=null;E("");S(5);
    }catch(e){E(message(e));}
  }
  const rosterQuickStart = draft ? null : <View style={s.card}>
    <Text style={s.h2}>{tr("How do you want to create teams?")}</Text>
    <Text style={s.muted}>{tr("A roster is your player pool. We’ll split its players into balanced Red and Blue teams. You don’t need two separate rosters.")}</Text>
    <Select label={tr("Player roster")} value={rosterChoice} options={[{value:"",label:tr("Choose your roster")},...rosters.map(r=>({value:r.id,label:tr("{value0} · {value1} players", {value0: (r.name), value1: (players.filter(p=>p.teamId===r.id).length)})}))]} onChange={RC}/>
    <Select label={tr("Quick championship format")} value={base.format==="league"?"single_final":base.format} options={[{value:"single_final",label:tr("Single final")},{value:"best_of",label:tr("Best of 3")},{value:"two_leg",label:tr("Two legs")},{value:"rivalry",label:tr("Points rivalry")}]} onChange={format=>F({...base,format})}/>
    <Button title={tr("Auto-create two teams & review")} disabled={!rosterChoice||busy} onPress={splitRoster}/>
    <Button title={tr("Choose teams manually")} secondary disabled={busy} onPress={()=>{if(teams.length<2){T([{name:"Red",color:"#e55335",confirmed:true,players:[]},{name:"Blue",color:"#4b88ee",confirmed:true,players:[]}]);Count(2);}E("");S(2);}}/>
    <Text style={s.muted}>{tr("Automatic uses player ratings to balance the teams. Manual lets you pick each side and its players.")}</Text>
  </View>;
  function updateTeam(index: number, patch: any) {
    T(teams.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  }
  const generatedName = (() => {
    const roster = rosters.find(r => r.id === rosterChoice || (teams.length && teams.every(t => t.roster_id === r.id)));
    if (roster) return `${roster.name} Championship`;
    const names = teams.map(t => t.name.trim()).filter(Boolean);
    return names.length ? `${names.join(" vs ")} Championship` : `Championship ${new Date(base.start_at || Date.now()).toLocaleDateString()}`;
  })();
  const championshipName = base.name.trim() || generatedName;
  function invalid(at: number, text: string): never { setInvalidStep(at); S(at); throw Error(text); }
  const schedulePayload = () => ({
    ...settings.schedule,
    start_at: settings.schedule.start_at || base.start_at || null,
  });
  const captainDraft = teams.some(t => t.captain_email?.trim() || t.captain_id);
  async function save(publish: boolean, share = false) {
    B(true);
    E("");
    try {

      if (!Number.isInteger(teamCount) || teamCount < 2) invalid(0, "Choose at least two teams.");
      if (publish && teams.length < 2) invalid(2, "Add at least two teams.");
      if (teams.some(t => !t.name.trim())) { setInvalidTeam(teams.findIndex(t => !t.name.trim())); invalid(2, "Team name is required for every side."); }
      if ((base.start_at && !Number.isFinite(Date.parse(base.start_at))) || (base.end_at && !Number.isFinite(Date.parse(base.end_at)))) invalid(0, "Choose a valid start and end date.");
      if (
        ["single_final", "two_leg", "best_of", "rivalry"].includes(
          base.format,
        ) &&
        teams.length !== 2
      )
        invalid(2, "This format needs exactly two teams.");
      const payload = {
        ...base,
        name: championshipName,
        start_at: base.start_at ? new Date(base.start_at).toISOString() : null,
        end_at: base.end_at ? new Date(base.end_at).toISOString() : null,
        entry_fee: Number(base.entry_fee) || 0,
        teams,
        rules,
        settings: { ...settings, schedule: schedulePayload() },
        request_id: rid,
      };
      let id = draft;
      if (!id) {
        const result = await createChampionship(
          creationPayload.current || (creationPayload.current = payload),
        );
        id = result.championship.id;
        D(id);
        const syncedTeams = teams.map((t, i) => ({
          ...t,
          id: result.teams[i]?.id,
        }));
        T(syncedTeams);
        if (creationPayload.current !== payload) {
          await championshipCommand(
            id,
            "update_settings",
            { ...payload, teams: undefined, request_id: undefined },
            requestId(),
          );
          await championshipCommand(
            id,
            "set_teams",
            { teams: syncedTeams },
            requestId(),
          );
        }
      } else {
        const current = await championshipState(id);
        if (current.championship.status !== "draft") {
          nav.replace("Championship", { id });
          return;
        }
        await championshipCommand(
          id,
          "update_settings",
          {
            ...base,
            name: championshipName,
            start_at: payload.start_at,
            end_at: payload.end_at,
            rules,
            settings: { ...settings, schedule: schedulePayload() },
          },
          requestId(),
        );
        await championshipCommand(id, "set_teams", { teams }, requestId());
      }
      if (publish)
        await championshipCommand(
          id,
          "publish",
          { schedule: schedulePayload() },
          requestId(),
        );
      if (share) {
        const invited = await championshipCommand(
          id,
          "invite",
          { role: "spectator", use_limit: 100 },
          requestId(),
        );
        const invitation = invited.invitations[invited.invitations.length - 1];
        if (invitation)
          await Share.share({
            message: tr("Join {value0} with code {value1}\nrosterx://join/{value2}", {value0: (championshipName), value1: (invitation.code), value2: (invitation.code)}),
          });
      }
      nav.replace("Championship", { id });
    } catch (e) {
      E(tr("{value0} Your input is preserved; retry saves the same request.", {value0: (message(e))}));
    } finally {
      B(false);
    }
  }
  return (
    <Page scrollRef={scrollRef}>
      <Text style={s.eyebrow}>{tr("STEP ")}{step + 1}{tr(" OF 6")}</Text>
      <Text style={s.h1}>
        {
          [
            "The basics",
            "Choose your format",
            "Teams & players",
            "Match rules",
            "Plan matchdays",
            "Ready to play?",
          ][step]
        }
      </Text>
      {invalidStep !== step && <ErrorMessage error={error} />}
      {invalidStep === step && !error.startsWith("Team name is required") && <ErrorMessage error={error} />}
      {step === 0 && (
        <>
          {rosterQuickStart}
          {field("name", "Championship name")}
          <Text style={s.muted}>{tr("Optional · defaults to ")}{generatedName}</Text>
          <NumberField
            label={tr("Number of teams (required, minimum 2)")}
            value={teamCount}
            onChange={Count}
          />
          {field("description", "Description")}
          {field("start_at", "Starts")}
          {field("end_at", "Ends (optional)")}
          {field("location", "Location")}
          {field("timezone", "Time zone")}
          {field("entry_fee", "Entry fee (informational)")}
          {field("prize", "Prize")}
          <Select
            label={tr("Privacy")}
            value={base.privacy}
            options={["private", "public"].map((value) => ({
              value,
              label: pretty(value),
            }))}
            onChange={(v) => F({ ...base, privacy: v })}
          />
          <Text style={s.muted}>{tr("Organized by ")}{user?.email}</Text>
          <Button
            secondary
            title={
              base.logo_path
                ? tr("Logo selected · change")
                : tr("Choose championship logo")
            }
            onPress={() => {
              void (async () => {
                try {
                  const uri = await choosePhoto();
                  if (uri)
                    F({ ...base, logo_path: await uploadPhoto(user!.id, uri) });
                } catch (e) {
                  E(message(e));
                }
              })();
            }}
          />
        </>
      )}
      {step === 1 && (
        <>
          <Text style={s.body}>
            {teams.length === 2
              ? tr("Two teams? Play a final, two legs or a best-of series.")
              : tr("Choose league, groups or knockout for a tournament of any size.")}
          </Text>
          <Select
            label={tr("Format")}
            value={base.format}
            options={formats.map((value) => ({ value, label: pretty(value) }))}
            onChange={(v) => F({ ...base, format: v })}
          />
          {["league", "groups", "two_leg"].includes(base.format) && (
            <NumberField
              label={tr("Meetings per pair")}
              value={settings.meetings}
              onChange={(n) => V({ ...settings, meetings: n })}
            />
          )}
          {base.format === "best_of" && (
            <NumberField
              label={tr("Best of (odd number of games)")}
              value={settings.best_of}
              onChange={(n) => V({ ...settings, best_of: n })}
            />
          )}
          {base.format === "rivalry" && (
            <NumberField
              label={tr("Recurring games")}
              value={settings.games}
              onChange={(n) => V({ ...settings, games: n })}
            />
          )}
          {base.format === "groups" && (
            <>
              <NumberField
                label={tr("Groups")}
                value={settings.group_count}
                onChange={(n) => V({ ...settings, group_count: n })}
              />
              <NumberField
                label={tr("Qualifiers per group")}
                value={settings.qualifiers}
                onChange={(n) => V({ ...settings, qualifiers: n })}
              />
            </>
          )}
          <Toggle
            label={tr("Third-place game")}
            value={settings.third_place}
            onChange={(v) => V({ ...settings, third_place: v })}
          />
          <Toggle
            label={tr("Away goals tiebreaker")}
            value={settings.away_goals}
            onChange={(v) => V({ ...settings, away_goals: v })}
          />
        </>
      )}
      {step === 2 && (
        <>
          {rosterQuickStart}
          <Text style={s.muted}>
            {teams.length}{tr(" of ")}{teamCount}{tr(" planned teams · Players are reused from your roster.")}</Text>
          {teams.length === 2 && (
            <Button
              secondary
              title={tr("Two teams? Switch to Best of 3")}
              onPress={() => {
                F({ ...base, format: "best_of" });
                V({ ...settings, best_of: 3 });
              }}
            />
          )}
          <NumberField
            label={tr("Players per side")}
            value={settings.team_size}
            onChange={(n) => V({ ...settings, team_size: n })}
          />
          <Select
            label={tr("Existing roster")}
            value={rosterChoice}
            options={[
              { value: "", label: tr("Choose a team") },
              ...rosters
                .filter((r) => !teams.some((t) => t.roster_id === r.id))
                .map((r) => ({ value: r.id, label: r.name })),
            ]}
            onChange={RC}
          />
          <Button
            secondary
            title={tr("Add selected roster")}
            disabled={!rosterChoice}
            onPress={() => {
              addTeam(rosters.find((r) => r.id === rosterChoice));
              RC("");
            }}
          />
          <Button
            secondary
            title={tr("Add championship side")}
            onPress={() => addTeam()}
          />
          <Button
            secondary
            title={tr("Create reusable team")}
            onPress={() => {
              NewName("");
              NewKind("team");
            }}
          />
          <Button
            secondary
            title={tr("Create new player")}
            onPress={() => {
              NewName("");
              NewEmail("");
              NewKind("player");
            }}
          />
          {teams.map((t, i) => (
            <View key={i} style={s.card} onLayout={event => { teamOffsets.current[i] = event.nativeEvent.layout.y; }}>
              <Field
                label={tr("Team name (required)")}
                inputRef={input => { teamNameRefs.current[i] = input; }}
                value={t.name}
                onChangeText={(name) => updateTeam(i, { name })}
              />
              {invalidStep === 2 && invalidTeam === i && error.startsWith("Team name is required") && <ErrorMessage error={error} />}
              <Field
                label={tr("Team color (#hex)")}
                value={t.color}
                onChangeText={(color) => updateTeam(i, { color })}
              />
              <Select
                label={tr("Captain player pool")}
                value={t.roster_id || ""}
                options={[
                  { value: "", label: tr("Choose a roster") },
                  ...rosters.map(roster => ({ value: roster.id, label: roster.name })),
                ]}
                onChange={roster_id => updateTeam(i, { roster_id: roster_id || null })}
              />
              <Field
                label={tr("Captain email (optional)")}
                value={t.captain_email || ""}
                autoCapitalize="none"
                keyboardType="email-address"
                onChangeText={(captain_email) =>
                  updateTeam(i, { captain_email })
                }
              />
              <Button
                secondary
                title={t.logo_path ? tr("Change team logo") : tr("Choose team logo")}
                onPress={() => {
                  void (async () => {
                    try {
                      const uri = await choosePhoto();
                      if (uri)
                        updateTeam(i, {
                          logo_path: await uploadPhoto(user!.id, uri),
                        });
                    } catch (e) {
                      E(message(e));
                    }
                  })();
                }}
              />
              <Toggle
                label={tr("Participation confirmed")}
                value={t.confirmed}
                onChange={(confirmed) => updateTeam(i, { confirmed })}
              />
              {t.players.map((p: any) => (
                <View key={p.member_id}>
                  <Text style={s.body}>{p.name}</Text>
                  <Toggle
                    label={tr("Substitute")}
                    value={p.is_substitute}
                    onChange={(v) =>
                      updateTeam(i, {
                        players: t.players.map((x: any) =>
                          x.member_id === p.member_id
                            ? { ...x, is_substitute: v }
                            : x,
                        ),
                      })
                    }
                  />
                  <Button
                    secondary
                    title={tr("Remove {value0}", {value0: (p.name)})}
                    onPress={() =>
                      updateTeam(i, {
                        players: t.players.filter(
                          (x: any) => x.member_id !== p.member_id,
                        ),
                      })
                    }
                  />
                </View>
              ))}
              <Button
                secondary
                title={tr("Remove side")}
                onPress={() => T(teams.filter((_, n) => n !== i))}
              />
            </View>
          ))}
          <Select
            label={tr("Assign to")}
            value={target}
            options={teams.map((t, i) => ({ value: String(i), label: t.name }))}
            onChange={Target}
          />
          <Select
            label={tr("Available player")}
            value={playerChoice}
            options={[
              { value: "", label: tr("Choose existing player") },
              ...players
                .filter(
                  (p) =>
                    !teams.some((t) =>
                      t.players.some((x: any) => x.member_id === p.id),
                    ),
                )
                .map((p) => ({ value: p.id, label: p.name })),
            ]}
            onChange={PC}
          />
          <Button
            title={tr("Add player")}
            disabled={!playerChoice || !teams[Number(target)]}
            onPress={() => {
              const p = players.find((p) => p.id === playerChoice);
              updateTeam(Number(target), {
                players: [
                  ...teams[Number(target)].players,
                  {
                    member_id: p.id,
                    name: p.name,
                    role: p.role,
                    is_substitute: false,
                  },
                ],
              });
              PC("");
            }}
          />
          <Button
            secondary
            title={tr("Distribute unassigned players evenly")}
            disabled={!teams.length}
            onPress={() => {
              const next = teams.map((t) => ({
                ...t,
                players: [...t.players],
              }));
              players
                .filter(
                  (p) =>
                    !teams.some((t) =>
                      t.players.some((x: any) => x.member_id === p.id),
                    ),
                )
                .forEach((p) => {
                  const side = next.reduce((a, b) =>
                    a.players.length <= b.players.length ? a : b,
                  );
                  side.players.push({
                    member_id: p.id,
                    name: p.name,
                    role: p.role,
                    is_substitute: false,
                  });
                });
              T(next);
            }}
          />
          <Toggle
            label={tr("Lock rosters after start")}
            value={settings.roster_locked}
            onChange={(v) => V({ ...settings, roster_locked: v })}
          />
        </>
      )}
      {step === 3 && (
        <>
          <NumberField
            label={tr("Match duration (minutes)")}
            value={rules.duration_minutes}
            onChange={(n) => U({ ...rules, duration_minutes: n })}
          />
          {["draws_allowed", "extra_time", "penalties"].map((k) => (
            <Toggle
              key={k}
              label={pretty(k)}
              value={rules[k]}
              onChange={(v) => U({ ...rules, [k]: v })}
            />
          ))}
          <Button
            secondary
            title={advanced ? tr("Hide advanced rules") : tr("Advanced rules")}
            onPress={() => A(!advanced)}
          />
          {advanced && (
            <>
              {["halves", "halftime_minutes", "forfeit_score"].map((k) => (
                <NumberField
                  key={k}
                  label={pretty(k)}
                  value={rules[k]}
                  onChange={(n) => U({ ...rules, [k]: n })}
                />
              ))}
              {[
                "substitutions",
                "cards",
                "goals",
                "assists",
                "clean_sheets",
              ].map((k) => (
                <Toggle
                  key={k}
                  label={pretty(k)}
                  value={rules[k]}
                  onChange={(v) => U({ ...rules, [k]: v })}
                />
              ))}
              {["win", "draw", "loss"].map((k) => (
                <NumberField
                  key={k}
                  label={tr("Points for {value0}", {value0: (k)})}
                  value={rules.points[k]}
                  onChange={(n) =>
                    U({ ...rules, points: { ...rules.points, [k]: n } })
                  }
                />
              ))}
              <Field
                label={tr("Tiebreakers in order (comma separated)")}
                value={rules.tiebreakers.join(",")}
                onChangeText={(v) =>
                  U({
                    ...rules,
                    tiebreakers: v.split(",").map((x) => x.trim()),
                  })
                }
              />
            </>
          )}
        </>
      )}
      {step === 4 && (
        <>
          <Text style={s.body}>{tr("Fixtures are generated and checked by the server when you publish. Custom formats let you add fixtures from the dashboard.")}</Text>
          <DateTimeField
            label={tr("First match")}
            value={settings.schedule.start_at}
            onChange={(v) =>
              V({
                ...settings,
                schedule: { ...settings.schedule, start_at: v },
              })
            }
          />
          {["daily_start", "daily_end"].map((k) => (
            <GameTimePicker
              key={k}
              label={pretty(k)}
              value={settings.schedule[k]}
              onChange={(v) =>
                V({ ...settings, schedule: { ...settings.schedule, [k]: v } })
              }
            />
          ))}
          {["slot_minutes", "rest_minutes", "recurrence_days"].map((k) => (
            <NumberField
              key={k}
              label={pretty(k)}
              value={settings.schedule[k]}
              onChange={(n) =>
                V({ ...settings, schedule: { ...settings.schedule, [k]: n } })
              }
            />
          ))}
          <Field
            label={tr("Fields (comma separated)")}
            value={settings.schedule.fields.join(",")}
            onChangeText={(v) =>
              V({
                ...settings,
                schedule: { ...settings.schedule, fields: v.split(",") },
              })
            }
          />
          <Field
            label={tr("Weekdays (0 Sunday – 6 Saturday)")}
            value={settings.schedule.weekdays.join(",")}
            onChangeText={(v) =>
              V({
                ...settings,
                schedule: {
                  ...settings.schedule,
                  weekdays: v.split(",").map(Number),
                },
              })
            }
          />
          <Button
            secondary
            title={tr("Generate checked schedule preview")}
            busy={busy}
            onPress={() => {
              void (async () => {
                B(true);
                E("");
                try {
                  if (teams.length < 2) invalid(2, "Add at least two teams first.");
                  let id = draft;
                  if (!id) {
                    const previewPayload = {
                      ...base,
                      name: championshipName,
                      start_at: base.start_at
                        ? new Date(base.start_at).toISOString()
                        : null,
                      end_at: base.end_at
                        ? new Date(base.end_at).toISOString()
                        : null,
                      entry_fee: Number(base.entry_fee) || 0,
                      rules,
                      settings: { ...settings, schedule: schedulePayload() },
                      teams,
                      request_id: rid,
                    };
                    const created = await createChampionship(
                      creationPayload.current ||
                        (creationPayload.current = previewPayload),
                    );
                    id = created.championship.id;
                    D(id);
                    T(
                      teams.map((t, i) => ({ ...t, id: created.teams[i]?.id })),
                    );
                  } else {
                    await championshipCommand(
                      id,
                      "update_settings",
                      {
                        ...base,
                        name: championshipName,
                        rules,
                        settings: { ...settings, schedule: schedulePayload() },
                      },
                      requestId(),
                    );
                    await championshipCommand(
                      id,
                      "set_teams",
                      { teams },
                      requestId(),
                    );
                  }
                  const result = await championshipCommand(
                    id,
                    "generate_schedule",
                    { schedule: schedulePayload() },
                    requestId(),
                  );
                  Preview(result.matches);
                } catch (e) {
                  E(message(e));
                } finally {
                  B(false);
                }
              })();
            }}
          />
          <View style={s.card}>
            <Text style={s.h2}>{tr("Schedule preview")}</Text>
            <Text style={s.body}>
              {teams.length}{tr(" teams · ")}{pretty(base.format)} ·{" "}
              {settings.schedule.fields.length}{tr(" fields")}</Text>
            <Text style={s.muted}>{tr("First slot:")}{" "}
              {settings.schedule.start_at || base.start_at || "Choose a date"} ·{" "}
              {settings.schedule.slot_minutes}{tr(" minutes per slot ·")}{" "}
              {settings.schedule.rest_minutes}{tr(" minutes minimum rest")}</Text>
            {preview.length ? (
              preview.map((m) => (
                <Text key={m.id} style={s.body}>{tr("Round ")}{m.round}:{" "}
                  {teams.find((t) => t.id === m.home_team_id)?.name ||
                    "Qualifier"}{" "}{tr("vs")}{" "}
                  {teams.find((t) => t.id === m.away_team_id)?.name ||
                    "Qualifier"}{" "}
                  ·{" "}
                  {m.kickoff_at
                    ? new Date(m.kickoff_at).toLocaleString()
                    : tr("To be scheduled")}{" "}
                  · {m.field}
                </Text>
              ))
            ) : (
              <Text style={s.muted}>{tr("Generate a preview to check dates, rest periods and field conflicts before publishing.")}</Text>
            )}
          </View>
        </>
      )}
      {step === 5 && (
        <>
          <View style={s.card}>
            <Text style={s.h2}>{championshipName}</Text>
            {base.privacy === "public" && (
              <Text style={s.muted}>{tr("Public names, logos, scores and statistics can be viewed by spectators. Contact details stay private.")}</Text>
            )}
            <Text style={s.body}>
              {pretty(base.format)} · {base.privacy} · {teams.length}{tr(" teams ·")}{" "}
              {settings.team_size}{tr(" per side")}</Text>
            <Text style={s.body}>
              {base.start_at || "Date to be confirmed"} · {base.location}
            </Text>
            <Text style={s.muted}>
              {rules.duration_minutes}{tr(" minutes · ")}{rules.halves}{tr(" halves ·")}{" "}
              {rules.points.win}/{rules.points.draw}/{rules.points.loss}{tr(" points")}</Text>
            <Button title={tr("Review or edit team players")} secondary onPress={()=>S(2)}/>
            {teams.map((t, i) => (
              <Text key={i} style={s.body}>
                {t.name} · {t.players.length}{tr(" players ·")}{" "}
                {t.confirmed ? tr("confirmed") : tr("awaiting confirmation")}
              </Text>
            ))}
          </View>
          {captainDraft && (
            <Text style={s.muted}>{tr("Save a draft so captains can pick and submit their lineups before you publish.")}</Text>
          )}
          <Button
            title={tr("Publish championship")}
            disabled={captainDraft}
            busy={busy}
            onPress={() => void save(true)}
          />
          <Button
            secondary
            title={tr("Publish & share invitation")}
            disabled={busy || captainDraft}
            onPress={() => void save(true, true)}
          />
          <Button
            secondary
            title={tr("Save draft")}
            disabled={busy}
            onPress={() => void save(false)}
          />
        </>
      )}
      <Modal
        visible={!!newKind}
        transparent
        animationType="slide"
        onRequestClose={() => NewKind("")}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            backgroundColor: "#0009",
            padding: 20,
          }}
        >
          <View style={[s.card, { maxHeight: "90%" }]}>
            <ScrollView contentContainerStyle={{ gap: 16 }}>
              <Text style={s.h2}>
                {newKind === "team" ? tr("Create team") : tr("Create player")}
              </Text>
              <Text style={s.muted}>{tr("Saved to your existing")}{" "}
                {newKind === "team" ? tr("Teams") : tr("Players")}{tr(" list and available for future games.")}</Text>
              <Field label={tr("Name")} value={newName} onChangeText={NewName} />
              {newKind === "player" && (
                <>
                  <Field
                    label={tr("Email (optional)")}
                    value={newEmail}
                    onChangeText={NewEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                  <Select
                    label={tr("Position")}
                    value={newRole}
                    options={[
                      "player",
                      "goalkeeper",
                      "defender",
                      "midfielder",
                      "forward",
                    ].map((value) => ({ value, label: pretty(value) }))}
                    onChange={NewRole}
                  />
                </>
              )}
              <ErrorMessage error={error} />
              <Button
                title={tr("Create")}
                busy={busy}
                disabled={!newName.trim()}
                onPress={() => {
                  void (async () => {
                    B(true);
                    E("");
                    try {
                      if (newKind === "team") {
                        const roster = await createRoster(
                          user!.id,
                          newName,
                          base.location,
                          "",
                          [user!.email!],
                        );
                        R([...rosters, roster]);
                        addTeam(roster);
                      } else {
                        await savePlayer(null, {
                          id: "",
                          name: newName,
                          rating: 5,
                          role: newRole,
                          email: newEmail,
                        });
                        P(await getAllPlayers(undefined, true));
                      }
                      NewKind("");
                    } catch (e) {
                      E(message(e));
                    } finally {
                      B(false);
                    }
                  })();
                }}
              />
              <Button
                secondary
                title={tr("Cancel")}
                disabled={busy}
                onPress={() => NewKind("")}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
      <View style={s.between}>
        {step > 0 && (
          <Button
            secondary
            title={tr("Back")}
            disabled={busy}
            onPress={() => S(step - 1)}
          />
        )}
        {step < 5 && (
          <Button
            title={tr("Continue")}
            onPress={() => {
              E("");
              S(step + 1);
            }}
          />
        )}
      </View>
    </Page>
  );
}
