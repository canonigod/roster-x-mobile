import { balanceSharedRoster } from "../lib/rosterSharing";
import { assignPositions } from "../lib/lineup";
import { useI18n } from "../lib/i18n";
import React, { useEffect, useState, useRef } from "react";
import { Alert, Pressable, Text, View, ScrollView, TextInput } from "react-native";
import { usePreventRemove } from "@react-navigation/native";

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStack } from "../lib/navigation";
import type { Match, MatchDetails, Player } from "../lib/match";
import { prepareMatch, teamDefaults, validateMatchDetails } from "../lib/match";
import { saveCloudMatch } from "../lib/cloudMatch";
import { getRosters, getAllPlayers, type Roster } from "../lib/data";
import { useAuth } from "../lib/auth";
import {
  AdaptiveGrid,
  Button,
  Choices,
  ErrorMessage,
  Field,
  Page,
  s,
  message,
} from "../components/ui";
import { MatchResult } from "../components/MatchResult";
import { GameTimePicker } from "../components/GameTimePicker";
import { GameDatePicker } from "../components/GameDatePicker";
import { roles } from "./PlayerScreen";
const formats = ["5v5", "7v7", "9v9", "11v11", "Pickup"];
const steps = ["Game details", "Team setup", "Add players", "Review teams"];
export function CreateGameScreen({
  navigation,
}: NativeStackScreenProps<RootStack, "CreateGame">) {
  const { t: tr } = useI18n();
  const { user } = useAuth();
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const offsets = useRef<Record<string, number>>({});
  const inputRefs = useRef<Record<string, React.ElementRef<typeof TextInput> | null>>({});
  const locationRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const [invalidField, setInvalidField] = useState("");
  const [recovery, setRecovery] = useState(0);
  const today = new Date();
  const [step, setStep] = useState(0),
    [count, setCount] = useState("2"),
    [details, setDetails] = useState<MatchDetails>({
      gameDate: `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`,
      gameLocation: "",
      gameTime: "",
      arrivalTime: "",
      matchFormat: "7v7",
      playerFee: "",
      gameNotes: "",
    });
  const [rosters,setRosters]=useState<Roster[]>([]),[selectedRoster,setSelectedRoster]=useState("");
  const [teamDetails, setTeamDetails] = useState(
    teamDefaults.map((t) => ({ ...t })),
  ),
    [regulars, setRegulars] = useState<Player[]>([]),
    [players, setPlayers] = useState<Player[]>([]),
    [game, setGame] = useState<Match | null>(null);
  const [error, setError] = useState(""),
    [rosterError, setRosterError] = useState(""),
    [loading, setLoading] = useState(true),
    [reload, setReload] = useState(0),
    [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!invalidField) return;
    const timer = setTimeout(() => { scrollRef.current?.scrollTo({ y: Math.max(0, (offsets.current[invalidField] || 0) + 160), animated: true }); if (invalidField === "gameLocation") locationRef.current?.focus(); else inputRefs.current[invalidField]?.focus(); }, 100);
    return () => clearTimeout(timer);
  }, [recovery]);
  function reject(field: string, at: number, text: string): never {
    setInvalidField(field); setStep(at); setRecovery(n => n + 1); throw Error(text);
  }
  const layout = (field: string) => (event: any) => { offsets.current[field] = event.nativeEvent.layout.y; };
  const ref = (field: string) => (input: React.ElementRef<typeof TextInput> | null) => { inputRefs.current[field] = input; };
  const feedback = (field: string) => invalidField === field ? <ErrorMessage error={error} /> : null;
  function validateDetails() {
    try { validateMatchDetails(details); } catch (e) {
      const text = message(e);
      reject(text.includes("date") ? "gameDate" : !details.gameLocation.trim() ? "gameLocation" : text.includes("cost") ? "playerFee" : "gameTime", 0, text);
    }
    if (!Number.isInteger(Number(count)) || Number(count) < 2 || Number(count) > 10) reject("count", 0, "Choose 2 to 10 teams.");
  }
  useEffect(() => {
    let active = true;
    setLoading(true);
    setRosterError("");
    void (async () => {
      try {
        const [rosters,members] = await Promise.all([getRosters(user!.id,user!.email),getAllPlayers(user!.id, true)]);
        if (active) {setRegulars(members);setRosters(rosters);}
      } catch (e) {
        if (active)
          setRosterError(
            `Could not load saved players: ${message(e)} You can still add players manually.`,
          );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user!.id, reload]);
  usePreventRemove(
    !saved && Boolean(details.gameLocation || players.length),
    ({ data }) => {
      Alert.alert(
        tr("Discard this game?"),
        tr("Your previously saved match will stay in your account."),
        [
          { text: "Keep editing", style: "cancel" },
          {
            text: "Discard",
            style: "destructive",
            onPress: () => navigation.dispatch(data.action),
          },
        ],
      );
    },
  );
  function update<K extends keyof MatchDetails>(
    field: K,
    value: MatchDetails[K],
  ) {
    setDetails((previous) => ({ ...previous, [field]: value }));
  }
  function changePlayer(id: string, changes: Partial<Player>) {
    setPlayers((previous) =>
      previous.map((player) =>
        player.id === id ? { ...player, ...changes } : player,
      ),
    );
  }
  function next() {
    setError("");
    try {
      if (step === 0) {
        validateDetails();
      }
      if (
        step === 1 &&
        teamDetails.slice(0, Number(count)).some((t) => !t.name.trim())
      )
        reject(`team-${teamDetails.findIndex(t => !t.name.trim())}`, 1, "Team name is required.");
      setStep((previous) => previous + 1);
    } catch (e) {
      setError(message(e));
    }
  }
  const generating = useRef(false);
  async function generate() {
    if (generating.current) return;
    generating.current = true;
    setError("");
    try {
      validateDetails();
      const invalidPlayer = players.find(p => p.availabilityStatus !== "out" && (!p.name.trim() || !Number.isFinite(p.rating) || p.rating < 0 || p.rating > 10));
      if (invalidPlayer) reject(invalidPlayer.id, 2, "Enter a player name and a rating from 0 to 10.");
      if (players.filter(p => p.availabilityStatus !== "out").length < Number(count)) reject("players", 2, "Add at least one available player per team.");
      const available = players.filter(player => player.availabilityStatus !== "out");
      const nextGame = prepareMatch(details, players, Number(count), teamDetails);
      if (available.some(player => player.privateRating)) {
        const sides = await balanceSharedRoster(available, Number(count));
        nextGame.teams = nextGame.teams.map((team, index) => ({ ...team, players: assignPositions(sides[index]) }));
      }
      setGame({ ...nextGame, rosterId: selectedRoster || null, rosterName: rosters.find(team => team.id === selectedRoster)?.name || "Unassigned pool" });
      setStep(3);
    } catch (e) {
      setError(message(e));
    } finally { generating.current = false; }
  }
  async function save() {
    try { await saveCloudMatch(user!.id, game!); setSaved(true); } catch(e) { setError(message(e)); }
  }
  useEffect(() => {
    if (saved) navigation.popToTop();
  }, [saved, navigation]);
  return (
    <Page scrollRef={scrollRef}>
      <Text style={s.h1}>{tr("Create a game")}</Text>
      <Text style={s.muted}>{tr("Build your next match, one step at a time.")}</Text>
      <View style={s.row}>
        {steps.map((label, i) => (
          <View
            key={label}
            style={{
              flexBasis: 160,
              flexGrow: 1,
              minWidth: 0,
              borderTopWidth: 3,
              borderTopColor: step === i ? "#ff9473" : "#484c55",
              paddingTop: 10,
            }}
          >
            <Text style={step === i ? s.body : s.muted}>
              0{i + 1} · {tr(label)}
            </Text>
          </View>
        ))}
      </View>
      <ErrorMessage error={error} />
      {step === 0 && (
        <View style={{ gap: 18 }}>
          <Text accessibilityRole="header" style={s.h2}>{tr("Game Details")}</Text>
          <Field
            onFieldLayout={layout("count")} inputRef={ref("count")}
            label={tr("Number of teams (required, 2–10)")}
            value={count}
            onChangeText={setCount}
            keyboardType="number-pad"
          />
          {feedback("count")}
          {feedback("gameDate")}
          <View onLayout={layout("gameDate")}><Text style={s.label}>{tr("Game date (required)")}</Text><GameDatePicker value={details.gameDate} onChange={v=>update("gameDate",v)}/></View>
          <Field
            inputRef={locationRef} onFieldLayout={layout("gameLocation")}
            label={tr("Location of the game (required)")}
            value={details.gameLocation}
            onChangeText={(v) => update("gameLocation", v)}
            placeholder={tr("Enter the location")}
          />
          {feedback("gameLocation")}
          <View onLayout={layout("gameTime")}><GameTimePicker
            label={tr("Time of the game (required)")}
            value={details.gameTime}
            onChange={(v) => update("gameTime", v)}
          /></View>
          {feedback("gameTime")}
          <GameTimePicker
            optional
            label={tr("Arrival time (optional)")}
            value={details.arrivalTime}
            onChange={(v) => update("arrivalTime", v)}
          />
          <Choices
            label={tr("Match format")}
            value={details.matchFormat}
            options={formats.map((v) => ({ value: v, label: tr(v) }))}
            onChange={(v) => update("matchFormat", v)}
          />
          <Field
            onFieldLayout={layout("playerFee")} inputRef={ref("playerFee")}
            label={tr("Pitch cost (optional)")}
            value={details.playerFee}
            onChangeText={(v) => update("playerFee", v)}
            keyboardType="decimal-pad"
            placeholder="120"
          />
          {feedback("playerFee")}
          <Field
            label={tr("Notes for players")}
            value={details.gameNotes}
            onChangeText={(v) => update("gameNotes", v)}
            multiline
          />
          <Button title={tr("Next")} onPress={next} />
        </View>
      )}
      {step === 1 && (
        <View style={{ gap: 18 }}>
          <Text style={s.h2}>{tr("Team Setup")}</Text>
          {feedback("teams")}
          <AdaptiveGrid>
            {teamDetails.slice(0, Number(count)).map((team, i) => (
              <View key={i} style={s.card} onLayout={layout(`team-${i}`)}>
                <Field
                  inputRef={ref(`team-${i}`)}
                  label={tr("Team {value0} name (required)", {value0: (i + 1)})}
                  value={team.name}
                  onChangeText={(name) =>
                    setTeamDetails((previous) =>
                      previous.map((t, index) =>
                        i === index ? { ...t, name } : t,
                      ),
                    )
                  }
                />
                {feedback(`team-${i}`)}
                <Text style={s.label}>{tr("Team color")}</Text>
                <View style={s.row}>
                  {teamDefaults.map((color) => (
                    <Pressable
                      key={color.color}
                      accessibilityRole="radio"
                      accessibilityLabel={tr("Team {value0} color {value1}", {value0: (i + 1), value1: (color.name)})}
                      accessibilityState={{
                        selected: team.color === color.color,
                      }}
                      onPress={() =>
                        setTeamDetails((previous) =>
                          previous.map((t, index) =>
                            i === index
                              ? { ...t, color: color.color, name: color.name }
                              : t,
                          ),
                        )
                      }
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        backgroundColor: color.color,
                        borderWidth: team.color === color.color ? 4 : 1,
                        borderColor:
                          team.color === color.color ? "#ff9473" : "#858c99",
                      }}
                    />
                  ))}
                </View>
              </View>
            ))}
          </AdaptiveGrid>
          <Button title={tr("Next")} onPress={next} />
          <Button secondary title={tr("Back")} onPress={() => setStep(0)} />
        </View>
      )}
      {step === 2 && (
        <View style={{ gap: 18 }}>
          <Text style={s.h2}>{tr("Add Players")}</Text>
          <Text style={s.muted}>{tr("Choose your regulars or add someone manually. Mark players out before generating teams. Late players stay in the lineup.")}</Text>
          {loading && <Text style={s.muted}>{tr("Loading saved players…")}</Text>}
          {rosterError && (
            <>
              <ErrorMessage error={rosterError} />
              <Button
                title={tr("Retry loading players")}
                secondary
                onPress={() => setReload((n) => n + 1)}
              />
            </>
          )}
          <Choices label={tr("Roster for this match")} value={selectedRoster} options={[{label:tr("Global pool only"),value:""},...rosters.map(t=>({label:t.name,value:t.id}))]} onChange={id=>{setSelectedRoster(id);setPlayers(previous=>previous.filter(p=>!p.teamId || p.teamId===id));}} />
          <Text style={s.muted}>{tr("Unassigned global players are offered with every roster.")}</Text>
          {regulars.filter(p=>!p.teamId || p.teamId===selectedRoster).map((player) => {
            const selected = players.some((p) => p.id === player.id);
            return (
              <Pressable
                key={player.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                onPress={() =>
                  setPlayers((previous) =>
                    selected
                      ? previous.filter((p) => p.id !== player.id)
                      : [...previous, { ...player, availabilityStatus: "in" }],
                  )
                }
                style={[s.card, selected && { borderColor: "#ff9473" }]}
              >
                <Text style={s.body}>
                  {selected ? "✓ " : "+ "}
                  {player.name} · {player.role}{!player.privateRating && ` · ${player.rating}/10`}
                </Text>
              </Pressable>
            );
          })}
          {players.map((player) => (
            <View key={player.id} style={s.card} onLayout={layout(player.id)}>
              {player.id.startsWith("manual-") ? (
                <>
                  <Field
                    inputRef={ref(player.id)}
                    label={tr("Player name (required)")}
                    value={player.name}
                    onChangeText={(name) => changePlayer(player.id, { name })}
                  />
                  <Choices
                    label={tr("Role")}
                    value={player.role}
                    options={roles.map((role) => ({
                      label: role,
                      value: role,
                    }))}
                    onChange={(role) => changePlayer(player.id, { role })}
                  />
                </>
              ) : (
                <Text style={s.h2}>{player.name}</Text>
              )}
              <Field
                inputRef={player.name.trim() ? ref(player.id) : undefined}
                label={tr("Rating for {value0} (required, 0–10)", {value0: (player.name || "new player")})}
                value={Number.isNaN(player.rating) ? "" : String(player.rating)}
                onChangeText={(value) =>
                  changePlayer(player.id, {
                    rating: value.trim() ? Number(value) : NaN,
                  })
                }
                keyboardType="decimal-pad"
              />
              {feedback(player.id)}
              <Text style={s.muted}>{tr("If no goalkeeper is chosen, one player starts in goal. Players can rotate in goal during the match.")}</Text>
              <Choices label={tr("Match position for {value0}", {value0: (player.name || "new player")})} value={player.matchPosition || ""} options={[{label:tr("Auto"),value:""},...['GK','DEF','CDM','MID','FWD'].map(value=>({label:value,value}))]} onChange={matchPosition=>changePlayer(player.id,{matchPosition:matchPosition || undefined})}/>
              <Choices
                label={tr("Availability for {value0}", {value0: (player.name || "new player")})}
                value={player.availabilityStatus || "in"}
                options={[
                  { label: tr("In"), value: "in" },
                  { label: tr("Late"), value: "late" },
                  { label: tr("Out"), value: "out" },
                ]}
                onChange={(value) =>
                  changePlayer(player.id, {
                    availabilityStatus: value as Player["availabilityStatus"],
                  })
                }
              />
              <Button
                title={tr("Remove from game")}
                secondary
                onPress={() =>
                  setPlayers((previous) =>
                    previous.filter((p) => p.id !== player.id),
                  )
                }
              />
            </View>
          ))}
          <Button
            title={tr("Add another player")}
            secondary
            onPress={() =>
              setPlayers((previous) => [
                ...previous,
                {
                  id: `manual-${Date.now()}-${Math.random().toString(36).slice(2)}`,
                  name: "",
                  rating: 0,
                  role: "player",
                  availabilityStatus: "in",
                },
              ])
            }
          />
          <Text style={s.muted}>
            {players.filter((p) => p.availabilityStatus !== "out").length}{" "}{tr("available · At least ")}{count}{tr(" required")}</Text>
          {feedback("players")}
          <Button title={tr("Generate match")} onPress={generate} />
          <Button title={tr("Back")} secondary onPress={() => setStep(1)} />
        </View>
      )}
      {step === 3 && game && (
        <MatchResult game={game} onBack={() => setStep(2)} onSave={save} />
      )}
    </Page>
  );
}
