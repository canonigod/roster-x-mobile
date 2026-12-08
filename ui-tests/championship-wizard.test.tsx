import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react-native";
import { ChampionshipWizard } from "../src/screens/championships/ChampionshipWizard";
import { supabase } from "../src/lib/supabase";
const mockNavigation = { replace: jest.fn(), navigate: jest.fn() };
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: {} }),
}));
jest.mock("../src/lib/auth", () => ({
  useAuth: () => ({ user: { id: "owner", email: "owner@example.test" } }),
}));
jest.mock("../src/lib/supabase", () => ({
  supabase: { rpc: jest.fn(), from: jest.fn() },
}));
const saved = {
  championship: {
    id: "saved-draft",
    name: "Sunday cup",
    status: "draft",
    version: 1,
  },
  teams: [
    { id: "red", name: "Team 1" },
    { id: "blue", name: "Team 2" },
  ],
  players: [],
  matches: [],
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
    organizer: true,
    scorekeeper: true,
    captain: false,
    member: true,
  },
};
beforeEach(() => {
  (supabase.from as jest.Mock).mockImplementation((table: string) => ({
    select: () => ({
      order: () =>
        Promise.resolve({
          data:
            table === "members"
              ? [
                  {
                    id: "alex",
                    team_id: null,
                    name: "Alex",
                    rating: 5,
                    role: "player",
                    email: "",
                    phone_number: "",
                    status: "priority",
                    avatar_path: null,
                  },
                ]
              : [],
          error: null,
        }),
    }),
  }));
  (supabase.rpc as jest.Mock).mockImplementation(async name => ({ data: name === "roster_match_players" ? [] : saved, error: null }));
});
async function teams() {
  await render(<ChampionshipWizard />);
  await fireEvent.changeText(
    screen.getByLabelText("Championship name"),
    "Sunday cup",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText("Teams & players");
  await fireEvent.press(
    screen.getByRole("button", { name: "Add championship side" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add championship side" }),
  );
}
async function review() {
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
}
test("two-team Best of 3 publishes real wizard choices through the RPC contract", async () => {
  await teams();
  await fireEvent.press(
    screen.getByRole("button", { name: "Two teams? Switch to Best of 3" }),
  );
  await review();
  await fireEvent.press(
    screen.getByRole("button", { name: "Publish championship" }),
  );
  await waitFor(() =>
    expect(mockNavigation.replace).toHaveBeenCalledWith("Championship", {
      id: "saved-draft",
    }),
  );
  const create = (supabase.rpc as jest.Mock).mock.calls.find(
    ([name]) => name === "championship_create",
  )[1].p_payload;
  expect(create).toEqual(
    expect.objectContaining({
      name: "Sunday cup",
      format: "best_of",
      teams: expect.any(Array),
      settings: expect.objectContaining({ best_of: 3 }),
    }),
  );
  expect(create.teams).toHaveLength(2);
  expect(create.request_id).toMatch(/^[\da-f-]{36}$/);
  expect(supabase.rpc).toHaveBeenCalledWith(
    "championship_command",
    expect.objectContaining({ p_id: "saved-draft", p_action: "publish" }),
  );
});
test("checked preview saves a draft and requests authoritative fixtures before publication", async () => {
  await teams();
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Generate checked schedule preview" }),
  );
  await waitFor(() =>
    expect(supabase.rpc).toHaveBeenCalledWith(
      "championship_command",
      expect.objectContaining({ p_action: "generate_schedule" }),
    ),
  );
  expect(
    (supabase.rpc as jest.Mock).mock.calls.some(
      ([_, args]) => args?.p_action === "publish",
    ),
  ).toBe(false);
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save draft" }));
  await waitFor(() =>
    expect(supabase.rpc).toHaveBeenCalledWith(
      "championship_command",
      expect.objectContaining({
        p_action: "set_teams",
        p_payload: {
          teams: expect.arrayContaining([
            expect.objectContaining({ id: "red" }),
            expect.objectContaining({ id: "blue" }),
          ]),
        },
      }),
    ),
  );
  expect(
    (supabase.rpc as jest.Mock).mock.calls.filter(
      ([name]) => name === "championship_create",
    ),
  ).toHaveLength(1);
});
test("the player picker excludes a player already registered on a competing side", async () => {
  await teams();
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Available player: Choose existing player",
    }),
  );
  await fireEvent.press(await screen.findByRole("button", { name: "Alex" }));
  await fireEvent.press(screen.getByRole("button", { name: "Add player" }));
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Available player: Choose existing player",
    }),
  );
  expect(screen.queryByRole("button", { name: "Alex" })).toBeNull();
});
test("two-team formats reject a third team before making a create request", async () => {
  await teams();
  await fireEvent.press(
    screen.getByRole("button", { name: "Two teams? Switch to Best of 3" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add championship side" }),
  );
  await review();
  await fireEvent.press(
    screen.getByRole("button", { name: "Publish championship" }),
  );
  await screen.findByText(/This format needs exactly two teams/);
  expect((supabase.rpc as jest.Mock).mock.calls.filter(([name]) => name !== "roster_match_players")).toHaveLength(0);
});

test('one roster with twelve players skips manual setup and publishes two six-player sides',async()=>{
 (supabase.from as jest.Mock).mockImplementation((table:string)=>({select:()=>({order:()=>Promise.resolve({data:table==='teams'?[{id:'cpf',name:'CPF',owner_id:'owner'}]:Array.from({length:12},(_,i)=>({id:`player-${i}`,team_id:'cpf',name:`Player ${i}`,rating:5,role:'player'})),error:null})})}));
 await render(<ChampionshipWizard/>);
 await waitFor(()=>expect(screen.getByRole('button',{name:'Auto-create two teams & review'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Auto-create two teams & review'}));
 expect(await screen.findByText('CPF Championship')).toBeTruthy();expect(screen.getByText('Red · 6 players · confirmed')).toBeTruthy();expect(screen.getByText('Blue · 6 players · confirmed')).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Publish championship'}));
 await waitFor(()=>expect(supabase.rpc).toHaveBeenCalledWith('championship_create',expect.objectContaining({p_payload:expect.objectContaining({format:'single_final',teams:expect.arrayContaining([expect.objectContaining({name:'Red',roster_id:'cpf',confirmed:true}),expect.objectContaining({name:'Blue',roster_id:'cpf',confirmed:true})])})})));
 const payload=(supabase.rpc as jest.Mock).mock.calls.find(([name])=>name==='championship_create')[1].p_payload;expect(payload.teams.map((t:any)=>t.players.length)).toEqual([6,6]);expect(new Set(payload.teams.flatMap((t:any)=>t.players.map((p:any)=>p.member_id))).size).toBe(12);
});

test('manual path creates two actual editable sides instead of only a planned count',async()=>{
 await render(<ChampionshipWizard/>);
 await fireEvent.press(await screen.findByRole('button',{name:'Choose teams manually'}));
 expect(screen.getByText(/2 of 2 planned teams/)).toBeTruthy();
});

test("manual championship publishes without a typed name and follows edited team names", async () => {
  await render(<ChampionshipWizard />);
  await fireEvent.press(screen.getByRole("button", { name: "Choose teams manually" }));
  await fireEvent.changeText(screen.getAllByLabelText("Team name (required)")[0], "Falcons");
  await review();
  expect(screen.getByText("Falcons vs Blue Championship")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Publish championship" }));
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith("championship_create", expect.objectContaining({ p_payload: expect.objectContaining({ name: "Falcons vs Blue Championship" }) })));
});
