import { useI18n } from "../lib/i18n";
import React, { useRef, useState } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { captureRef, releaseCapture } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import type { Match } from "../lib/match";
import { getLineup } from "../lib/lineup";
import { shareLines } from "../lib/match";
import { AdaptiveGrid, Brand, Choices, Button, ErrorMessage, s, message } from "./ui";
export function MatchResult({
  game,
  onSave,
  onBack,
}: {
  game: Match;
  onSave?: () => Promise<void>;
  onBack?: () => void;
}) {
  const { t: tr } = useI18n();
  const [tab,setTab]=useState("details");
  const image = useRef<React.ComponentRef<typeof View>>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  async function share() {
    if (busy) return;
    setBusy(true);
    setError("");
    let uri: string | undefined;
    try {
      if (!(await Sharing.isAvailableAsync()))
        throw new Error(tr("Image sharing is unavailable on this device."));
      uri = await captureRef(image, {
        format: "png",
        quality: 1,
        result: "tmpfile",
        width: 1080,
      });
      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        UTI: "public.png",
        dialogTitle: "Share lineup image",
      });
    } catch (e) {
      setError(message(e));
    } finally {
      if (uri) releaseCapture(uri);
      setBusy(false);
    }
  }
  async function save() {
    if (!onSave) return;
    setBusy(true);
    setError("");
    try {
      await onSave();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 20 }}>
      <ErrorMessage error={error} />
      <Choices label={tr("Match view")} value={tab} options={[{label:tr("Details"),value:"details"},{label:tr("Lineup"),value:"lineup"}]} onChange={setTab}/>
      <View
        testID="lineup-image"
        ref={image}
        collapsable={false}
        onLayout={() => setReady(true)}
        style={[
          s.card,
          {
            backgroundColor: "#101112",
            borderTopWidth: 6,
            borderTopColor: "#d63915",
          },
        ]}
      >
        <Brand />
        <Text style={s.eyebrow}>{tr("FAIR TEAMS. MORE PLAY.")}</Text>
        <Text style={s.h1}>{tr("Match Details")}</Text>
        {game.rosterName && <Text style={s.muted}>{tr("Roster: ")}{game.rosterName}</Text>}
        <View style={[s.row,{justifyContent:"center",paddingVertical:20,borderRadius:20,backgroundColor:"#2c1c1c"}]}>
          {game.teams.map((team,i)=><React.Fragment key={i}>{i>0&&<Text style={s.eyebrow}>{tr("VS")}</Text>}<View style={{alignItems:"center",gap:8,maxWidth:150}}><View style={{width:44,height:44,borderRadius:22,backgroundColor:team.color,borderWidth:2,borderColor:"#ffffff88"}}/><Text style={[s.h2,{textAlign:"center"}]}>{team.name}</Text></View></React.Fragment>)}
        </View>
        {shareLines({ ...game, teams: [] }).map((line, i) => (
          <Text key={i} style={i === 0 ? s.h2 : s.body}>
            {line}
          </Text>
        ))}
        <AdaptiveGrid>
          {game.teams.map((team, i) => (
            <View key={i} style={[s.card, { backgroundColor: "#1b1c1f" }]}>
              <View style={s.row}>
                <View
                  style={{
                    height: 18,
                    width: 18,
                    borderRadius: 9,
                    backgroundColor: team.color,
                    borderWidth: 1,
                    borderColor: "#858c99",
                  }}
                />
                <Text style={[s.h2, { flex: 1 }]}>{tr("Team ")}{team.name}</Text>
              </View>
              {tab === "lineup" ? <PitchLineup team={team} /> : team.players.map((player, j) => (
                <View
                  key={j}
                  style={[
                    s.between,
                    {
                      paddingVertical: 8,
                      borderTopWidth: 1,
                      borderTopColor: "#484c55",
                      alignItems: "flex-start",
                    },
                  ]}
                >
                  <Text style={[s.body, { flex: 1 }]}>{player.name}</Text>
                  <Text style={[s.muted, { flex: 1, textAlign: "right" }]}>
                    {player.matchPosition || player.role || "player"}
                    {player.availabilityStatus === "late" ? tr(" · Late") : ""}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </AdaptiveGrid>
      </View>
      <Button
        title={tr("Share lineup image")}
        busy={busy}
        disabled={!ready}
        onPress={() => void share()}
      />
      {onSave && (
        <Button
          title={tr("Save game")}
          secondary
          busy={busy}
          onPress={() => void save()}
        />
      )}
      {onBack && (
        <Button
          title={tr("Back to players")}
          secondary
          disabled={busy}
          onPress={onBack}
        />
      )}
    </View>
  );
}

function PitchLineup({ team }: { team: Match["teams"][number] }) {
  const { t: tr } = useI18n();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(300);
  const columns = Math.max(1, Math.min(6, Math.floor(width / 76)));
  const lineup = getLineup(team.players, columns);
  const pitchHeight = Math.max(460, (lineup[0]?.rowCount || 4) * 110 * Math.max(1, fontScale));
  const markerInk = ["#ffff00", "#ffffff", "#ffa500", "#00ffff", "#808080", "#ff0000"]
    .includes(team.color.toLowerCase()) ? "#101112" : "#fff";
  return (
    <View accessibilityLabel={tr("{value0} pitch lineup", {value0: (team.name)})} onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{
      height: pitchHeight, backgroundColor: "#173b2a", borderRadius: 16,
      borderWidth: 2, borderColor: "#a5c5a8", position: "relative", marginVertical: 12,
    }}>
      <View style={{ position: "absolute", top: "50%", width: "100%", height: 1, backgroundColor: "#a5c5a8" }} />
      <View style={{ position: "absolute", top: "40%", left: "35%", width: "30%", height: "20%", borderRadius: 100, borderWidth: 1, borderColor: "#a5c5a8" }} />
      <View style={{ position: "absolute", top: 0, left: "25%", width: "50%", height: "16%", borderWidth: 1, borderColor: "#a5c5a8" }} />
      <View style={{ position: "absolute", bottom: 0, left: "25%", width: "50%", height: "16%", borderWidth: 1, borderColor: "#a5c5a8" }} />
      {lineup.map(({ player, position, x, y }) => (
        <View key={player.id} style={{
          position: "absolute", left: `${x}%`, top: `${y}%`, width: `${100 / (columns + 1)}%`,
          transform: [{ translateX: "-50%" }], marginTop: -22, alignItems: "center", gap: 5,
        }}>
          <View style={{
            width: 44, height: 44, borderRadius: 22, backgroundColor: team.color,
            borderWidth: 2, borderColor: "#fff", alignItems: "center", justifyContent: "center",
          }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3} style={{ color: markerInk, fontSize: 11, lineHeight: 14, fontWeight: "800", textAlign: "center", textAlignVertical: "center", includeFontPadding: false }}>{position}</Text>
          </View>
          <Text numberOfLines={2} accessibilityLabel={player.name} style={{ color: "#fff", fontSize: 13, lineHeight: 18, fontWeight: "700", textAlign: "center", backgroundColor: "#173b2a" }}>{player.name}</Text>
        </View>
      ))}
    </View>
  );
}
