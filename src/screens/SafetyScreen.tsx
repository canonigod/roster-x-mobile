import React, { useEffect, useState } from "react";
import { Text, View, Linking } from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";
import { Button, Field, Page, ErrorMessage, s } from "../components/ui";
import { safetyCommand } from "../lib/safety";
export function SafetyScreen() {
 const params = useRoute<any>().params; const nav = useNavigation<any>();
 const [state, setState] = useState<any>(); const [error,E]=useState(""); const [details,D]=useState(""); const [notice,N]=useState("");
 async function run(action:string, args:Record<string,unknown>={}) { try { E(""); await safetyCommand(action,args); setState(await safetyCommand("safety_state")); N("Saved."); if(action==="block_organizer") nav.navigate("PublicChampionships"); } catch(e:any) { E(e.message); } }
 useEffect(()=>{ safetyCommand("safety_state").then(setState).catch(e=>E(e.message)); },[]);
 return <Page><Text style={s.h1}>Safety and moderation</Text><Text style={s.body}>Report abusive names, descriptions, photos, harassment or other harmful content. Reports are reviewed by our moderation team. Block an organizer to hide their championships.</Text>{(process.env.EXPO_PUBLIC_SUPPORT_URL || "https://roster-x.vercel.app/support") && <Button title="Contact support" onPress={()=>Linking.openURL((process.env.EXPO_PUBLIC_SUPPORT_URL || "https://roster-x.vercel.app/support")! )}/>}<ErrorMessage error={error}/><Text style={s.body}>{notice}</Text>
 {params?.championshipId && <View style={s.card}><Field label="What happened? Include the photo or player involved (optional)" value={details} onChangeText={D} maxLength={2000} multiline/>{["harassment","hate","sexual","violence","photo","spam","other"].map(reason=><Button key={reason} title={`Report: ${reason}`} onPress={()=>run("report_content",{p_championship_id:params.championshipId,p_reason:reason,p_details:details})}/>)}{params.organizerId && <Button title="Block organizer" onPress={()=>run("block_organizer",{p_user_id:params.organizerId})}/>}</View>}
 <Text style={s.h2}>Blocked organizers</Text>{state?.blocks.map((b:any)=><Button key={b.blocked_id} title={`Unblock ${b.blocked_id}`} onPress={()=>run("unblock_organizer",{p_user_id:b.blocked_id})}/>)}
 <Text style={s.h2}>Your reports</Text>{state?.reports.map((r:any)=><Text style={s.body} key={r.id}>{r.reason}: {r.status}</Text>)}
 {state?.is_moderator && <><Text style={s.h2}>Moderation queue</Text>{state.queue.map((r:any)=><View style={s.card} key={r.id}><Text style={s.body}>{r.championship_id} · {r.reason}: {r.details} · {r.status}</Text>{r.championship_id && <Button title="Review championship" onPress={()=>nav.navigate("Championship",{id:r.championship_id})}/>}{["hide","dismiss","restore"].map(action=><Button key={action} title={action} onPress={()=>run("moderate_report",{p_report_id:r.id,p_action:action})}/>)}</View>)}</>}
 </Page>;
}
