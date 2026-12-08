import { useI18n } from "../../lib/i18n";
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Image, StyleSheet, Text, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import { Button, message } from "./ui";
import { photoUrl } from "../../lib/data";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Row } from "../../lib/championships";
const seen = new Set<string>();
function championYear(c: Row, matches: Row[]) {
  const completed = matches.filter(match => ["completed", "forfeit"].includes(match.status))
    .map(match => Date.parse(match.completed_at)).filter(Number.isFinite);
  const fallback = [c.end_at, c.start_at, c.created_at].map(value => Date.parse(value)).find(Number.isFinite);
  return new Date(completed.length ? Math.max(...completed) : fallback ?? Date.now()).getUTCFullYear();
}
export function ChampionCelebration({ championship: c, winner, matches = [] }: { championship: Row; winner: Row; matches?: Row[] }) {
  const { t: tr } = useI18n();
  const eligibility = useRef<{key: string; promise: Promise<boolean>} | undefined>(undefined);
  const graphic = useRef<React.ElementRef<typeof View>>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const [celebrating, celebrate] = useState(false);
  const [logo, setLogo] = useState<string>();
  useEffect(() => {
    let active = true;
    if (winner.logo_path) void photoUrl(winner.logo_path).then(uri => { if (active) setLogo(uri); }).catch(() => {});
    return () => { active = false; };
  }, [winner.logo_path]);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState("");
  const key = `${c.id}:${c.result_version || c.winner_team_id}:${c.winner_team_id}`;
  useEffect(() => {
    if (c.status !== "completed" || !winner || (seen.has(key) && eligibility.current?.key !== key)) return;
    if (eligibility.current?.key !== key) {
      seen.add(key);
      eligibility.current = {key, promise: (async () => {
        try {
          if (await AsyncStorage.getItem(`champion:${key}`)) return true;
          await AsyncStorage.setItem(`champion:${key}`, "1");
        } catch { /* In-memory tracking still prevents repeated realtime celebrations. */ }
        return AccessibilityInfo.isReduceMotionEnabled();
      })()};
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const animation = Animated.timing(progress, { toValue: 1, duration: 4000, useNativeDriver: true });
    void eligibility.current.promise.then(reduce => {
      if (!active || reduce) return;
      celebrate(true);
      progress.setValue(0);
      animation.start();
      timer = setTimeout(() => celebrate(false), 4200);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", reduce => {
      if (reduce) { animation.stop(); celebrate(false); }
    });
    return () => { active = false; clearTimeout(timer); animation.stop(); subscription.remove(); };
  }, [key, c.status, winner?.id, progress]);
  if (c.status !== "completed" || !winner) return null;
  return <View style={styles.container} accessibilityLabel={tr("Champion celebration")}>
    <View ref={graphic} collapsable={false} style={[styles.badge, {borderColor: winner.color || "#e1bd69"}]}>
      <Text style={styles.trophy}>🏆</Text>
      <Text style={styles.label}>{tr("CHAMPIONS · ")}{championYear(c, matches)}</Text>
      {logo && <Image source={{uri:logo}} accessibilityLabel={tr("{value0} logo", {value0: (winner.name)})} style={{width:76,height:76,borderRadius:18}} />}
      <Text style={styles.winner}>{winner.name}</Text>
      <Text style={styles.name}>{c.name}</Text>
      <Text style={styles.brand}>{tr("ROSTERZX")}</Text>
    </View>
    {celebrating && <Animated.View testID="champion-confetti" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, {overflow:"hidden"}]}>{Array.from({length:24},(_,i)=><Animated.View key={i} style={{position:"absolute",left:`${i*37%100}%`,top:-20,width:8,height:14,backgroundColor:["#e1bd69","#75c9ac","#fff"][i%3],transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[-i%5*25,650]})},{rotate:progress.interpolate({inputRange:[0,1],outputRange:["0deg",`${i%2 ? 540 : -540}deg`]})}]}} />)}</Animated.View>}
    <Text accessibilityRole="header" style={styles.message}>{winner.name}{tr(" are champions!")}</Text>
    <Text style={styles.caption}>{tr("A season to remember. Share your champions.")}</Text>
    {celebrating && <Button secondary title={tr("Dismiss celebration")} onPress={() => celebrate(false)} />}
    <Button title={sharing ? tr("Preparing badge…") : tr("Share champion badge")} disabled={sharing} onPress={() => {void (async () => {setSharing(true);try {if (!await Sharing.isAvailableAsync()) throw new Error(tr("Image sharing is unavailable on this device.")); const uri = await captureRef(graphic,{format:"png",quality:1});await Sharing.shareAsync(uri,{mimeType:"image/png",UTI:"public.png",dialogTitle:"Share champion badge"});}catch(e){if (!(e instanceof Error && e.name === "AbortError")) setNotice(message(e));}finally{setSharing(false);}})();}} />
    {!!notice && <Text accessibilityRole="alert" style={styles.caption}>{notice}</Text>}
  </View>;
}
const styles = StyleSheet.create({container:{gap:12,marginVertical:16},badge:{backgroundColor:"#172d27",borderWidth:2,borderRadius:24,alignItems:"center",padding:28,gap:12},trophy:{fontSize:64},label:{color:"#e1bd69",fontSize:13,fontWeight:"800",letterSpacing:3},winner:{color:"#fff5d9",fontSize:34,fontWeight:"800",textAlign:"center"},name:{color:"#fff5d9",fontSize:20,textAlign:"center"},brand:{color:"#e1bd69",letterSpacing:4,fontSize:12,marginTop:12},message:{fontSize:24,fontWeight:"800",color:"#a77919",textAlign:"center"},caption:{color:"#87764f",textAlign:"center"}});
