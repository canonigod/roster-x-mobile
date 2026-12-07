import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { SeasonScreen } from "../src/screens/championships/SeasonScreen";
import { loadSeason, voteSeason } from "../src/lib/season";
jest.mock("@react-navigation/native",()=>({useRoute:()=>({params:{year:2026,organizer:"community"}})}));
jest.mock("../src/lib/supabase",()=>({supabase:{}}));
jest.mock("../src/lib/auth",()=>({useAuth:()=>({user:{id:"user"}})}));
jest.mock("../src/lib/season",()=>({newestSeason:(_current:any,incoming:any)=>incoming,loadSeason:jest.fn(),voteSeason:jest.fn(),seasonSorts:["goals","assists","appearances","clean_sheets"],rankPlayers:(players:any[])=>players}));
const player={player_id:"p",member_id:"member",name:"Alex",goals:2,assists:1,appearances:2,clean_sheets:0,wins:1,losses:1,yellow_cards:0,red_cards:0,votes:1};
const bundle=(eligible:boolean)=>({organizer_id:"community",scopes:[{organizer_id:"community",label:"Sunday"}],years:[2025,2026],teams:[],players:[player],ballon_dor:{eligible_to_vote:eligible,voting_open:true,my_vote:null,nominees:[player],total_votes:1,winners:[]}});
beforeEach(()=>{(loadSeason as jest.Mock).mockResolvedValue(bundle(false));});
test("spectators see results but cannot vote, year selector requests new season",async()=>{
 await render(<SeasonScreen/>);await screen.findByText("Alex");expect(screen.getByRole("button",{name:"Vote for Alex"}).props.accessibilityState.disabled).toBe(true);await fireEvent.press(screen.getByRole("button",{name:"Season year: 2026"}));await fireEvent.press(screen.getByText("2025"));await waitFor(()=>expect(loadSeason).toHaveBeenLastCalledWith(2025,"community"));expect(voteSeason).not.toHaveBeenCalled();
});
test("eligible vote shows server-confirmed current selection",async()=>{
 (loadSeason as jest.Mock).mockResolvedValue(bundle(true));(voteSeason as jest.Mock).mockResolvedValue({...bundle(true),ballon_dor:{...bundle(true).ballon_dor,my_vote:"member"}});await render(<SeasonScreen/>);await screen.findByText("Alex");await fireEvent.press(screen.getByRole("button",{name:"Vote for Alex"}));await screen.findByText("Your current vote");expect(voteSeason).toHaveBeenCalledWith(2026,"community","member");expect(screen.getByText("Your vote is saved.")).toBeTruthy();
});
