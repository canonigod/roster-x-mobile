export type MatchPosition = "GK" | "DEF" | "MID" | "FWD";
type LineupPlayer = { role?: string; matchPosition?: string };
const positions: MatchPosition[] = ["GK", "DEF", "MID", "FWD"];
const aliases: Record<string, MatchPosition> = {
  gk: "GK", goalkeeper: "GK", goalkeepers: "GK", keeper: "GK",
  def: "DEF", defender: "DEF", defenders: "DEF", "right-back": "DEF", "left-back": "DEF", "center-back": "DEF",
  mid: "MID", midfielder: "MID", midfielders: "MID", cdm: "MID",
  fwd: "FWD", forward: "FWD", forwards: "FWD", striker: "FWD", "left-winger": "FWD", "right-winger": "FWD",
};

function normalizePosition(value: unknown) {
  const key = String(value || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(aliases, key) ? aliases[key] : undefined;
}

export function assignPositions<T extends LineupPlayer>(players: T[]): (T & { matchPosition: MatchPosition })[] {
  const outfield = Math.max(0, players.length - 1);
  const targets = [players.length ? 1 : 0, Math.ceil(outfield * 0.35), Math.round(outfield * 0.4), 0];
  targets[3] = outfield - targets[1] - targets[2];
  const counts = [0, 0, 0, 0];
  const assigned = players.map((player) => {
    const position = normalizePosition(player.matchPosition) || normalizePosition(player.role);
    if (position) counts[positions.indexOf(position)]++;
    return { ...player, matchPosition: position };
  });
  return assigned.map((player) => {
    if (player.matchPosition) return player as T & { matchPosition: MatchPosition };
    const index = positions.reduce((best, _, current) =>
      targets[current] - counts[current] > targets[best] - counts[best] ? current : best, 0);
    counts[index]++;
    return { ...player, matchPosition: positions[index] };
  });
}

export function getLineup<T extends LineupPlayer>(players: T[]) {
  const assigned = assignPositions(players);
  const centers = { GK: 88, DEF: 67, MID: 43, FWD: 19 };
  const counts = Object.fromEntries(positions.map((position) =>
    [position, assigned.filter((player) => player.matchPosition === position).length])) as Record<MatchPosition, number>;
  const seen = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  return assigned.map((player) => {
    const position = player.matchPosition;
    const index = seen[position]++;
    const rows = Math.ceil(counts[position] / 6);
    const row = Math.floor(index / 6);
    const columns = Math.min(6, counts[position] - row * 6);
    return {
      player, position,
      x: ((index % 6) + 1) * 100 / (columns + 1),
      y: centers[position] + (rows > 1 ? (row / (rows - 1) - 0.5) * 16 : 0),
    };
  });
}
