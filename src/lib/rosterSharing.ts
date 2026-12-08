import { supabase } from "./supabase";

export type SharedRole = "admin" | "organizer";
export type RosterInvite = { id: string; name: string; role: SharedRole };
export type RosterAccess = { email: string; role: SharedRole; status: "active" | "pending" };

export async function rosterSharing<T>(action: string, roster?: string, email?: string, role?: SharedRole): Promise<T> {
  const { data, error } = await supabase.rpc("roster_sharing", {
    p_action: action, p_roster: roster ?? null, p_email: email ?? null, p_role: role ?? null,
  });
  if (error) throw new Error(error.message);
  if (data == null) throw new Error("The server did not return a saved result.");
  return data as T;
}

export async function balanceSharedRoster<T extends { id: string; rating?: number; privateRating?: boolean }>(
  players: T[],
  count: number,
): Promise<T[][]> {
  const { data, error } = await supabase.rpc("balance_roster_players", {
    p_players: players.map(({ id, rating, privateRating }) => ({ id, ...(privateRating ? {} : { rating }) })),
    p_count: count,
  });
  if (error) throw new Error(error.message);
  const byId = new Map(players.map(player => [player.id, player]));
  return (data as string[][]).map(side => side.map(id => {
    const player = byId.get(id);
    if (!player) throw new Error("The server returned an unknown player.");
    return player;
  }));
}

export async function myOrganizerRosters(): Promise<string[]> {
  return rosterSharing<string[]>("organizer_rosters");
}
