import { useI18n } from "../lib/i18n";
import React, { useCallback, useState } from "react";
import { AppState, Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { loadCloudMatch, deleteCloudMatch } from "../lib/cloudMatch";
import type { AppNavigation } from "../lib/navigation";
import type { Match } from "../lib/match";

import { useAuth } from "../lib/auth";
import { TwoPanePage } from "../components/TwoPanePage";
import { MatchResult } from "../components/MatchResult";
import { AdaptiveGrid, Busy, Button, Page, ErrorMessage, message, s } from "../components/ui";
export function HomeScreen() {
  const { t: tr } = useI18n();
  const navigation = useNavigation<AppNavigation>(),
    { user } = useAuth();
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [saved, setSaved] = useState<Match | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;

      setLoading(true);
      const refresh = () => {
        void loadCloudMatch(user!.id).then(game => {

          if (active) { setSaved(game); setLoading(false); }
        }).catch(e => {
          if (active) { setError(message(e)); setLoading(false); }
        });
      };
      refresh();
      const listener=AppState.addEventListener("change",state=>{if(state==="active")refresh();});
      const timer=setInterval(()=>{refresh();},15000);
      return () => {
        clearInterval(timer);
        listener.remove();
        active = false;
      };
    }, [user!.id]),
  );
  if(loading) return <Busy/>;
  if(saved) return <Page><ErrorMessage error={error}/><MatchResult game={saved}/><Button title={tr("Delete saved match")} secondary onPress={()=>{void deleteCloudMatch(user!.id).then(()=>setSaved(null)).catch(e=>setError(message(e)));}}/></Page>;
  return (
    <TwoPanePage primary={<>
      <View style={s.card}>
        <Text style={s.h1}>{tr("Pickup games")}</Text>
        <Button
          title={tr("Generate teams →")}
          onPress={() => navigation.navigate("CreateGame")}
        />
      </View>
    </>} secondary={<View style={{ gap: 20 }}>
      <Text style={s.h2}>{tr("Your team generator")}</Text>
      <AdaptiveGrid>
        {[
          [
            "Choose who’s playing",
            "Select your regular players or add someone manually for this game.",
          ],
          [
            "Rate the players",
            "Use skill ratings from 0 to 10 and choose how many teams you need.",
          ],
          [
            "Generate and share",
            "Review the teams and share a lineup image with your group.",
          ],
        ].map(([title, body], i) => (
          <View style={s.card} key={title}>
            <Text style={s.eyebrow}>0{i + 1}</Text>
            <Text style={s.h2}>{title}</Text>
            <Text style={s.muted}>{body}</Text>
          </View>
        ))}
      </AdaptiveGrid>
      <View style={[s.card, { backgroundColor: "#554099" }]}>
        <Text style={s.h1}>{tr("Who's on which team?")}{"\n"}{tr("Sort it here.")}</Text>
        <Text style={s.body}>{tr("Give everyone a rating, choose the players who are in, and let RosterzX split the group.")}</Text>
        <Button
          title={tr("Generate your first teams")}
          onPress={() => navigation.navigate("CreateGame")}
        />
      </View>
    </View>} />
  );
}
