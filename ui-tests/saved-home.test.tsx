import React from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { HomeScreen } from "../src/screens/HomeScreen";
jest.mock("@react-native-async-storage/async-storage",()=>require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("@react-navigation/native",()=>({useNavigation:()=>({navigate:jest.fn()}),useFocusEffect:(effect:any)=>require("react").useEffect(effect,[effect])}));
jest.mock("../src/lib/auth",()=>({useAuth:()=>({user:{id:"account"}})}));
jest.mock("../src/components/TwoPanePage",()=>{const {View}=require("react-native");return {TwoPanePage:({primary,secondary}:any)=><View>{primary}{secondary}</View>};});
jest.mock("react-native-safe-area-context",()=>require("react-native-safe-area-context/jest/mock").default);
jest.mock("react-native-view-shot",()=>({captureRef:jest.fn(),releaseCapture:jest.fn()}));
jest.mock("expo-sharing",()=>({isAvailableAsync:jest.fn(),shareAsync:jest.fn()}));
const match={gameDate:"2099-12-05",gameTime:"19:00",gameLocation:"Saved pitch",arrivalTime:"",matchFormat:"7v7",playerFee:"",gameNotes:"",numTeams:2,players:[],teams:[]};
beforeEach(async()=>{await AsyncStorage.clear();});
test("saved match replaces the home promotion and can be deleted",async()=>{
 await AsyncStorage.setItem("savedGame:account",JSON.stringify(match));
 await render(<HomeScreen/>);
 await waitFor(()=>expect(screen.getByText("Match Details")).toBeTruthy());
 expect(screen.queryByText("Generate teams →")).toBeNull();
 expect(screen.queryByText("Your team generator")).toBeNull();
 await fireEvent.press(screen.getByRole("button",{name:"Delete saved match"}));
 await waitFor(()=>expect(screen.getByText("Generate teams →")).toBeTruthy());
 expect(await AsyncStorage.getItem("savedGame:account")).toBeNull();
});
test("expired matches are removed when home opens",async()=>{
 await AsyncStorage.setItem("savedGame:account",JSON.stringify({...match,gameDate:"2020-01-01"}));
 await render(<HomeScreen/>);
 await waitFor(()=>expect(AsyncStorage.removeItem).toHaveBeenCalledWith("savedGame:account"));
 expect(screen.queryByText("Match Details")).toBeNull();
 expect(screen.getByText("Generate teams →")).toBeTruthy();
});

test("home waits for storage before displaying the generator",async()=>{
 let resolve!: (value:string|null)=>void;
 jest.mocked(AsyncStorage.getItem).mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));
 await render(<HomeScreen/>);
 expect(screen.queryByText("Generate teams →")).toBeNull();
 await act(async()=>resolve(JSON.stringify(match)));
 expect(screen.getByText("Match Details")).toBeTruthy();
 expect(screen.queryByText("Generate teams →")).toBeNull();
});
jest.mock('../src/lib/cloudMatch',()=>{
 const local=jest.requireActual('../src/lib/savedMatch');const module=require('@react-native-async-storage/async-storage');const storage=module.default||module;
 return {loadCloudMatch:(id:string)=>local.loadMatch(storage,id),deleteCloudMatch:(id:string)=>local.deleteMatch(storage,id)};
});
