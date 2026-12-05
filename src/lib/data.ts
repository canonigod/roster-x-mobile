import { supabase } from "./supabase";
import { validatePlayer } from "./match";
import type { Player } from "./match";
export type Roster = {
  id: string;
  name: string;
  location: string;
  description: string;
  logo_path: string | null;
  owner_id: string;
  owner_emails: string[];
};
export type Profile = {
  name: string;
  phone_number: string;
  avatar_path: string | null;
};
const check = <T>(result: { data: T; error: { message: string } | null }) => {
  if (result.error) throw new Error(result.error.message);
  return result.data;
};
export async function getRoster(
  userId: string,
  email?: string,
): Promise<Roster | null> {
  const owned = check(
    await supabase
      .from("teams")
      .select("*")
      .eq("owner_id", userId)
      .maybeSingle(),
  );
  if (owned || !email) return owned;
  return check(
    await supabase
      .from("teams")
      .select("*")
      .contains("owner_emails", [email.toLowerCase()])
      .order("created_at")
      .limit(1)
      .maybeSingle(),
  );
}
export async function createRoster(
  userId: string,
  name: string,
  location: string,
  description: string,
  ownerEmails: string[],
  logoPath?: string,
) {
  if (!name.trim()) throw new Error("Enter a team name.");
  return check(
    await supabase
      .from("teams")
      .insert({
        owner_id: userId,
        name: name.trim(),
        location: location.trim(),
        description: description.trim(),
        owner_emails: [
          ...new Set(
            ownerEmails
              .map((email) => email.trim().toLowerCase())
              .filter(Boolean),
          ),
        ],
        logo_path: logoPath || null,
      })
      .select()
      .single(),
  ) as Roster;
}
export async function photoUrl(path?: string | null) {
  if (!path) return undefined;
  const result = await supabase.storage
    .from("avatars")
    .createSignedUrl(path, 3600);
  return result.error ? undefined : result.data.signedUrl;
}
export async function getPlayers(teamId: string): Promise<Player[]> {
  const rows =
    check(
      await supabase
        .from("members")
        .select("*")
        .eq("team_id", teamId)
        .order("name"),
    ) || [];
  return Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      name: row.name,
      rating: Number(row.rating),
      role: row.role,
      email: row.email || "",
      phoneNumber: row.phone_number || "",
      status: row.status,
      avatar: await photoUrl(row.avatar_path),
    })),
  );
}
export async function uploadPhoto(userId: string, uri: string) {
  const response = await fetch(uri);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > 5 * 1024 * 1024)
    throw new Error("Choose an image smaller than 5 MB.");
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
  check(
    await supabase.storage
      .from("avatars")
      .upload(path, bytes, { contentType: "image/jpeg", upsert: false }),
  );
  return path;
}
export async function savePlayer(
  teamId: string,
  player: Player,
  avatarPath?: string,
) {
  validatePlayer(player);
  if (player.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(player.email))
    throw new Error("Enter a valid email address or leave it blank.");
  const row = {
    team_id: teamId,
    name: player.name.trim(),
    rating: Number(player.rating),
    role: player.role,
    email: player.email || "",
    phone_number: player.phoneNumber || "",
    status: player.status || "non-priority",
    ...(avatarPath ? { avatar_path: avatarPath } : {}),
  };
  if (player.id)
    check(
      await supabase
        .from("members")
        .update(row)
        .eq("id", player.id)
        .eq("team_id", teamId)
        .select()
        .single(),
    );
  else check(await supabase.from("members").insert(row).select().single());
}
export async function deletePlayer(teamId: string, playerId: string) {
  check(
    await supabase
      .from("members")
      .delete()
      .eq("id", playerId)
      .eq("team_id", teamId)
      .select()
      .single(),
  );
}
export async function getProfile(userId: string): Promise<Profile | null> {
  return check(
    await supabase
      .from("profiles")
      .select("name,phone_number,avatar_path")
      .eq("id", userId)
      .maybeSingle(),
  );
}
export async function saveProfile(userId: string, profile: Profile) {
  if (!profile.name.trim()) throw new Error("Enter your name.");
  check(
    await supabase
      .from("profiles")
      .upsert({ id: userId, ...profile, name: profile.name.trim() }),
  );
  const { error } = await supabase.auth.updateUser({
    data: { name: profile.name.trim() },
  });
  if (error) throw error;
}

export async function saveRosterLogo(
  userId: string,
  teamId: string,
  path: string,
) {
  check(
    await supabase
      .from("teams")
      .update({ logo_path: path })
      .eq("id", teamId)
      .eq("owner_id", userId)
      .select()
      .single(),
  );
}
