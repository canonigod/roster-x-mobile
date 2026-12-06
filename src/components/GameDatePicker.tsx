import React from "react";
import { View, Text } from "react-native";
import { Host, DateTimePicker } from "@expo/ui/jetpack-compose";
import { s } from "./ui";
export function GameDatePicker({value,onChange}:{value:string;onChange:(value:string)=>void}){
 return <View style={{gap:8}}><Text style={s.label}>Date of the game</Text><Host matchContents><DateTimePicker initialDate={value?`${value}T12:00:00`:undefined} displayedComponents="date" variant="picker" onDateSelected={date=>{if(date)onChange(`${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}`);}}/></Host></View>;
}
