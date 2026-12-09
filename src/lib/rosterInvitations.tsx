import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useAuth } from "./auth";
import { rosterSharing, type RosterInvite } from "./rosterSharing";

const InvitationContext = createContext({
  invites: [] as RosterInvite[],
  error: "",
  accept: async (_id: string): Promise<void> => {},
});
export const useRosterInvitations = () => useContext(InvitationContext);

export function RosterInvitationProvider({ children }: React.PropsWithChildren) {
  const userId = useAuth().user?.id;
  const [invites, setInvites] = useState<{ userId: string; items: RosterInvite[] }>();
  const [error, setError] = useState("");
  const revision = useRef(0);
  useEffect(() => {
    setError("");
    if (!userId) return;
    let active = true;
    let fetching = false;
    function refresh() {
      if (!userId || fetching || AppState.currentState === "background") return;
      fetching = true;
      const requestedRevision = revision.current;
      void rosterSharing<RosterInvite[]>("inbox").then(items => {
        if (active && requestedRevision === revision.current) {
          setInvites({ userId, items });
          setError("");
        }
      }).catch(error => {
        if (active && requestedRevision === revision.current) setError(error.message);
      }).finally(() => { fetching = false; });
    }
    refresh();
    const timer = setInterval(refresh, 30_000);
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [userId]);

  async function accept(id: string) {
    await rosterSharing("accept", id);
    revision.current++;
    setError("");
    setInvites(current => current && current.userId === userId
      ? { userId: current.userId, items: current.items.filter(item => item.id !== id) }
      : current);
  }
  return <InvitationContext.Provider value={{ invites: userId && invites?.userId === userId ? invites.items : [], error, accept }}>{children}</InvitationContext.Provider>;
}
