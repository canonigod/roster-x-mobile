import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase";
import { loadMatch, matchExpiresAt } from "./savedMatch";
import type { Match } from "./match";
export async function loadCloudMatch(userId: string): Promise<Match | null> {
  const legacy = await loadMatch(AsyncStorage, userId);
  if (legacy) {
    const { error } = await supabase.from("pickup_matches").upsert({ owner_id: userId, match: legacy, expires_at: new Date(matchExpiresAt(legacy)).toISOString() }, { onConflict: "owner_id", ignoreDuplicates: true });
    if (error) throw error;
    await AsyncStorage.removeItem(`savedGame:${userId}`);
  }
  const { data, error } = await supabase.from("pickup_matches").select("match,expires_at").eq("owner_id", userId).maybeSingle();
  if (error) throw error;
  return data?.match && Date.parse(data.expires_at) > Date.now() ? data.match as Match : null;
}
export async function saveCloudMatch(userId: string, match: Match) {
  const expiry = matchExpiresAt(match);
  if (!Number.isFinite(expiry)) throw new Error("Enter a valid kickoff date and time.");
  const { error } = await supabase.from("pickup_matches").upsert({ owner_id: userId, match, expires_at: new Date(expiry).toISOString(), updated_at: new Date().toISOString() });
  if (error) throw error;
  await AsyncStorage.removeItem(`savedGame:${userId}`);
}
export async function deleteCloudMatch(userId: string) {
  const { error } = await supabase.from("pickup_matches").upsert({ owner_id: userId, match: null, expires_at: null, updated_at: new Date().toISOString() });
  if (error) throw error;
  await AsyncStorage.removeItem(`savedGame:${userId}`);
}
