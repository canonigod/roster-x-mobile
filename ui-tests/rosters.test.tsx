import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { RosterScreen } from "../src/screens/RosterScreen";
import { CreateGameScreen } from "../src/screens/CreateGameScreen";
import { PlayerScreen } from "../src/screens/PlayerScreen";
import { getRosters, getAllPlayers, savePlayer } from "../src/lib/data";
const mockNavigate=jest.fn(), mockGoBack=jest.fn();
jest.mock("@react-navigation/native",()=>({
 useNavigation:()=>({navigate:mockNavigate}),
 useFocusEffect:(effect:any)=>require("react").useEffect(effect,[effect]),
 usePreventRemove:jest.fn(),
}));
jest.mock("@react-native-async-storage/async-storage",()=>require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("../src/lib/auth",()=>({useAuth:()=>({user:{id:"account",email:"me@example.com"}})}));
jest.mock("../src/lib/data",()=>({getRosters:jest.fn(),getAllPlayers:jest.fn(),savePlayer:jest.fn(),deletePlayer:jest.fn()}));
jest.mock("../src/components/GameDatePicker",()=>{const {TextInput}=require("react-native");return {GameDatePicker:({value,onChange}:any)=><TextInput accessibilityLabel="Date of the game" value={value} onChangeText={onChange}/>};});
jest.mock("react-native-safe-area-context",()=>require("react-native-safe-area-context/jest/mock").default);
jest.mock("react-native-view-shot",()=>({captureRef:jest.fn(),releaseCapture:jest.fn()}));
jest.mock("expo-sharing",()=>({isAvailableAsync:jest.fn(),shareAsync:jest.fn()}));
jest.mock("../src/lib/photos",()=>({choosePhoto:jest.fn()}));
const teams=[{id:"cpf",name:"CPF",owner_id:"account"},{id:"other",name:"Other",owner_id:"account"}];
const players=[{id:"global",name:"Global player",role:"player",rating:5,teamId:null},{id:"one",name:"CPF player",role:"player",rating:5,teamId:"cpf"},{id:"two",name:"Other player",role:"player",rating:5,teamId:"other"}];
beforeEach(()=>{jest.mocked(getRosters).mockResolvedValue(teams as any);jest.mocked(getAllPlayers).mockResolvedValue(players);jest.mocked(savePlayer).mockResolvedValue(undefined);});
test("Players page lists players across rosters and opens unassigned player creation",async()=>{
 await render(<RosterScreen/>);
 await waitFor(()=>expect(screen.getByText("CPF player")).toBeTruthy());
 expect(screen.getByText("Other player")).toBeTruthy();expect(screen.getByText("Global player")).toBeTruthy();
 await fireEvent.press(screen.getByRole("button",{name:"Add player"}));
 expect(mockNavigate).toHaveBeenCalledWith("Player",{teamId:null});
});
test("generator offers the selected roster plus global players and preserves manual match positions",async()=>{
 await render(<CreateGameScreen navigation={{dispatch:jest.fn()} as any} route={{} as any}/>);
 await fireEvent.changeText(screen.getByLabelText("Date of the game"),"2099-12-05");
 await fireEvent.changeText(screen.getByLabelText("Location of the game (required)"),"Pitch");
 await fireEvent.press(screen.getByLabelText("Time of the game (required)"));
 await fireEvent.press(screen.getByText("7:00 PM"));
 await fireEvent.press(screen.getByRole("button",{name:"Next"}));
 await fireEvent.press(screen.getByRole("button",{name:"Next"}));
 await waitFor(()=>expect(screen.getByRole("radio",{name:"Roster for this match: CPF"})).toBeTruthy());
 expect(screen.getByText(/Global player ·/)).toBeTruthy();expect(screen.queryByText(/CPF player ·/)).toBeNull();
 await fireEvent.press(screen.getByRole("radio",{name:"Roster for this match: CPF"}));
 expect(screen.getByText(/CPF player ·/)).toBeTruthy();expect(screen.queryByText(/Other player ·/)).toBeNull();
 await fireEvent.press(screen.getByText(/CPF player ·/));
 await fireEvent.press(screen.getByRole("radio",{name:"Match position for CPF player: GK"}));
 expect(screen.getByRole("radio",{name:"Match position for CPF player: GK",selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByRole("radio",{name:"Roster for this match: Other"}));
 expect(screen.queryByRole("radio",{name:"Match position for CPF player: GK"})).toBeNull();
 expect(screen.getByText(/Global player ·/)).toBeTruthy();expect(screen.getByText(/Other player ·/)).toBeTruthy();
});
test("editing a player can move them into the global pool",async()=>{
 await render(<PlayerScreen navigation={{goBack:mockGoBack} as any} route={{params:{teamId:"cpf",player:players[1]}} as any}/>);
 await waitFor(()=>expect(screen.getByRole("radio",{name:"Roster: CPF"})).toBeTruthy());
 await fireEvent.press(screen.getByRole("radio",{name:"Roster: Global pool (unassigned)"}));
 await fireEvent.press(screen.getByRole("button",{name:"Save player"}));
 await waitFor(()=>expect(savePlayer).toHaveBeenCalledWith(null,expect.objectContaining({id:"one"}),undefined));
 expect(mockGoBack).toHaveBeenCalled();
});
jest.mock('../src/lib/cloudMatch',()=>({saveCloudMatch:jest.fn()}));
