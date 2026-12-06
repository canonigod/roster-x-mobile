import type { Match } from "./match.ts";
type Storage = {
  getItem(key: string): Promise<string | null>;
  removeItem?(key: string): Promise<void>;
  setItem(key: string, value: string): Promise<void>;
};
export async function loadMatch(
  storage: Storage,
  userId: string,
): Promise<Match | null> {
  try {
    const value = await storage.getItem(`savedGame:${userId}`);
    if (!value) return null;
    const game = JSON.parse(value);
    if (
      !game ||
      typeof game.gameDate !== "string" ||
      typeof game.gameLocation !== "string" ||
      typeof game.gameTime !== "string" ||
      !Array.isArray(game.players) ||
      !game.players.every((p: unknown) => p && typeof p === "object") ||
      !Array.isArray(game.teams) ||
      !game.teams.every(
        (t: Match["teams"][number]) =>
          t &&
          typeof t.name === "string" &&
          Array.isArray(t.players) &&
          t.players.every((p) => p && typeof p.name === "string"),
      )
    )
      return null;
    if (isMatchExpired(game)) { await deleteMatch(storage,userId); return null; }
    return game;
  } catch {
    return null;
  }
}
export async function saveMatch(
  storage: Storage,
  userId: string,
  match: Match,
) {
  await storage.setItem(`savedGame:${userId}`, JSON.stringify(match));
}

export function matchExpiresAt(match: Pick<Match,"gameDate"|"gameTime">) {
  let time = match.gameTime.trim();
  // Earlier releases accepted typed AM/PM times; keep those saved games readable.
  const legacy = /^(1[0-2]|0?[1-9]):([0-5]\d)\s*(AM|PM)$/i.exec(time);
  if (legacy) time = `${String(Number(legacy[1]) % 12 + (legacy[3].toUpperCase() === "PM" ? 12 : 0)).padStart(2,"0")}:${legacy[2]}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(match.gameDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const kickoff = new Date(`${match.gameDate}T${time}:00`);
  const [year,month,day] = match.gameDate.split("-").map(Number);
  if (kickoff.getFullYear() !== year || kickoff.getMonth() !== month - 1 || kickoff.getDate() !== day) return NaN;
  return kickoff.getTime() + 24 * 60 * 60 * 1000;
}
export function isMatchExpired(match: Pick<Match,"gameDate"|"gameTime">, now=Date.now()) {
 const expiry=matchExpiresAt(match); return !Number.isFinite(expiry) || now>=expiry;
}
export async function deleteMatch(storage:Storage,userId:string) {
 if(storage.removeItem) await storage.removeItem(`savedGame:${userId}`);
 else await storage.setItem(`savedGame:${userId}`,"");
}
