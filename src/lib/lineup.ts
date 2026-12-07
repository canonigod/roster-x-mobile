export type MatchPosition = "GK" | "DEF" | "CDM" | "MID" | "FWD";
type LineupPlayer = { role?: string; matchPosition?: string };
const positions: MatchPosition[] = ["GK", "DEF", "CDM", "MID", "FWD"];
const aliases: Record<string, MatchPosition> = {
  gk: "GK", goalkeeper: "GK", goalkeepers: "GK", keeper: "GK",
  def: "DEF", defender: "DEF", defenders: "DEF", "right-back": "DEF", "left-back": "DEF", "center-back": "DEF",
  mid: "MID", midfielder: "MID", midfielders: "MID", cdm: "CDM",
  fwd: "FWD", forward: "FWD", forwards: "FWD", striker: "FWD", "left-winger": "FWD", "right-winger": "FWD",
};

function normalizePosition(value: unknown) {
  const key = String(value || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(aliases, key) ? aliases[key] : undefined;
}

export function assignPositions<T extends LineupPlayer>(players: T[]): (T & { matchPosition: MatchPosition })[] {
  const outfield = Math.max(0, players.length - 1);
  const targets = [players.length ? 1 : 0, Math.ceil(outfield * 0.35), 0, Math.round(outfield * 0.4), 0];
  targets[4] = outfield - targets[1] - targets[3];
  const counts = [0, 0, 0, 0, 0];
  const assigned = players.map((player) => {
    const position = normalizePosition(player.matchPosition) || normalizePosition(player.role);
    if (position) counts[positions.indexOf(position)]++;
    return { ...player, matchPosition: position };
  });
  const result = assigned.map((player) => {
    if (player.matchPosition) return player as T & { matchPosition: MatchPosition };
    const index = positions.reduce((best, _, current) =>
      targets[current] - counts[current] > targets[best] - counts[best] ? current : best, 0);
    counts[index]++;
    return { ...player, matchPosition: positions[index] };
  });
  if (result.length && !result.some(player => player.matchPosition === "GK")) {
    const defender = result.findIndex(player => player.matchPosition === "DEF");
    result[defender < 0 ? 0 : defender].matchPosition = "GK";
  }
  return result;
}

export function getLineup<T extends LineupPlayer>(players: T[], maxColumns = 4) {
  const columns = Math.max(1, Math.min(6, Math.floor(maxColumns) || 4));
  const assigned = assignPositions(players);
  const order: MatchPosition[] = ["FWD", "MID", "CDM", "DEF", "GK"];
  const counts = Object.fromEntries(order.map(position => [position,
    assigned.filter(player => player.matchPosition === position).length])) as Record<MatchPosition, number>;
  const offsets = {} as Record<MatchPosition, number>;
  let rowCount = 0;
  for (const position of order) {
    offsets[position] = rowCount;
    rowCount += position === "CDM" && !counts.CDM ? 0 : Math.max(1, Math.ceil(counts[position] / columns));
  }
  const seen = { GK: 0, DEF: 0, CDM: 0, MID: 0, FWD: 0 };
  return assigned.map(player => {
    const position = player.matchPosition;
    const index = seen[position]++;
    const row = Math.floor(index / columns);
    const rowColumns = Math.min(columns, counts[position] - row * columns);
    return { player, position, rowCount,
      x: ((index % columns) + 1) * 100 / (rowColumns + 1),
      y: 12 + (offsets[position] + row) * 73 / Math.max(1, rowCount - 1),
    };
  });
}
