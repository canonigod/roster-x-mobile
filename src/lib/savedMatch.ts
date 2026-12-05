import type { Match } from "./match.ts";
type Storage = {
  getItem(key: string): Promise<string | null>;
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
