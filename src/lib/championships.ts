import { supabase } from "./supabase";
export type Row = { id: string; [key: string]: any };
export type ChampionshipState = {
  championship: Row;
  teams: Row[];
  lineup_scores?: Record<string, number>;
  players: Row[];
  matches: Row[];
  events: Row[];
  standings: Row[];
  statistics: Row[];
  awards: Row[];
  activity: Row[];
  invitations: Row[];
  members: Row[];
  rivalry: any;
  server_now: string;
  permissions: {
    organizer: boolean;
    scorekeeper: boolean;
    captain: boolean;
    member: boolean;
    score_match_ids?: string[];
  };
};
async function rpc<T>(
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  if (data == null)
    throw new Error(
      "The server did not return a saved result. Reload before trying again.",
    );
  return data as T;
}
export const championshipCaptainPool = (id: string, team: string) =>
  rpc<Array<{ id: string; name: string; role: string }>>("championship_captain_pool", { p_id: id, p_team: team });
export const listChampionships = () => rpc<Row[]>("championship_list");
export const championshipState = (id: string) =>
  rpc<ChampionshipState>("championship_state", { p_id: id });
export const createChampionship = (payload: any) =>
  rpc<ChampionshipState>("championship_create", { p_payload: payload });
export const joinChampionship = (code: string) =>
  rpc<ChampionshipState>("championship_join", { p_code: code.trim() });
export const championshipCommand = (
  id: string,
  action: string,
  payload: any,
  requestId: string,
) =>
  rpc<ChampionshipState>("championship_command", {
    p_id: id,
    p_action: action,
    p_payload: payload,
    p_request_id: requestId,
  });
export const notificationFeed = () =>
  rpc<{ notifications: Row[]; preferences: Record<string, boolean> }>(
    "championship_notification_feed",
  );
export const notificationCommand = (action: string, payload: any) =>
  rpc<any>("championship_notification_command", {
    p_action: action,
    p_payload: payload,
  });
export const requestId = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const n = (Math.random() * 16) | 0;
    return (c === "x" ? n : (n & 3) | 8).toString(16);
  });
export function elapsed(match: Row, now: number, offset = 0) {
  return Math.max(
    0,
    Number(match.clock_elapsed_seconds || 0) +
      (match.clock_started_at
        ? Math.floor((now + offset - Date.parse(match.clock_started_at)) / 1000)
        : 0),
  );
}
export const liveStatuses = [
  "first_half",
  "second_half",
  "halftime",
  "extra_time",
  "penalties",
  "paused",
];
export function subscribeChampionship(
  id: string,
  reload: () => void,
  connection: (state: string) => void,
) {
  let channel = supabase.channel(`championship:${id}:${requestId()}`);
  for (const table of [
    "championship_teams",
    "championship_players",
    "championship_matches",
    "championship_events",
    "championship_members",
    "championship_awards",
    "championship_activity",
    "championship_invitations",
  ])
    channel = channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table,
        filter: `championship_id=eq.${id}`,
      },
      reload,
    );
  channel = channel.on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "championships",
      filter: `id=eq.${id}`,
    },
    reload,
  );
  channel = channel.on("system", {}, (payload) => {
    if (payload.status === "ok" && payload.extension === "postgres_changes")
      reload();
  });
  channel.subscribe((status) => {
    connection(
      status === "SUBSCRIBED"
        ? "Connected"
        : "Reconnecting · changes need a connection",
    );
    if (status === "SUBSCRIBED") reload();
  });
  return () => {
    void supabase.removeChannel(channel);
  };
}
