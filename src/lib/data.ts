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
export async function getRosters(userId: string, _email?: string, manageOnly = false): Promise<Roster[]> {
  const rows = check(await supabase.from("teams").select("*").order("created_at")) || [];
  if (manageOnly) {
    const restricted = new Set(check(await supabase.rpc("roster_sharing", {p_action: "organizer_rosters"})) || []);
    return rows.filter(row => !restricted.has(row.id));
  }
  return rows.sort((a, b) => Number(b.owner_id === userId) - Number(a.owner_id === userId));
}
export async function getRoster(userId: string, email?: string): Promise<Roster | null> {
  return (await getRosters(userId, email))[0] || null;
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
export async function updateRoster(
  teamId: string,
  userId: string,
  fields: Pick<Roster, "name" | "location" | "description" | "owner_emails">,
): Promise<Roster> {
  if (!fields.name.trim()) throw new Error("Enter a team name.");
  const emails = [...new Set(fields.owner_emails.map(email => email.trim().toLowerCase()).filter(Boolean))];
  if (!emails.length || emails.length > 5 || emails.some(email => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    throw new Error("Use valid owner emails, up to 5 owners including you.");
  return check(await supabase.from("teams").update({
    name: fields.name.trim(), location: fields.location.trim(),
    description: fields.description.trim(), owner_emails: emails,
  }).eq("id", teamId).eq("owner_id", userId).select().single()) as Roster;
}
export async function photoUrl(path?: string | null) {
  if (!path) return undefined;
  const result = await supabase.storage
    .from("avatars")
    .createSignedUrl(path, 3600);
  return result.error ? undefined : result.data.signedUrl;
}
async function playerRows(rows: any[]): Promise<Player[]> {
  return Promise.all(rows.map(async (row) => ({
    id: row.id, teamId: row.team_id, name: row.name, rating: Number(row.rating),
    role: row.role, email: row.email || "", phoneNumber: row.phone_number || "",
    status: row.status, avatar: await photoUrl(row.avatar_path),
  })));
}
export async function getAllPlayers(_userId?: string, forMatch = false): Promise<Player[]> {
  const players = await playerRows(check(await supabase.from("members").select("*").order("name")) || []);
  if (!forMatch) return players;
  const shared = check(await supabase.rpc("roster_match_players")) || [];
  return [...players, ...shared.map((row: {id: string; team_id: string; name: string; role: string}) => ({
    id: row.id, teamId: row.team_id, name: row.name, role: row.role, rating: 0, privateRating: true,
  }))];

}
export async function getPlayers(teamId: string | null): Promise<Player[]> {
  const query = supabase.from("members").select("*");
  return playerRows(check(await (teamId ? query.eq("team_id", teamId) : query.is("team_id", null)).order("name")) || []);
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
  teamId: string | null,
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
        .select()
        .single(),
    );
  else check(await supabase.from("members").insert(row).select().single());
}
export async function deletePlayer(teamId: string | null, playerId: string) {
  const query = supabase.from("members").delete().eq("id", playerId);
  check(await (teamId ? query.eq("team_id", teamId) : query.is("team_id", null)).select().single());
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
