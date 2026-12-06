import test from "node:test";
import assert from "node:assert/strict";
import { saveMatch, loadMatch, matchExpiresAt, isMatchExpired, deleteMatch } from "../src/lib/savedMatch.ts";
const values = new Map<string, string>();
const store = {
  getItem: async (k: string) => values.get(k) ?? null,
  setItem: async (k: string, v: string) => {
    values.set(k, v);
  },
};
const game = {
  gameDate: "2099-12-05",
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

test("expiry is exactly 24 hours after kickoff and expired saves are removed",async()=>{
 const match={...game,gameDate:"2020-01-01",gameTime:"19:30"};
 const kickoff=new Date("2020-01-01T19:30:00").getTime();
 assert.equal(matchExpiresAt(match),kickoff+86400000);
 assert.equal(isMatchExpired(match,kickoff+86400000-1),false);
 assert.equal(isMatchExpired(match,kickoff+86400000),true);
 await saveMatch(store,"expired",match);
 assert.equal(await loadMatch(store,"expired"),null);
 assert.equal(values.get("savedGame:expired"),"");
 await saveMatch(store,"delete",game);await deleteMatch(store,"delete");
 assert.equal(await loadMatch(store,"delete"),null);
});

test("legacy AM/PM kickoff times remain readable and invalid calendar dates expire",async()=>{
 const legacy={...game,gameTime:"7:00 PM"};
 await saveMatch(store,"legacy",legacy);
 assert.equal((await loadMatch(store,"legacy"))?.gameTime,"7:00 PM");
 assert.equal(matchExpiresAt(legacy),matchExpiresAt(game));
 assert.equal(Number.isNaN(matchExpiresAt({...game,gameDate:"2099-02-30"})),true);
});
