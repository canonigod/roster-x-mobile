import test from "node:test";
import assert from "node:assert/strict";
import { saveMatch, loadMatch } from "../src/lib/savedMatch.ts";
const values = new Map<string, string>();
const store = {
  getItem: async (k: string) => values.get(k) ?? null,
  setItem: async (k: string, v: string) => {
    values.set(k, v);
  },
};
const game = {
  gameDate: "2026-12-05",
  gameLocation: "Pitch",
  gameTime: "19:00",
  arrivalTime: "",
  matchFormat: "Pickup",
  playerFee: "",
  gameNotes: "",
  teams: [],
  players: [],
  numTeams: 2,
};
test("saved games are isolated by account and malformed saves are ignored", async () => {
  await saveMatch(store, "one", game);
  assert.equal((await loadMatch(store, "one"))?.gameLocation, "Pitch");
  assert.equal(await loadMatch(store, "two"), null);
  values.set("savedGame:two", "broken");
  assert.equal(await loadMatch(store, "two"), null);
  values.set("savedGame:two", JSON.stringify({ ...game, teams: [null] }));
  assert.equal(await loadMatch(store, "two"), null);
});
test("save failures are propagated so the form is not discarded", async () => {
  await assert.rejects(
    saveMatch(
      {
        ...store,
        setItem: async () => {
          throw Error("full");
        },
      },
      "one",
      game,
    ),
    /full/,
  );
});
