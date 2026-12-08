import { assignPositions } from "./lineup.ts";

export type Player = {
  id: string;
  name: string;
  rating: number;
  privateRating?: boolean;
  role: string;
  matchPosition?: string;
  teamId?: string | null;
  availabilityStatus?: "in" | "late" | "out";
  email?: string;
  phoneNumber?: string;
  status?: string;
  avatar?: string;
};
export type TeamDetail = { name: string; color: string };
export type Team = TeamDetail & { players: Player[] };
export type MatchDetails = {
  gameDate: string;
  gameLocation: string;
  gameTime: string;
  arrivalTime: string;
  matchFormat: string;
  playerFee: string;
  gameNotes: string;
};
export type Match = MatchDetails & {
  rosterId?: string | null;
  rosterName?: string;
  teams: Team[];
  players: Player[];
  numTeams: number;
};
export const teamDefaults: TeamDetail[] = [
  { name: "Red", color: "#ff0000" },
  { name: "Blue", color: "#0000ff" },
  { name: "Green", color: "#045201" },
  { name: "Yellow", color: "#ffff00" },
  { name: "Black", color: "#000000" },
  { name: "Orange", color: "#ffa500" },
  { name: "Purple", color: "#800080" },
  { name: "Cyan", color: "#00ffff" },
  { name: "Gray", color: "#808080" },
  { name: "White", color: "#ffffff" },
];
export function validateMatchDetails(
  details: Pick<
    MatchDetails,
    "gameDate" | "gameLocation" | "gameTime" | "playerFee"
  >,
) {
  const date = new Date(`${details.gameDate}T12:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(details.gameDate) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== details.gameDate
  )
    throw new Error("Enter a valid date in YYYY-MM-DD format.");
  if (!details.gameLocation.trim() || !details.gameTime.trim())
    throw new Error("Enter the location and time.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(details.gameTime))
    throw new Error("Enter a valid time in HH:mm format.");
  if (
    details.playerFee.trim() &&
    (!Number.isFinite(Number(details.playerFee)) ||
      Number(details.playerFee) < 0)
  )
    throw new Error("Pitch cost must be a positive number or zero.");
}
export function validatePlayer(player: Pick<Player, "name" | "rating">) {
  if (
    !player.name.trim() ||
    String(player.rating).trim() === "" ||
    !Number.isFinite(Number(player.rating)) ||
    Number(player.rating) < 0 ||
    Number(player.rating) > 10
  )
    throw new Error("Enter a name and a rating from 0 to 10.");
}
export function generateMatch(
  players: Player[],
  numTeams: number,
  details: TeamDetail[],
): Team[] {
  if (
    !Number.isInteger(numTeams) ||
    numTeams < 2 ||
    numTeams > 10 ||
    players.length < numTeams
  )
    throw new Error(
      "Choose 2 to 10 teams and at least one available player per team.",
    );
  players.forEach(validatePlayer);
  const teams = Array.from({ length: numTeams }, (_, i) => ({
    name: details[i]?.name.trim() || teamDefaults[i].name,
    color: details[i]?.color || teamDefaults[i].color,
    players: [] as Player[],
    ratingSum: 0,
    capacity:
      Math.floor(players.length / numTeams) +
      (i < players.length % numTeams ? 1 : 0),
  }));
  [...players]
    .sort((a, b) => Number(b.rating) - Number(a.rating))
    .forEach((player) => {
      const team = teams
        .filter((t) => t.players.length < t.capacity)
        .reduce((a, b) => (b.ratingSum < a.ratingSum ? b : a));
      team.players.push(player);
      team.ratingSum += Number(player.rating);
    });
  for (let pass = 0; pass < players.length; pass++) {
    let improved = false;
    for (let a = 0; a < teams.length; a++)
      for (let b = a + 1; b < teams.length; b++) {
        const left = teams[a],
          right = teams[b];
        for (let i = 0; i < left.players.length; i++)
          for (let j = 0; j < right.players.length; j++) {
            const diff = left.ratingSum - right.ratingSum;
            const transfer =
              Number(left.players[i].rating) - Number(right.players[j].rating);
            if (Math.abs(diff - 2 * transfer) < Math.abs(diff) - 0.000001) {
              [left.players[i], right.players[j]] = [
                right.players[j],
                left.players[i],
              ];
              left.ratingSum -= transfer;
              right.ratingSum += transfer;
              improved = true;
            }
          }
      }
    if (!improved) break;
  }
  return teams.map(({ name, color, players }) => ({ name, color, players: assignPositions(players) }));
}
export function prepareMatch(
  details: MatchDetails,
  players: Player[],
  count: number,
  teams: TeamDetail[],
): Match {
  validateMatchDetails(details);
  return {
    ...details,
    players,
    teams: generateMatch(
      players.filter((p) => p.availabilityStatus !== "out"),
      count,
      teams,
    ),
    numTeams: count,
  };
}
export function shareLines(game: Match): string[] {
  const available = game.players.filter((p) => p.availabilityStatus !== "out");
  const late = available.filter((p) => p.availabilityStatus === "late");
  return [
    game.gameLocation,
    `${game.gameDate} · ${game.gameTime}`,
    game.matchFormat,
    game.arrivalTime ? `Arrive: ${game.arrivalTime}` : "",
    Number(game.playerFee) > 0 && available.length
      ? `Pitch split: $${(Number(game.playerFee) / available.length).toFixed(2)} each`
      : "",
    late.length ? `Late: ${late.map((p) => p.name).join(", ")}` : "",
    game.gameNotes ? `Notes: ${game.gameNotes}` : "",
    ...game.teams.flatMap((t) => [
      `TEAM ${t.name}`,
      ...t.players.map(
        (p) =>
          `${p.name}${p.role && p.role !== "player" ? ` · ${p.role}` : ""}`,
      ),
    ]),
  ].filter(Boolean);
}

export function championshipSidesFromRoster(roster: {id:string;name:string}, players: Player[]) {
  const rosterPlayers = players.filter(player => player.teamId === roster.id);
  if (rosterPlayers.length < 2) throw new Error("Add at least two players to this roster first.");
  return generateMatch(rosterPlayers, 2, [{name:"Red",color:"#e55335"},{name:"Blue",color:"#4b88ee"}]).map(team => ({
    name: team.name, color: team.color, roster_id: roster.id, confirmed: true,
    players: team.players.map(player => ({member_id:player.id,name:player.name,role:player.role,is_substitute:false})),
  }));
}
