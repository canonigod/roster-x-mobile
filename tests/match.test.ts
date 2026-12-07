import test from "node:test";
import assert from "node:assert/strict";
import {
  generateMatch,
  validateMatchDetails,
  shareLines,
  prepareMatch,
} from "../src/lib/match.ts";

const players = [10, 9, 8, 7, 6].map((rating, i) => ({
  id: String(i),
  name: `Player ${i}`,
  role: "player",
  rating,
  availabilityStatus: "in" as const,
}));
test("balances teams without changing the original roster", () => {
  const before = JSON.stringify(players);
  const teams = generateMatch(players, 2, [
    { name: "Red", color: "#ff0000" },
    { name: "Blue", color: "#0000ff" },
  ]);
  assert.equal(teams.length, 2);
  assert.deepEqual(teams.map((t) => t.players.length).sort(), [2, 3]);
  assert.equal(
    new Set(teams.flatMap((t) => t.players.map((p) => p.id))).size,
    5,
  );
  assert.equal(JSON.stringify(players), before);
});
test("excludes unavailable players and rejects insufficient or invalid ratings", () => {
  const game = prepareMatch(
    {
      gameDate: "2026-12-05",
      gameLocation: "Pitch",
      gameTime: "19:00",
      matchFormat: "7v7",
      arrivalTime: "",
      playerFee: "120",
      gameNotes: "",
    },
    [...players, { ...players[0], id: "out", availabilityStatus: "out" }],
    2,
    [],
  );
  assert.equal(
    game.teams.flatMap((t) => t.players).some((p) => p.id === "out"),
    false,
  );
  assert.throws(() =>
    generateMatch([{ ...players[0], rating: NaN }, players[1]], 2, []),
  );
  assert.throws(() => generateMatch(players, 6, []));
});
test("validates real calendar dates and nonnegative fees", () => {
  assert.throws(() =>
    validateMatchDetails({
      gameDate: "2026-02-30",
      gameLocation: "Pitch",
      gameTime: "19:00",
      playerFee: "0",
    }),
  );
  assert.throws(() =>
    validateMatchDetails({
      gameDate: "2026-12-05",
      gameLocation: " ",
      gameTime: "19:00",
      playerFee: "0",
    }),
  );
  assert.throws(() =>
    validateMatchDetails({
      gameDate: "2026-12-05",
      gameLocation: "Pitch",
      gameTime: "19:00",
      playerFee: "-3",
    }),
  );
});
test("shared lineup includes match details and names but never ratings or private roster information", () => {
  const game = prepareMatch(
    {
      gameDate: "2026-12-05",
      gameLocation: "Central Park",
      gameTime: "19:00",
      matchFormat: "7v7",
      arrivalTime: "18:45",
      playerFee: "120",
      gameNotes: "Bring bibs",
    },
    players,
    2,
    [],
  );
  const lines = shareLines(game).join("\n");
  assert.match(lines, /Central Park/);
  assert.match(lines, /18:45/);
  assert.match(lines, /\$24.00 each/);
  assert.match(lines, /Bring bibs/);
  assert.match(lines, /Player 0/);
  assert.doesNotMatch(lines, /rating|\/10|email|phone/i);
});

test("strongest players are split across teams instead of repeatedly assigned to the first team", () => {
  const roster = [10, 9, 8, 7].map((rating, i) => ({
    id: String(i),
    name: `Player ${i}`,
    rating,
    role: "player",
  }));
  assert.deepEqual(
    generateMatch(roster, 2, []).map((t) =>
      t.players.reduce((sum, p) => sum + p.rating, 0),
    ),
    [17, 17],
  );
});

test('one twelve-player roster creates two confirmed six-player championship sides',async()=>{
 const {championshipSidesFromRoster}=await import('../src/lib/match.ts');
 const players=Array.from({length:12},(_,i)=>({id:`p${i}`,name:`Player ${i}`,rating:i%10,role:'player',teamId:'cpf'}));
 const sides=championshipSidesFromRoster({id:'cpf',name:'CPF'},[...players,{id:'other',name:'Other',rating:5,role:'player',teamId:'other'}]);
 assert.deepEqual(sides.map(t=>t.players.length),[6,6]);assert.equal(new Set(sides.flatMap(t=>t.players.map(p=>p.member_id))).size,12);assert.ok(sides.every(t=>t.confirmed&&t.roster_id==='cpf'));
 assert.throws(()=>championshipSidesFromRoster({id:'empty',name:'Empty'},players),/two players/);
});
