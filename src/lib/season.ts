import { supabase } from "./supabase";
export async function loadSeason(year: number, organizer: string | null = null) {
  const { data, error } = await supabase.rpc("championship_season", { p_year: Number(year), p_organizer: organizer || null });
  if (error) throw error;
  return data;
}
export async function voteSeason(year: number, organizer: string, player: string) {
  const { data, error } = await supabase.rpc("championship_season_vote", { p_year: Number(year), p_organizer: organizer, p_player: player });
  if (error) throw error;
  return data;
}
export const seasonSorts = ["goals", "assists", "appearances", "clean_sheets"];
export function rankPlayers(players: any[], sort: string) {
  return [...players].sort((a, b) => Number(b[sort]) - Number(a[sort]) || a.name.localeCompare(b.name));
}

export function newestSeason(current: any, incoming: any) {
  return current?.server_now && incoming?.server_now && Date.parse(current.server_now) > Date.parse(incoming.server_now) ? current : incoming;
}
