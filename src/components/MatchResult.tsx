import React, { useRef, useState } from "react";
import { Text, View } from "react-native";
import { captureRef, releaseCapture } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import type { Match } from "../lib/match";
import { shareLines } from "../lib/match";
import { AdaptiveGrid, Brand, Button, ErrorMessage, s, message } from "./ui";
export function MatchResult({
  game,
  onSave,
  onBack,
}: {
  game: Match;
  onSave?: () => Promise<void>;
  onBack?: () => void;
}) {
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
        throw new Error("Image sharing is unavailable on this device.");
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
        <Text style={s.eyebrow}>FAIR TEAMS. MORE PLAY.</Text>
        <Text style={s.h1}>Match Details</Text>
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
                <Text style={[s.h2, { flex: 1 }]}>Team {team.name}</Text>
              </View>
              {team.players.map((player, j) => (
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
                    {player.role || "player"}
                    {player.availabilityStatus === "late" ? " · Late" : ""}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </AdaptiveGrid>
      </View>
      <Button
        title="Share lineup image"
        busy={busy}
        disabled={!ready}
        onPress={() => void share()}
      />
      {onSave && (
        <Button
          title="Save game"
          secondary
          busy={busy}
          onPress={() => void save()}
        />
      )}
      {onBack && (
        <Button
          title="Back to players"
          secondary
          disabled={busy}
          onPress={onBack}
        />
      )}
    </View>
  );
}
