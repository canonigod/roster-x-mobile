import React, { createContext, useContext, useEffect, useState } from "react";
import { AppState } from "react-native";
import * as Linking from "expo-linking";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { message } from "../components/ui";
const AuthContext = createContext<{
  user: User | null;
  loading: boolean;
  recovery: boolean;
  finishRecovery: () => void;
  error: string;
}>({
  user: null,
  loading: true,
  recovery: false,
  finishRecovery: () => {},
  error: "",
});
export const useAuth = () => useContext(AuthContext);
export function AuthProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(true),
    [recovery, setRecovery] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let mounted = true,
      version = 0;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      version++;
      if (!mounted) return;
      setUser(session?.user ?? null);
      setLoading(false);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (event === "SIGNED_OUT") setRecovery(false);
    });
    const initialVersion = version;
    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted || version !== initialVersion) return;
        if (error) setError(error.message);
        setUser(data.session?.user ?? null);
        setLoading(false);
      })
      .catch((e) => {
        if (mounted) {
          setError(message(e));
          setLoading(false);
        }
      });
    async function handleURL(url: string) {
      try {
        if (!url.startsWith("rosterx://auth/callback")) return;
        const parsed = new URL(url),
          params = new URLSearchParams(
            parsed.hash.slice(1) || parsed.search.slice(1),
          );
        if (params.get("error_description"))
          throw new Error(params.get("error_description")!);
        const access_token = params.get("access_token"),
          refresh_token = params.get("refresh_token");
        if (access_token && refresh_token) {
          const { error } = await supabase.auth.setSession({
            access_token,
            refresh_token,
          });
          if (error) throw error;
          if (params.get("type") === "recovery" && mounted) setRecovery(true);
        }
      } catch (e) {
        if (mounted) setError(message(e));
      }
    }
    const links = Linking.addEventListener("url", (event) => {
      void handleURL(event.url);
    });
    void Linking.getInitialURL().then((url) => {
      if (url) void handleURL(url);
    });
    const state = AppState.addEventListener("change", (status) => {
      if (status === "active") supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    if (AppState.currentState === "active") supabase.auth.startAutoRefresh();
    return () => {
      mounted = false;
      subscription.unsubscribe();
      links.remove();
      state.remove();
      supabase.auth.stopAutoRefresh();
    };
  }, []);
  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        recovery,
        finishRecovery: () => setRecovery(false),
        error,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
