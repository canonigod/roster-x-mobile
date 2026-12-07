import React, { useEffect, useRef, useState } from "react";
import { Share, Text, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { Page, Button, Busy, ErrorMessage, message, useChampionshipStyles } from "./ui";
import { Select } from "./parts";
import { useAuth } from "../../lib/auth";
import { loadSeason, voteSeason, rankPlayers, seasonSorts, newestSeason } from "../../lib/season";
export function SeasonScreen() {
  const route = useRoute<any>(), s = useChampionshipStyles(), { user } = useAuth();
  const requestedYear = Number(route.params?.year), currentYear = new Date().getUTCFullYear();
  const [year, Y] = useState(Number.isInteger(requestedYear) && requestedYear >= 2000 && requestedYear <= 2200 ? requestedYear : currentYear);
  const [organizer, O] = useState<string | null>(route.params?.organizer || null), [data, D] = useState<any>(null), [sort, S] = useState("goals"), [loading, L] = useState(true), [saving, V] = useState(false), [saved, Saved] = useState(false), [error, E] = useState(""), [retry, Retry] = useState(0);
  const generation = useRef(0);
  useEffect(() => {
    const id = ++generation.current; L(true); E(""); D(null); V(false); Saved(false);
    loadSeason(year, organizer).then(bundle => { if (generation.current === id) D((current: any) => newestSeason(current, bundle)); }).catch(e => { if (generation.current === id) E(message(e)); }).finally(() => { if (generation.current === id) L(false); });
    return () => { generation.current = id + 1; };
  }, [year, organizer, user?.id, retry]);
  useEffect(() => {
    if (saving) return;
    const timer = setInterval(() => {
      const id = generation.current;
      loadSeason(year, organizer).then(bundle => { if (generation.current === id) D((current: any) => newestSeason(current, bundle)); }).catch(e => { if (generation.current === id) E(message(e)); });
    }, 30000);
    return () => clearInterval(timer);
  }, [year, organizer, saving, user?.id]);
  async function vote(player: string) {
    if (saving || !data?.ballon_dor.eligible_to_vote || !data.ballon_dor.voting_open) return;
    const id = ++generation.current; V(true); E(""); Saved(false);
    try { const bundle = await voteSeason(year, data.organizer_id, player); if (generation.current === id) { D((current: any) => newestSeason(current, bundle)); Saved(true); } }
    catch(e) { if (generation.current === id) E(message(e)); }
    finally { if (generation.current === id) V(false); }
  }
  const ballot = data?.ballon_dor;
  const futureSeason = year > new Date(data?.server_now || Date.now()).getUTCFullYear();
  const years = [...new Set<number>([year, currentYear, ...(data?.years || [])])].sort((a,b) => b-a);
  return <Page>
    <Text style={s.eyebrow}>THE YEAR IN PLAY</Text><Text style={s.h1}>Season stats</Text>
    <Text style={s.muted}>Official completed and forfeit championship fixtures. Calendar years, grouped in each championship’s time zone.</Text>
    <Select label="Season year" value={String(year)} options={years.map(y => ({label:String(y),value:String(y)}))} onChange={v => Y(Number(v))}/>
    <Select label="Community" value={organizer || data?.organizer_id || ""} options={(data?.scopes || []).map((c:any) => ({label:c.label,value:c.organizer_id}))} onChange={O}/>
    <ErrorMessage error={error}/>{error ? <Button secondary title="Retry" onPress={() => Retry(x => x+1)}/> : null}
    {loading && <Busy/>}
    {data && <>
      <Button secondary title="Refresh season" onPress={() => Retry(x => x+1)}/>
      <View style={s.card}><Text style={s.h2}>Team honours</Text>{!data.teams.length && <Text style={s.muted}>No official team results this year.</Text>}{data.teams.map((t:any,i:number) => <View key={t.team_key} style={{gap:6,paddingVertical:12}}><Text style={s.body}>{i+1}. {t.name} · {t.wins} wins · {t.titles} titles</Text><Text style={s.muted}>{t.played} played · {t.draws} draws · {t.losses} losses · {t.goals_for}–{t.goals_against} goals</Text></View>)}</View>
      <View style={s.card}><Text style={s.h2}>Player leaderboard</Text><Select label="Rank players by" value={sort} options={seasonSorts.map(x => ({label:x.replaceAll("_"," "),value:x}))} onChange={S}/>{!data.players.length && <Text style={s.muted}>No recorded player appearances this year.</Text>}{rankPlayers(data.players,sort).map((p:any,i:number) => <View key={p.player_id} style={{gap:6,paddingVertical:12}}><Text style={s.body}>{i+1}. {p.name} · {p[sort]} {sort.replaceAll("_"," ")}</Text><Text style={s.muted}>{p.goals} goals · {p.assists} assists · {p.appearances} appearances · {p.clean_sheets} clean sheets</Text><Text style={s.muted}>{p.wins} wins · {p.losses} losses · {p.yellow_cards} yellow · {p.red_cards} red cards</Text></View>)}</View>
      <View style={s.card}><Text style={s.eyebrow}>COMMUNITY CHOICE · {year}</Text><Text style={s.h2}>Golden Ball</Text><Text style={s.muted}>One vote per account, calendar year and community. Change your vote until December 31, 23:59:59 UTC. Only verified active community members and the organizer can vote.</Text><Text style={s.body}>{ballot.total_votes} votes · {ballot.voting_open ? "Voting open" : futureSeason ? "Voting not open yet" : "Voting closed"}</Text>{!ballot.eligible_to_vote && <Text style={s.muted}>You can view results. Sign in with an eligible verified community account to vote.</Text>}{!ballot.voting_open && !futureSeason && <Text style={s.h2}>{ballot.winners.length ? `Winner${ballot.winners.length > 1 ? "s" : ""}: ${ballot.winners.map((p:any) => p.name).join(", ")}` : "No Golden Ball winner recorded."}</Text>}{!ballot.nominees.length && <Text style={s.muted}>No eligible nominees with an official appearance this year.</Text>}{ballot.nominees.map((p:any) => <View key={p.member_id} style={{gap:8,paddingVertical:12}}><Text style={s.h2}>{p.name}</Text><Text style={s.muted}>{p.votes} votes · {p.goals} goals · {p.assists} assists</Text>{ballot.my_vote === p.member_id && <Text style={s.body}>Your current vote</Text>}<Button title={`Vote for ${p.name}`} disabled={saving || !ballot.eligible_to_vote || !ballot.voting_open || ballot.my_vote === p.member_id} onPress={() => vote(p.member_id)}/></View>)}<Text accessibilityLiveRegion="polite" style={s.muted}>{saving ? "Saving your vote…" : saved ? "Your vote is saved." : ""}</Text>{data.organizer_id && <Button secondary title="Share season · invite votes" onPress={() => { void Share.share({message:`${process.env.EXPO_PUBLIC_WEB_URL || "https://roster-x.vercel.app"}/championships/season?organizer=${data.organizer_id}&year=${year}`}).catch(e => E(message(e))); }}/>}</View>
    </>}
  </Page>;
}
