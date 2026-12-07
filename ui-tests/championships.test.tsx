import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react-native";
import { ChampionshipScreen } from "../src/screens/championships/ChampionshipScreen";
import { supabase } from "../src/lib/supabase";
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
const mockChannel = { on: jest.fn(), subscribe: jest.fn() };
jest.mock("../src/lib/supabase", () => ({
  supabase: { rpc: jest.fn(), channel: jest.fn(), removeChannel: jest.fn() },
}));
jest.mock("@react-navigation/native", () => ({
  useRoute: () => ({ params: { id: "cup" } }),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock("../src/lib/auth", () => ({
  useAuth: () => ({ user: { id: "organizer" } }),
}));
jest.mock("react-native-view-shot", () => ({ captureRef: jest.fn() }));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
const bundle = (organizer = true, version = 1) => ({
  championship: {
    id: "cup",
    name: "Sunday cup",
    format: "best_of",
    status: "active",
    privacy: "private",
    version,
  },
  teams: [
    { id: "a", name: "Red" },
    { id: "b", name: "Blue" },
  ],
  players: [{ id: "pa", team_id: "a", name: "Alex" }],
  matches: [
    {
      id: "game",
      home_team_id: "a",
      away_team_id: "b",
      home_score: 0,
      away_score: 0,
      status: "first_half",
      round: 1,
      clock_elapsed_seconds: 120,
      clock_started_at: null,
      version: 1,
    },
  ],
  events: [],
  standings: [],
  statistics: [],
  awards: [],
  activity: [],
  invitations: [],
  members: [],
  rivalry: [],
  server_now: new Date().toISOString(),
  permissions: {
    organizer,
    scorekeeper: organizer,
    captain: false,
    member: true,
  },
});
beforeEach(async () => {
  await AsyncStorage.clear();
  mockChannel.on.mockReturnValue(mockChannel);
  mockChannel.subscribe.mockReturnValue(mockChannel);
  (supabase.channel as jest.Mock).mockReturnValue(mockChannel);
  (supabase.rpc as jest.Mock).mockResolvedValue({
    data: bundle(),
    error: null,
  });
});
async function openLive() {
  await render(<ChampionshipScreen />);
  await screen.findByText("Sunday cup");
  await fireEvent.press(
    screen.getAllByRole("button", { name: "Open match" })[0],
  );
}
test("spectators see the live clock and timeline without score controls", async () => {
  (supabase.rpc as jest.Mock).mockResolvedValue({
    data: bundle(false),
    error: null,
  });
  await openLive();
  expect(screen.getByText("2:00")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "+ Goal Red" })).toBeNull();
  expect(screen.getByText("Match timeline")).toBeTruthy();
});
test("a goal may omit scorer and assist, and failed retry preserves request ID", async () => {
  await openLive();
  await fireEvent.press(screen.getByRole("button", { name: "+ Goal Red" }));
  (supabase.rpc as jest.Mock).mockResolvedValueOnce({
    data: null,
    error: { message: "Network unavailable" },
  });
  await fireEvent.press(screen.getByRole("button", { name: "Save event" }));
  await screen.findByText(/This change has not been confirmed saved/);
  const first = (supabase.rpc as jest.Mock).mock.calls.find(
    ([name]) => name === "championship_command",
  )[1];
  expect(first.p_payload).toEqual(
    expect.objectContaining({
      kind: "goal",
      team_id: "a",
      player_id: null,
      assist_player_id: null,
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Retry unsaved change" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Saved for everyone.")).toBeTruthy(),
  );
  const commands = (supabase.rpc as jest.Mock).mock.calls.filter(
    ([name]) => name === "championship_command",
  );
  expect(commands[1][1].p_request_id).toBe(first.p_request_id);
});
test("authorized captain cannot control an unrelated match", async () => {
  const data = bundle(false);
  data.permissions = {
    ...data.permissions,
    scorekeeper: true,
    score_match_ids: [],
  } as any;
  (supabase.rpc as jest.Mock).mockResolvedValue({ data, error: null });
  await openLive();
  expect(screen.queryByRole("button", { name: "+ Goal Red" })).toBeNull();
});
test("realtime subscribes to every championship data source and reconnect reloads authoritative state", async () => {
  await render(<ChampionshipScreen />);
  await screen.findByText("Sunday cup");
  expect(mockChannel.on.mock.calls.map((c) => c[1].table)).toEqual(
    expect.arrayContaining([
      "championships",
      "championship_matches",
      "championship_events",
      "championship_players",
      "championship_awards",
      "championship_teams",
    ]),
  );
  const subscribe = mockChannel.subscribe.mock.calls[0][0];
  await act(async () => subscribe("SUBSCRIBED"));
  expect(supabase.rpc).toHaveBeenCalledWith("championship_state", {
    p_id: "cup",
  });
});

test("own goals credit the opposite side while retaining the own-goal player", async () => {
  await openLive();
  await fireEvent.press(screen.getByRole("button", { name: "+ Goal Red" }));
  await fireEvent.press(screen.getByRole("button", { name: "Event: goal" }));
  await fireEvent.press(screen.getByRole("button", { name: "own goal" }));
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Player (optional): No player recorded",
    }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Alex" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save event" }));
  await waitFor(() =>
    expect(supabase.rpc).toHaveBeenCalledWith(
      "championship_command",
      expect.objectContaining({
        p_payload: expect.objectContaining({
          kind: "own_goal",
          team_id: "b",
          player_id: "pa",
        }),
      }),
    ),
  );
});

test("a failed operation survives leaving and reopening the screen", async () => {
  const first = await render(<ChampionshipScreen />);
  await screen.findByText("Sunday cup");
  await fireEvent.press(
    screen.getAllByRole("button", { name: "Open match" })[0],
  );
  await fireEvent.press(screen.getByRole("button", { name: "+ Goal Red" }));
  (supabase.rpc as jest.Mock).mockResolvedValueOnce({
    data: null,
    error: { message: "Lost connection" },
  });
  await fireEvent.press(screen.getByRole("button", { name: "Save event" }));
  await screen.findByText(/This change has not been confirmed saved/);
  const original = (supabase.rpc as jest.Mock).mock.calls.find(
    ([name]) => name === "championship_command",
  )[1];
  await first.unmount();
  await render(<ChampionshipScreen />);
  await screen.findByRole("button", { name: "Retry unsaved change" });
  await fireEvent.press(
    screen.getByRole("button", { name: "Retry unsaved change" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Saved for everyone.")).toBeTruthy(),
  );
  const commands = (supabase.rpc as jest.Mock).mock.calls.filter(
    ([name]) => name === "championship_command",
  );
  expect(commands[1][1].p_request_id).toBe(original.p_request_id);
});

test("an older realtime reload cannot replace a newer score", async () => {
  await openLive();
  const newest = bundle(true, 4);
  newest.matches[0].home_score = 3;
  (supabase.rpc as jest.Mock).mockResolvedValueOnce({
    data: newest,
    error: null,
  });
  const reload = mockChannel.on.mock.calls.find(
    (c) => c[1].table === "championship_matches",
  )[2];
  await act(async () => reload());
  await screen.findByText("3 – 0");
  (supabase.rpc as jest.Mock).mockResolvedValueOnce({
    data: bundle(true, 2),
    error: null,
  });
  await act(async () => reload());
  expect(screen.getByText("3 – 0")).toBeTruthy();
});

test("running match time uses the server offset rather than the device clock", async () => {
  const data = bundle();
  const server = Date.now() + 60 * 60 * 1000;
  data.server_now = new Date(server).toISOString();
  data.matches[0].clock_started_at = new Date(
    server - 30000,
  ).toISOString() as any;
  (supabase.rpc as jest.Mock).mockResolvedValue({ data, error: null });
  await openLive();
  expect(screen.getByText("2:30")).toBeTruthy();
});

test.each(['first_half','completed'])('authorized scorer event editing respects match scope in %s',async(status)=>{
 const data=bundle(false);data.permissions={...data.permissions,scorekeeper:true,score_match_ids:['game']} as any;data.matches[0].status=status;data.events=[{id:'event',match_id:'game',kind:'goal',team_id:'a',player_id:'pa',elapsed_seconds:30,version:1}] as any;(supabase.rpc as jest.Mock).mockResolvedValue({data,error:null});await openLive();if(status==='first_half')expect(screen.getByRole('button',{name:'Edit event'})).toBeTruthy();else expect(screen.queryByRole('button',{name:'Edit event'})).toBeNull();
});

test('editing a completed shootout event preserves its exclusion from regulation goals',async()=>{
 const data=bundle();data.matches[0].status='completed';data.events=[{id:'event',match_id:'game',kind:'penalty_scored',team_id:'a',player_id:'pa',elapsed_seconds:2400,version:1,data:{shootout:true}}] as any;(supabase.rpc as jest.Mock).mockResolvedValue({data,error:null});await openLive();await fireEvent.press(screen.getByRole('button',{name:'Edit event'}));await fireEvent.press(screen.getByRole('button',{name:'Save event'}));await waitFor(()=>expect(supabase.rpc).toHaveBeenCalledWith('championship_command',expect.objectContaining({p_action:'edit_event',p_payload:expect.objectContaining({data:{shootout:true}})})));
});

test('a rejected tied finish clears the pending retry so extra time can start',async()=>{
 const {Alert}=require('react-native');const alert=jest.spyOn(Alert,'alert').mockImplementation(()=>{});const data=bundle();data.matches[0].status='second_half';(supabase.rpc as jest.Mock).mockResolvedValue({data,error:null});await openLive();await fireEvent.press(screen.getByRole('button',{name:'End match'}));expect((supabase.rpc as jest.Mock).mock.calls.some(([name])=>name==='championship_command')).toBe(false);(supabase.rpc as jest.Mock).mockResolvedValueOnce({data:null,error:{message:'A winner is required',code:'P0001'}});await act(async()=>{(alert.mock.calls[0][2] as any)[1].onPress()});await screen.findByText(/The server rejected this change/);expect(screen.queryByRole('button',{name:'Retry unsaved change'})).toBeNull();await fireEvent.press(screen.getByRole('button',{name:'Extra time'}));await waitFor(()=>expect(supabase.rpc).toHaveBeenCalledWith('championship_command',expect.objectContaining({p_action:'extra_time'})));expect(await AsyncStorage.getItem('championship-pending:organizer:cup')).toBeNull();alert.mockRestore();
});
test('organizer confirms permanent deletion and sees success; cancel sends nothing',async()=>{
 const {Alert}=require('react-native');const alert=jest.spyOn(Alert,'alert').mockImplementation(()=>{});
 (supabase.rpc as jest.Mock).mockImplementation(async(name:string,args:any)=>({data:name==='championship_command'&&args.p_action==='delete_championship'?{deleted:true}:bundle(),error:null}));
 await render(<ChampionshipScreen/>);await screen.findByText('Sunday cup');await fireEvent.press(screen.getByRole('button',{name:'View: matches'}));await fireEvent.press(screen.getByRole('button',{name:'manage'}));await fireEvent.press(screen.getByRole('button',{name:'Manage: Invitations'}));await fireEvent.press(screen.getByRole('button',{name:'Organizer actions'}));await fireEvent.press(screen.getByRole('button',{name:'Delete championship'}));expect((supabase.rpc as jest.Mock).mock.calls.filter(([name])=>name==='championship_command')).toHaveLength(0);
 await act(async()=>{(alert.mock.calls[0][2] as any)[1].onPress()});expect(await screen.findByText('Championship deleted.')).toBeTruthy();expect(supabase.rpc).toHaveBeenCalledWith('championship_command',expect.objectContaining({p_action:'delete_championship',p_payload:{confirm:true}}));expect(await AsyncStorage.getItem('championship-pending:organizer:cup')).toBeNull();alert.mockRestore();
});
