import { useI18n } from "../lib/i18n";
import React, { useState } from "react";
import { Keyboard, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, s } from "./ui";
const timeLabel = (value: string) => {
 const [hour, minute] = value.split(":");
 return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "AM" : "PM"}`;
};
const options = Array.from({length:96},(_,index)=>`${String(Math.floor(index/4)).padStart(2,"0")}:${String(index%4*15).padStart(2,"0")}`);
export function GameTimePicker({label,value,onChange,optional=false}:{label:string;value:string;onChange:(value:string)=>void;optional?:boolean}){
  const { t: tr } = useI18n();
 const [open,setOpen]=useState(false);
 return <View style={{gap:8}}>
  <Text style={s.label}>{label}</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{text:value ? timeLabel(value) : "Select time"}} accessibilityState={{expanded:open}} style={s.input} onPress={()=>{Keyboard.dismiss();setOpen(true);}}>
   <Text style={s.body}>{value ? timeLabel(value) : tr("Select time")} ▾</Text>
  </Pressable>
  {open && <Modal transparent animationType="fade" onRequestClose={()=>setOpen(false)}>
   <SafeAreaView style={{flex:1,backgroundColor:"#0009",justifyContent:"center",padding:16}}>
    <View accessibilityViewIsModal style={[s.card,{width:"100%",maxWidth:420,maxHeight:"85%",alignSelf:"center"}]}>
     <Text style={s.h2}>{label}</Text>
     <ScrollView contentContainerStyle={{gap:4}}>
      {optional && <Pressable accessibilityRole="radio" accessibilityState={{selected:!value}} style={s.input} onPress={()=>{onChange("");setOpen(false);}}><Text style={s.body}>{tr("Not set")}</Text></Pressable>}
      {options.map(option=><Pressable key={option} accessibilityRole="radio" accessibilityState={{selected:value===option}} style={s.input} onPress={()=>{onChange(option);setOpen(false);}}><Text style={s.body}>{timeLabel(option)}</Text></Pressable>)}
     </ScrollView>
     <Button title={tr("Cancel")} secondary onPress={()=>setOpen(false)}/>
    </View>
   </SafeAreaView>
  </Modal>}
 </View>;
}
