import React, { useCallback, useState } from "react";
import { AppState, Image, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AppNavigation } from "../lib/navigation";
import type { Match } from "../lib/match";
import { loadMatch, deleteMatch, isMatchExpired } from "../lib/savedMatch";
import { useAuth } from "../lib/auth";
import { TwoPanePage } from "../components/TwoPanePage";
import { MatchResult } from "../components/MatchResult";
import { AdaptiveGrid, Brand, Busy, Button, Page, ErrorMessage, message, s } from "../components/ui";
export function HomeScreen() {
  const { width } = useWindowDimensions();
  const navigation = useNavigation<AppNavigation>(),
    { user } = useAuth();
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [saved, setSaved] = useState<Match | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      let currentMatch: Match | null = null;
      setLoading(true);
      const refresh = () => {
        void loadMatch(AsyncStorage, user!.id).then(game => {
          currentMatch = game;
          if (active) { setSaved(game); setLoading(false); }
        }).catch(e => {
          if (active) { setError(message(e)); setLoading(false); }
        });
      };
      refresh();
      const listener=AppState.addEventListener("change",state=>{if(state==="active")refresh();});
      const timer=setInterval(()=>{if(currentMatch && isMatchExpired(currentMatch))refresh();},1000);
      return () => {
        clearInterval(timer);
        listener.remove();
        active = false;
      };
    }, [user!.id]),
  );
  if(loading) return <Busy/>;
  if(saved) return <Page><ErrorMessage error={error}/><MatchResult game={saved}/><Button title="Delete saved match" secondary onPress={()=>{void deleteMatch(AsyncStorage,user!.id).then(()=>setSaved(null)).catch(e=>setError(message(e)));}}/></Page>;
  return (
    <TwoPanePage primary={<>
      <Brand />
      <View style={s.card}>
        <Text style={s.eyebrow}>PICKUP GAME TEAM GENERATOR</Text>
        <Text style={[s.h1, { fontSize: width < 380 ? 32 : 44 }]}>
          FAIR TEAMS.{"\n"}MORE PLAY.
        </Text>
        <Text style={s.muted}>
          Choose who's playing, add their skill ratings, and generate teams for
          your pickup game. Review the lineups, share them with the group, and
          get playing.
        </Text>
        <Button
          title="Generate teams →"
          onPress={() => navigation.navigate("CreateGame")}
        />
        <Image
          source={require("../../assets/hero.png")}
          style={{ aspectRatio: 1272 / 1440, width: "100%" }}
          resizeMode="contain"
        />
      </View>
    </>} secondary={<View style={{ gap: 20 }}>
      <Text style={s.h2}>Your team generator</Text>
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
        <Text style={s.h1}>Who's on which team?{"\n"}Sort it here.</Text>
        <Text style={s.body}>
          Give everyone a rating, choose the players who are in, and let RosterX
          split the group.
        </Text>
        <Button
          title="Generate your first teams"
          onPress={() => navigation.navigate("CreateGame")}
        />
      </View>
    </View>} />
  );
}
