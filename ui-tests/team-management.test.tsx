import React from "react";
import { Alert } from "react-native";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react-native";
import { TeamsScreen } from "../src/screens/TeamsScreen";
import { PlayerScreen } from "../src/screens/PlayerScreen";
import { getRosters, getAllPlayers, updateRoster, savePlayer, deletePlayer } from "../src/lib/data";
const mockNavigate = jest.fn(), mockGoBack = jest.fn();
jest.mock("@react-navigation/native", () => ({useNavigation: () => ({navigate: mockNavigate}), useFocusEffect: (effect: any) => require("react").useEffect(effect, [effect])}));
jest.mock("../src/lib/auth", () => ({useAuth: () => ({user: {id: "owner", email: "me@example.com"}})}));
jest.mock("../src/lib/data", () => ({getRosters: jest.fn(), getAllPlayers: jest.fn(), updateRoster: jest.fn(), createRoster: jest.fn(), photoUrl: jest.fn().mockResolvedValue(undefined), savePlayer: jest.fn(), deletePlayer: jest.fn()}));
jest.mock("../src/lib/photos", () => ({choosePhoto: jest.fn()}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
const team = {id: "team", owner_id: "owner", name: "CPF", location: "Old pitch", description: "Sunday team", owner_emails: ["me@example.com", "co@example.com"], logo_path: "existing.jpg"};
const player = {id: "p1", teamId: "team", name: "Alex", role: "player", rating: 5};
beforeEach(() => {jest.mocked(getRosters).mockResolvedValue([team]); jest.mocked(getAllPlayers).mockResolvedValue([player]); jest.mocked(savePlayer).mockResolvedValue(undefined); jest.mocked(deletePlayer).mockResolvedValue(undefined);});
test("owner edits existing team values and sees saved metadata", async () => {
  jest.mocked(updateRoster).mockImplementation(async (_id, _user, fields) => ({...team, ...fields}));
  await render(<TeamsScreen />);
  await fireEvent.press(await screen.findByRole("button", {name: "Edit team CPF"}));
  expect(screen.getByTestId("edit-team-modal")).toBeTruthy();
  expect(screen.getByLabelText("Location").props.value).toBe("Old pitch");
  expect(screen.getByLabelText("Other owner emails (optional, comma separated)").props.value).toBe("co@example.com");
  await fireEvent.changeText(screen.getByLabelText("Team name"), "New CPF");
  // Refetch returns the persisted record after save.
  jest.mocked(getRosters).mockResolvedValue([{...team, name: "New CPF"}]);
  await fireEvent.press(screen.getByRole("button", {name: "Save team"}));
  await waitFor(() => expect(updateRoster).toHaveBeenCalledWith("team", "owner", {name: "New CPF", location: "Old pitch", description: "Sunday team", owner_emails: ["me@example.com", "co@example.com"]}));
  await waitFor(() => expect(screen.getByRole("button", {name: "Edit team New CPF"})).toBeTruthy());
});
test("team player actions open the assigned editor, save changes, and confirm deletion", async () => {
  await render(<TeamsScreen />);
  await fireEvent.press(await screen.findByRole("button", {name: "Add player to CPF"}));
  expect(mockNavigate).toHaveBeenCalledWith("Player", {teamId: "team"});
  expect(screen.getByText("5/10")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", {name: "Edit / delete Alex"}));
  expect(mockNavigate).toHaveBeenCalledWith("Player", {teamId: "team", player});
  await cleanup();
  await render(<PlayerScreen navigation={{goBack: mockGoBack} as any} route={{params: {teamId: "team", player}} as any} />);
  await fireEvent.changeText(screen.getByLabelText("Name"), "Alex edited");
  await fireEvent.press(screen.getByRole("button", {name: "Save player"}));
  await waitFor(() => expect(savePlayer).toHaveBeenCalledWith("team", expect.objectContaining({id: "p1", name: "Alex edited"}), undefined));
  const alert = jest.spyOn(Alert, "alert");
  await fireEvent.press(screen.getByRole("button", {name: "Delete player"}));
  expect(deletePlayer).not.toHaveBeenCalled();
  await act(async () => { alert.mock.calls[0][2]![1].onPress!(); });
  await waitFor(() => expect(deletePlayer).toHaveBeenCalledWith("team", "p1"));
  alert.mockRestore();
});
test("invited co-owner can manage players but cannot edit team metadata", async () => {
  jest.mocked(getRosters).mockResolvedValue([{...team, owner_id: "someone-else"}]);
  await render(<TeamsScreen />);
  expect(await screen.findByRole("button", {name: "Add player to CPF"})).toBeTruthy();
  expect(screen.queryByRole("button", {name: "Edit team CPF"})).toBeNull();
});

test("invalid owners keep the edit form open and cancellation leaves the team unchanged", async () => {
  await render(<TeamsScreen />);
  await fireEvent.press(await screen.findByRole("button", {name: "Edit team CPF"}));
  await fireEvent.changeText(screen.getByLabelText("Other owner emails (optional, comma separated)"), "invalid");
  await fireEvent.press(screen.getByRole("button", {name: "Save team"}));
  expect(await screen.findByText("Use valid owner emails, up to 5 owners including you.")).toBeTruthy();
  expect(updateRoster).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", {name: "Cancel editing team"}));
  expect(screen.queryByRole("button", {name: "Save team"})).toBeNull();
  expect(screen.getByText("CPF")).toBeTruthy();
});
test("a new player saves to the preassigned team", async () => {
  await render(<PlayerScreen navigation={{goBack: mockGoBack} as any} route={{params: {teamId: "team"}} as any} />);
  await fireEvent.changeText(screen.getByLabelText("Name"), "New player");
  await fireEvent.changeText(screen.getByLabelText("Skill rating (0–10)"), "7");
  await fireEvent.press(screen.getByRole("button", {name: "Add player"}));
  await waitFor(() => expect(savePlayer).toHaveBeenCalledWith("team", expect.objectContaining({name: "New player", rating: 7}), undefined));
});

test("saving disables modal fields and keeps server errors inside the open editor", async () => {
  let rejectSave!: (error: Error) => void;
  jest.mocked(updateRoster).mockImplementation(() => new Promise((_resolve, reject) => { rejectSave = reject; }));
  await render(<TeamsScreen />);
  await fireEvent.press(await screen.findByRole("button", {name: "Edit team CPF"}));
  await fireEvent.press(screen.getByRole("button", {name: "Save team"}));
  expect(screen.getByLabelText("Team name").props.editable).toBe(false);
  expect(screen.getByRole("button", {name: "Cancel editing team"})).toBeDisabled();
  await act(async () => { rejectSave(new Error("Could not save team")); });
  expect(await screen.findByText("Could not save team")).toBeTruthy();
  expect(screen.getAllByText("Could not save team")).toHaveLength(1);
  expect(screen.getByTestId("edit-team-modal")).toBeTruthy();
  expect(screen.getByLabelText("Team name").props.editable).toBe(true);
});
