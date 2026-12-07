import React from "react";
import { AccessibilityInfo } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { ChampionCelebration } from "../src/screens/championships/ChampionCelebration";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
jest.mock("react-native-view-shot",()=>({captureRef:jest.fn().mockResolvedValue("file://champion.png")}));
jest.mock("expo-sharing",()=>({isAvailableAsync:jest.fn().mockResolvedValue(true),shareAsync:jest.fn().mockResolvedValue(undefined)}));
jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("../src/lib/data", () => ({photoUrl:jest.fn()}));
const championship=(id:string)=>({id,name:"Sunday Cup",status:"completed",winner_team_id:"a",created_at:"2026-01-01"});
const winner={id:"a",name:"Alpha"};
beforeEach(()=>{jest.spyOn(AccessibilityInfo,"isReduceMotionEnabled").mockResolvedValue(false);});
test("spectator badge shares a PNG and refetches do not restart dismissed confetti",async()=>{
 const c=championship("spectator");const {rerender,unmount}=await render(<ChampionCelebration championship={c} winner={winner}/>);
 expect(await screen.findByTestId("champion-confetti", {includeHiddenElements:true})).toBeTruthy();await fireEvent.press(screen.getByRole("button",{name:"Dismiss celebration"}));
 await rerender(<ChampionCelebration championship={{...c,version:10}} winner={{...winner}}/>);expect(screen.queryByTestId("champion-confetti", {includeHiddenElements:true})).toBeNull();
 await fireEvent.press(screen.getByRole("button",{name:"Share champion badge"}));await waitFor(()=>expect(Sharing.shareAsync).toHaveBeenCalledWith("file://champion.png",expect.objectContaining({mimeType:"image/png"})));expect(captureRef).toHaveBeenCalledWith(expect.anything(),{format:"png",quality:1});
 await unmount();await render(<ChampionCelebration championship={c} winner={winner}/>);expect(screen.queryByTestId("champion-confetti", {includeHiddenElements:true})).toBeNull();
});
test("active state cannot celebrate a stale winner",async()=>{await render(<ChampionCelebration championship={{...championship("active"),status:"active"}} winner={winner}/>);expect(screen.queryByLabelText("Champion celebration")).toBeNull();});
test("reduced motion shows the badge without confetti",async()=>{jest.spyOn(AccessibilityInfo,"isReduceMotionEnabled").mockResolvedValue(true);await render(<ChampionCelebration championship={championship("reduce")} winner={winner}/>);expect(screen.getByRole("button",{name:"Share champion badge"})).toBeTruthy();expect(screen.queryByTestId("champion-confetti", {includeHiddenElements:true})).toBeNull();});
test("cross-year badge uses official match completion instead of creation year",async()=>{
 await render(<ChampionCelebration championship={{...championship("crossyear"),created_at:"2025-01-01",start_at:"2025-12-01",end_at:"2025-12-31"}} winner={winner} matches={[{id:"final",status:"completed",completed_at:"2026-01-10T12:00:00Z"},{id:"future",status:"scheduled",completed_at:"2027-01-01T00:00:00Z"}]}/>);expect(screen.getByText("CHAMPIONS · 2026")).toBeTruthy();
});
