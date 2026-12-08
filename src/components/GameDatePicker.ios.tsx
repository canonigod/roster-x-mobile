import { useI18n } from "../lib/i18n";
import React, { useState } from "react";
import { View, Text, Pressable, Modal, Keyboard, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Host, DatePicker } from "@expo/ui/swift-ui";
import { datePickerStyle } from "@expo/ui/swift-ui/modifiers";
import { s, Button } from "./ui";
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export function GameDatePicker({value,onChange}:{value:string;onChange:(value:string)=>void}){
  const { t: tr } = useI18n();
 const [open,setOpen]=useState(false);
 const [draft,setDraft]=useState(value);
 return <View style={{gap:8}}>
  <Text style={s.label}>{tr("Date of the game")}</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={tr("Date of the game")} accessibilityValue={{text:value || "Select date"}} accessibilityState={{expanded:open}} style={s.input} onPress={()=>{Keyboard.dismiss();setDraft(value || localDate(new Date()));setOpen(true);}}><Text style={s.body}>{value || "Select date"}</Text></Pressable>
  {open && <Modal transparent animationType="fade" onRequestClose={()=>setOpen(false)}>
   <SafeAreaView style={{flex:1,backgroundColor:"#0009",justifyContent:"center",padding:16}}>
    <View accessibilityViewIsModal style={[s.card,{width:"100%",maxWidth:420,maxHeight:"100%",alignSelf:"center"}]}>
     <Text style={s.h2}>{tr("Date of the game")}</Text>
     <ScrollView bounces={false} contentContainerStyle={{flexGrow:1}}><Host matchContents colorScheme="dark"><DatePicker title={tr("Date of the game")} selection={new Date(`${draft}T12:00:00`)} displayedComponents={['date']} modifiers={[datePickerStyle('graphical')]} onDateChange={date=>setDraft(localDate(date))}/></Host></ScrollView>
     <View style={s.between}><Button title={tr("Cancel")} secondary onPress={()=>setOpen(false)}/><Button title={tr("Done")} onPress={()=>{onChange(draft);setOpen(false);}}/></View>
    </View>
   </SafeAreaView>
  </Modal>}
 </View>;
}
