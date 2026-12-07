import { supabase } from "./supabase";
export async function safetyCommand(action: string, params: Record<string, unknown> = {}) {
 const { data, error } = await supabase.rpc(`app_${action}`, params);
 if (error) throw error;
 return data;
}
