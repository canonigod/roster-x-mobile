import React from "react";
import { View, Text } from "react-native";
import { Host, DatePicker } from "@expo/ui/swift-ui";
import { datePickerStyle } from "@expo/ui/swift-ui/modifiers";
import { s } from "./ui";
export function GameDatePicker({value,onChange}:{value:string;onChange:(value:string)=>void}){
 return <View style={{gap:8}}><Text style={s.label}>Date of the game</Text><Host matchContents colorScheme="dark"><DatePicker title="Date of the game" selection={value?new Date(`${value}T12:00:00`):new Date()} displayedComponents={['date']} modifiers={[datePickerStyle('graphical')]} onDateChange={date=>onChange(`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`)}/></Host></View>;
}
