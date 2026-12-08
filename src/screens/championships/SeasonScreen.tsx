import { useI18n } from "../../lib/i18n";
import React, { useEffect, useRef, useState } from "react";
import { Share, Text, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { Page, Button, Busy, ErrorMessage, message, useChampionshipStyles } from "./ui";
import { Select } from "./parts";
import { useAuth } from "../../lib/auth";
import { loadSeason, voteSeason, rankPlayers, seasonSorts, newestSeason } from "../../lib/season";
export function SeasonScreen() {
  const { t: tr } = useI18n();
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
    <Text style={s.eyebrow}>{tr("THE YEAR IN PLAY")}</Text><Text style={s.h1}>{tr("Season stats")}</Text>
    <Text style={s.muted}>{tr("Official completed and forfeit championship fixtures. Calendar years, grouped in each championship’s time zone.")}</Text>
    <Select label={tr("Season year")} value={String(year)} options={years.map(y => ({label:String(y),value:String(y)}))} onChange={v => Y(Number(v))}/>
    <Select label={tr("Community")} value={organizer || data?.organizer_id || ""} options={(data?.scopes || []).map((c:any) => ({label:c.label,value:c.organizer_id}))} onChange={O}/>
    <ErrorMessage error={error}/>{error ? <Button secondary title={tr("Retry")} onPress={() => Retry(x => x+1)}/> : null}
    {loading && <Busy/>}
    {data && <>
      <Button secondary title={tr("Refresh season")} onPress={() => Retry(x => x+1)}/>
      <View style={s.card}><Text style={s.h2}>{tr("Team honours")}</Text>{!data.teams.length && <Text style={s.muted}>{tr("No official team results this year.")}</Text>}{data.teams.map((t:any,i:number) => <View key={t.team_key} style={{gap:6,paddingVertical:12}}><Text style={s.body}>{i+1}. {t.name} · {t.wins}{tr(" wins · ")}{t.titles}{tr(" titles")}</Text><Text style={s.muted}>{t.played}{tr(" played · ")}{t.draws}{tr(" draws · ")}{t.losses}{tr(" losses · ")}{t.goals_for}–{t.goals_against}{tr(" goals")}</Text></View>)}</View>
      <View style={s.card}><Text style={s.h2}>{tr("Player leaderboard")}</Text><Select label={tr("Rank players by")} value={sort} options={seasonSorts.map(x => ({label:x.replaceAll("_"," "),value:x}))} onChange={S}/>{!data.players.length && <Text style={s.muted}>{tr("No recorded player appearances this year.")}</Text>}{rankPlayers(data.players,sort).map((p:any,i:number) => <View key={p.player_id} style={{gap:6,paddingVertical:12}}><Text style={s.body}>{i+1}. {p.name} · {p[sort]} {sort.replaceAll("_"," ")}</Text><Text style={s.muted}>{p.goals}{tr(" goals · ")}{p.assists}{tr(" assists · ")}{p.appearances}{tr(" appearances · ")}{p.clean_sheets}{tr(" clean sheets")}</Text><Text style={s.muted}>{p.wins}{tr(" wins · ")}{p.losses}{tr(" losses · ")}{p.yellow_cards}{tr(" yellow · ")}{p.red_cards}{tr(" red cards")}</Text></View>)}</View>
      <View style={s.card}><Text style={s.eyebrow}>{tr("COMMUNITY CHOICE · ")}{year}</Text><Text style={s.h2}>{tr("Golden Ball")}</Text><Text style={s.muted}>{tr("One vote per account, calendar year and community. Change your vote until December 31, 23:59:59 UTC. Only verified active community members and the organizer can vote.")}</Text><Text style={s.body}>{ballot.total_votes}{tr(" votes · ")}{ballot.voting_open ? tr("Voting open") : futureSeason ? "Voting not open yet" : "Voting closed"}</Text>{!ballot.eligible_to_vote && <Text style={s.muted}>{tr("You can view results. Sign in with an eligible verified community account to vote.")}</Text>}{!ballot.voting_open && !futureSeason && <Text style={s.h2}>{ballot.winners.length ? tr("Winner{value0}: {value1}", {value0: (ballot.winners.length > 1 ? "s" : ""), value1: (ballot.winners.map((p:any) => p.name).join(", "))}) : tr("No Golden Ball winner recorded.")}</Text>}{!ballot.nominees.length && <Text style={s.muted}>{tr("No eligible nominees with an official appearance this year.")}</Text>}{ballot.nominees.map((p:any) => <View key={p.member_id} style={{gap:8,paddingVertical:12}}><Text style={s.h2}>{p.name}</Text><Text style={s.muted}>{p.votes}{tr(" votes · ")}{p.goals}{tr(" goals · ")}{p.assists}{tr(" assists")}</Text>{ballot.my_vote === p.member_id && <Text style={s.body}>{tr("Your current vote")}</Text>}<Button title={tr("Vote for {value0}", {value0: (p.name)})} disabled={saving || !ballot.eligible_to_vote || !ballot.voting_open || ballot.my_vote === p.member_id} onPress={() => vote(p.member_id)}/></View>)}<Text accessibilityLiveRegion="polite" style={s.muted}>{saving ? tr("Saving your vote…") : saved ? "Your vote is saved." : ""}</Text>{data.organizer_id && <Button secondary title={tr("Share season · invite votes")} onPress={() => { void Share.share({message:tr("{value0}/championships/season?organizer={value1}&year={value2}", {value0: (process.env.EXPO_PUBLIC_WEB_URL || "https://roster-x.vercel.app"), value1: (data.organizer_id), value2: (year)})}).catch(e => E(message(e))); }}/>}</View>
    </>}
  </Page>;
}
