import React, { useState } from "react";
import { Text, View } from "react-native";
import { useRosterInvitations } from "../lib/rosterInvitations";
import { rosterSharing, type RosterAccess, type SharedRole } from "../lib/rosterSharing";
import { useI18n } from "../lib/i18n";
import { Button, Choices, ErrorMessage, Field, message, s } from "./ui";

export function RosterInvitations({ onJoined }: { onJoined?: () => void }) {
  const { t } = useI18n();
  const { invites, error: inboxError, accept: acceptInvite } = useRosterInvitations();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(false);
  async function accept(id: string) {
    setBusy(true); setError("");
    try {
      await acceptInvite(id);
      setJoined(true);
      onJoined?.();
    } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }
  if (!invites.length && !error && !inboxError && !joined) return null;
  return <View style={s.card}>
    <Text style={s.h2}>{t("Roster invitations")}</Text>
    <ErrorMessage error={error || inboxError} />
    {joined && <Text accessibilityLiveRegion="polite" style={s.body}>{t("Roster joined")}</Text>}
    {invites.map(invite => <View key={invite.id} style={s.card}>
      <Text style={s.body}>{invite.name} · {t(invite.role === "admin" ? "Admin" : "Organizer")}</Text>
      <Button title={t("Join roster")} disabled={busy} onPress={() => void accept(invite.id)} />
    </View>)}
  </View>;
}

export function RosterSharing({ id }: { id: string }) {
  const { t } = useI18n();
  const [members, setMembers] = useState<RosterAccess[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<SharedRole>("organizer");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: "access" | "invite" | "revoke", address?: string) {
    setBusy(true); setError("");
    try {
      if (action !== "access") await rosterSharing(action, id, address, role);
      setMembers(await rosterSharing<RosterAccess[]>("access", id));
      if (action === "invite") setEmail("");
    } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }
  return <View style={{ gap: 10 }}>
    <Button title={t("Manage roster access")} secondary disabled={busy} onPress={() => {
      if (members) setMembers(null); else void run("access");
    }} />
    <ErrorMessage error={error} />
    {members && <>
      <Field label={t("Invite using account email")} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Choices label={t("Roster role")} value={role} onChange={value => setRole(value as SharedRole)} options={[
        { value: "organizer", label: t("Organizer") }, { value: "admin", label: t("Admin") },
      ]} />
      <Text style={s.muted}>{t("Admins manage players and ratings. Organizers can use the roster to create matches without seeing ratings.")}</Text>
      <Button title={t("Save roster access")} disabled={busy || !email.trim()} onPress={() => void run("invite", email)} />
      <Text style={s.muted}>{t("Invited people can accept in Notifications after signing in with that email.")}</Text>
      {members.map(member => <View key={member.email} style={s.card}>
        <Text style={s.body}>{member.email} · {t(member.role === "admin" ? "Admin" : "Organizer")} · {t(member.status === "pending" ? "Pending" : "Active")}</Text>
        <Button title={t("Remove access")} secondary disabled={busy} onPress={() => void run("revoke", member.email)} />
      </View>)}
    </>}
  </View>;
}
