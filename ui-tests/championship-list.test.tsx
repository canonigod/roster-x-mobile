import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react-native";
import { ChampionshipsScreen } from "../src/screens/championships/ChampionshipsScreen";
import { NotificationsScreen } from "../src/screens/championships/NotificationsScreen";
import { RosterInvitationProvider } from "../src/lib/rosterInvitations";
import { supabase } from "../src/lib/supabase";
let mockUser: any = { id: "owner" };
const mockNavigation = { navigate: jest.fn() };
const mockChannel = { on: jest.fn(), subscribe: jest.fn() };
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: {} }),
  useFocusEffect: (effect: any) => {
    require("react").useEffect(effect, [effect]);
  },
}));
jest.mock("../src/lib/auth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("../src/lib/supabase", () => ({
  supabase: { rpc: jest.fn(), channel: jest.fn(), removeChannel: jest.fn() },
}));
beforeEach(() => {
  mockUser = { id: "owner" };
  mockChannel.on.mockReturnValue(mockChannel);
  mockChannel.subscribe.mockReturnValue(mockChannel);
  (supabase.channel as jest.Mock).mockReturnValue(mockChannel);
  (supabase.rpc as jest.Mock).mockImplementation((name: string) =>
    Promise.resolve({
      error: null,
      data:
        name === "championship_list"
          ? [
              {
                id: "cup",
                name: "Sunday cup",
                status: "active",
                format: "league",
                team_count: 6,
                user_role: "organizer",
              },
              {
                id: "final",
                name: "Summer final",
                status: "completed",
                format: "single_final",
                team_count: 2,
                user_role: "player",
              },
            ]
          : { notifications: [], preferences: {} },
    }),
  );
});
test("search and role filters apply to server championship cards", async () => {
  await render(<ChampionshipsScreen />);
  await screen.findByText("Sunday cup");
  await fireEvent.changeText(
    screen.getByLabelText("Search championships"),
    "Summer",
  );
  expect(screen.queryByText("Sunday cup")).toBeNull();
  expect(screen.getByText("Summer final")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Search championships"), "");
  await fireEvent.press(screen.getByRole("button", { name: "Show: all" }));
  await fireEvent.press(screen.getByRole("button", { name: "organizer" }));
  expect(screen.getByText("Sunday cup")).toBeTruthy();
  expect(screen.queryByText("Summer final")).toBeNull();
});
test("unauthenticated spectators may browse but cannot create or join", async () => {
  mockUser = null;
  await render(<ChampionshipsScreen />);
  await screen.findByText("Sunday cup");
  expect(
    screen.queryByRole("button", { name: "Create championship" }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Join championship" }),
  ).toBeNull();
  await fireEvent.press(
    screen.getAllByRole("button", { name: "Open championship" })[0],
  );
  expect(mockNavigation.navigate).toHaveBeenCalledWith("Championship", {
    id: "cup",
  });
});
test("the championships shortcut opens the central notification inbox", async () => {
  await render(<ChampionshipsScreen />);
  await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith("Notifications");
});

test("notification preferences send the exact server kind", async () => {
  await render(<NotificationsScreen />);
  await screen.findByText("Match updates");
  await fireEvent(
    screen.getByLabelText("upcoming match reminder"),
    "valueChange",
    false,
  );
  await waitFor(() =>
    expect(supabase.rpc).toHaveBeenCalledWith(
      "championship_notification_command",
      {
        p_action: "preferences",
        p_payload: { upcoming_match_reminder: false },
      },
    ),
  );
  expect(
    mockChannel.on.mock.calls.some(
      (c) =>
        c[1].table === "championship_notifications" &&
        c[1].filter === "user_id=eq.owner",
    ),
  ).toBe(true);
});

test("an existing roster invitation can be accepted in Notifications", async () => {
  (supabase.rpc as jest.Mock).mockImplementation((name: string, args) => Promise.resolve({
    error: null,
    data: name === "roster_sharing"
      ? args.p_action === "inbox"
        ? [{ id: "roster-1", name: "Sunday Soccer", role: "organizer" }]
        : { saved: true }
      : { notifications: [], preferences: {} },
  }));
  await render(<RosterInvitationProvider><NotificationsScreen /></RosterInvitationProvider>);
  await screen.findByText("Sunday Soccer · Organizer");
  await fireEvent.press(screen.getByRole("button", { name: "Join roster" }));
  expect(await screen.findByText("Roster joined")).toBeTruthy();
  expect(screen.queryByText("Sunday Soccer · Organizer")).toBeNull();
  expect(supabase.rpc).toHaveBeenCalledWith("roster_sharing", {
    p_action: "accept", p_roster: "roster-1", p_email: null, p_role: null,
  });
});
