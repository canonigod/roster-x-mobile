import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react-native";
import { captureRef, releaseCapture } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import { MatchResult } from "../src/components/MatchResult";
import type { Match } from "../src/lib/match";
jest.mock("react-native-view-shot", () => ({
  captureRef: jest.fn(),
  releaseCapture: jest.fn(),
}));
jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));
const game: Match = {
  gameDate: "2026-12-05",
  gameLocation: "Central Park",
  gameTime: "19:00",
  arrivalTime: "18:45",
  matchFormat: "7v7",
  playerFee: "20",
  gameNotes: "Bring bibs",
  numTeams: 2,
  players: [
    {
      id: "one",
      name: "Álex",
      rating: 9.8,
      role: "striker",
      email: "secret@test",
      phoneNumber: "555-1234",
    },
  ],
  teams: [
    {
      name: "Red",
      color: "#ff0000",
      players: [{ id: "one", name: "Álex", rating: 9.8, role: "striker" }],
    },
  ],
};
beforeEach(() => {
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  (captureRef as jest.Mock).mockResolvedValue("file:///lineup.png");
  (Sharing.shareAsync as jest.Mock).mockResolvedValue(undefined);
});
test("completed lineup shows full match information without any ratings or contacts", async () => {
  await render(<MatchResult game={game} />);
  expect(screen.getByText("Álex")).toBeTruthy();
  expect(screen.getByText("Arrive: 18:45")).toBeTruthy();
  expect(screen.getByText("Pitch split: $20.00 each")).toBeTruthy();
  expect(screen.queryByText(/9\.8|rating|secret@test|555-1234/i)).toBeNull();
});
test("failed saves keep the result visible and explain the failure", async () => {
  await render(
    <MatchResult
      game={game}
      onSave={async () => {
        throw Error("Storage is full");
      }}
    />,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save game" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("Storage is full"),
  );
  expect(screen.getByText("Álex")).toBeTruthy();
});

test("share button sends a PNG file to iOS and releases the temporary capture", async () => {
  await render(<MatchResult game={game} />);
  await fireEvent(screen.getByTestId("lineup-image"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 1200 } },
  });
  await fireEvent.press(
    screen.getByRole("button", { name: "Share lineup image" }),
  );
  await waitFor(() =>
    expect(Sharing.shareAsync).toHaveBeenCalledWith("file:///lineup.png", {
      mimeType: "image/png",
      UTI: "public.png",
      dialogTitle: "Share lineup image",
    }),
  );
  await waitFor(() =>
    expect(releaseCapture).toHaveBeenCalledWith("file:///lineup.png"),
  );
});
test("unavailable image sharing keeps the lineup visible and explains the issue", async () => {
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(false);
  await render(<MatchResult game={game} />);
  await fireEvent(screen.getByTestId("lineup-image"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 1200 } },
  });
  await fireEvent.press(
    screen.getByRole("button", { name: "Share lineup image" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Image sharing is unavailable/,
    ),
  );
  expect(screen.getByText("Álex")).toBeTruthy();
  expect(captureRef).not.toHaveBeenCalled();
});

test("lineup tab uses named colored pitch markers without photos or ratings", async()=>{
 await render(<MatchResult game={game}/>);
 await fireEvent.press(screen.getByRole("radio",{name:"Match view: Lineup"}));
 expect(screen.getByLabelText("Red pitch lineup")).toBeTruthy();
 expect(screen.getByText("Álex")).toBeTruthy();
 expect(screen.queryByText(/9\.8|secret@test|555-1234/)).toBeNull();
});
