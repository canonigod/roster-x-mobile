# Championships Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver the supplied end-to-end championships, live scoring, tournament automation, history, invitations and notification workflows in both existing apps.
**Architecture:** Supabase/Postgres owns transactional commands, status/clock state, events and authoritative progression. Existing teams/members are referenced by frozen championship-side/player snapshots; no duplicate base rosters. Realtime subscriptions trigger authoritative bundle reloads, with reconnect recovery and visible unsaved-operation retries.
**Tech Stack:** Existing Expo58/React Native iOS, Next15/React, Supabase JS/Postgres/Realtime; existing image upload/share patterns.
**Spec:** ../specs/2026-12-06-championships.md

## Boundaries and tasks
- [ ] Root: foundation schema, RLS, storage, transactional command RPC, live events/clocks/idempotency/audit, invitations/notifications, deployment and integration.
- [ ] Competition agent: server fixture generation, standings/ties, winner resolution, groups/knockout/byes/series, statistics and acceptance tests.
- [ ] Mobile agent: complete native Championships tab/wizard/dashboard/live controls/history/invites/preferences/share UI and client data/realtime layer.
- [ ] Web agent: complete responsive Championships routes/wizard/dashboard/live controls/history/invites/preferences/share UI and data/realtime layer.
- [ ] Integration: real PostgreSQL acceptance/security tests, real Supabase transactional/realtime smoke checks, existing regression suites, web build, iOS export and signed build/upload.

## Shared database and RPC contract
All public table names below. IDs are UUID, timestamps timestamptz UTC. Foreign source IDs use ON DELETE SET NULL to preserve historical snapshots. Sensitive writes ONLY via RPC; direct client INSERT/UPDATE/DELETE revoked for all championship tables except user-owned preferences/read-state as specified by RPC.

`championships`: id, organizer_id, name, description, logo_path, privacy(public/private), status(draft/upcoming/active/completed/canceled), format(league/knockout/groups/single_final/two_leg/best_of/rivalry/custom), start_at, end_at, timezone, location, entry_fee numeric, prize, rules jsonb, settings jsonb, winner_team_id, version bigint, created_at, updated_at.
Rules: duration_minutes(default40), halves(2), halftime_minutes(5), draws_allowed(true), extra_time(false), penalties(true), substitutions(true), cards(true), goals(true), assists(true), clean_sheets(true), points:{win:3,draw:1,loss:0}, tiebreakers:[points,goal_difference,goals_for,head_to_head], forfeit_score(3).
Settings: meetings(1), best_of(3), games(5), group_count(2), qualifiers(2), third_place(false), away_goals(false), team_size(5), roster_locked(true), schedule:{start_at,slot_minutes,rest_minutes,fields:[text],weekdays:[0..6],daily_start:'09:00',daily_end:'21:00',recurrence_days:7}.

`championship_teams`: id, championship_id, roster_id nullable FK teams, name, color, logo_path, captain_id nullable auth user, confirmed bool, withdrawn bool, group_key text nullable, seed int, tie_break_rank int nullable.
`championship_players`: id, championship_id, team_id FK championship_teams, member_id nullable FK members, account_id nullable auth.users, name, role, avatar_path, is_substitute bool, active bool. Unique(championship_id,member_id) for nonnull member. ID references snapshots in events, not base member IDs.
`championship_members`: championship_id,user_id,role(organizer/captain/player/scorekeeper/spectator),team_id nullable,can_score bool,status(active/pending),created_at. Primary key(championship_id,user_id).
`championship_matches`: id,championship_id,plan_key text,stage(league/group/knockout/head_to_head/custom),group_key nullable,round int,sequence int,home_team_id nullable,away_team_id nullable,home_source_key nullable,away_source_key nullable,home_source_kind(winner/loser),away_source_kind,home_qualifier jsonb,away_qualifier jsonb,status,kickoff_at nullable,field,home_score int,away_score int,home_penalties nullable int,away_penalties nullable int,winner_team_id nullable,forfeit_team_id nullable,clock_elapsed_seconds int,clock_started_at nullable,clock_resume_status text,version bigint,completed_at nullable,created_at,updated_at. Unique(championship_id,plan_key).
Statuses: scheduled,first_half,halftime,second_half,extra_time,penalties,paused,completed,postponed,canceled,forfeit,not_needed. Byes use not_needed + winner_team_id and source propagation; no played/statistics credit.
`championship_events`: id,championship_id,match_id,request_id uuid,kind,team_id nullable,player_id nullable,assist_player_id nullable,related_player_id nullable,elapsed_seconds int,data jsonb,deleted_at nullable,version bigint,actor_id,created_at,updated_at. Event kinds goal,own_goal,assist,yellow_card,red_card,substitution,penalty_awarded,penalty_scored,penalty_missed,match_started,halftime,match_resumed,match_paused,match_completed,score_correction. data.shootout marks penalties excluded from regular goals. score_correction stores signed home_delta/away_delta; official scores derive from saved nondeleted events.
`championship_invitations`: id,championship_id,code unique,role,team_id nullable,email nullable,expires_at,status(pending/accepted/revoked),use_limit,use_count,created_by,created_at.
`championship_awards`: id,championship_id,kind,team_id nullable,player_id nullable,label,created_at.
`championship_activity`: id,championship_id,actor_id,action,details jsonb,created_at.
`championship_notifications`: id,user_id,championship_id,kind,title,body,data jsonb,read_at nullable,created_at.
`championship_preferences`: user_id primary key,preferences jsonb,updated_at. In-app notifications with scheduled reminders via pg_cron; no unsolicited email/text delivery.
`championship_requests`: actor_id,request_id uuid,championship_id,action,payload_hash; unique(actor_id,request_id). Dedup returns latest authoritative bundle. Never reuse request IDs with changed payload.

### Public APIs (root provides SQL; app agents implement their own client module)
`championship_list()` returns JSON array of visible championship cards with team_count,next_match,leader/winner,user_role.
`championship_state(p_id uuid)` returns `{championship,teams,players,matches,events,standings,statistics,awards,activity,invitations,members,rivalry,server_now,permissions}`. Invitations/member private details only for organizer, otherwise []. Permissions `{organizer:boolean,scorekeeper:boolean,captain:boolean,member:boolean}`. Public spectators can load published public championships without authentication; private/drafts require authorization. Server_now allows client clock offset.
`championship_create(p_payload jsonb)` returns full bundle. Payload basic fields above plus teams:[{name,color,roster_id?,logo_path?,captain_id?,confirmed?,players:[{member_id,name?,role?,is_substitute?}]}]. Refer existing accessible members by member_id; new players created in existing members first. Championship-side names/colors may differ from source roster without changing the base roster. Team count min2 on publish; draft may be partial.
`championship_command(p_id uuid,p_action text,p_payload jsonb,p_request_id uuid)` returns latest full bundle. Auth required. Reuse request_id for retry of same failed operation, fetch authoritative bundle on reconnect. No offline silent writes.
Actions and payloads:
- update_settings: basic fields/rules/settings, organizer only; format structural changes draft only.
- set_teams: teams payload as create; draft only unless organizer provides unlock_reason; never replace teams/players after recorded results. Each existing snapshot can be updated without deleting historical IDs.
- publish / generate_schedule: optional schedule object; organizer; competition helper creates fixtures, validates configuration. Preview can use domain helper but backend generates authoritative fixtures.
- add_fixture: home_team_id,away_team_id,kickoff_at,field,round; custom organizer fixtures.
- schedule_match / postpone_match / cancel_match: match_id,kickoff_at?,field?,reason?,expected_version(match version).
- confirm_team: team_id; captain of that side or organizer.
- invite: email?,role(player/captain/scorekeeper/spectator),team_id?,use_limit?,expires_at?; organizer. Returned bundle invitations contains share code/link for organizer only.
- grant_role: user_id or email,role,team_id?,can_score; organizer.
- set_roster: team_id,players array,unlock_reason?; captain own side in draft; organizer exception once active with audit. Reject duplicate competing registration.
- start_match / pause_match / resume_match / halftime / second_half / extra_time / penalties: match_id; organizer/authorized scorekeeper/captain only, legal status transitions server validated.
- correct_clock: match_id,seconds,expected_version; organizer.
- record_event: match_id,kind,team_id?,player_id?,assist_player_id?,related_player_id?,data?; role check and selected player validation. Goal scorer optional.
- edit_event / delete_event: event_id,expected_version(event version), corrected fields or reason; organizer only. Recalculate scores/stats/standings safely.
- correct_result: match_id,home_score,away_score,home_penalties?,away_penalties?,reason,expected_version(match version); organizer. Append score_correction event, no unrelated manual totals.
- end_match: match_id,confirm:true,home_penalties?,away_penalties?,expected_version; organizer/authorized scorer; reject unresolved required winner.
- forfeit: match_id,forfeit_team_id,reason,expected_version; organizer; official forfeit points.
- withdraw_team: team_id,reason; organizer; preserve historical results, upcoming fixtures forfeited safely.
- transfer_organizer: user_id (active member); organizer cannot leave without transfer.
- cancel_championship: reason; organizer; retain records.
- set_tie_break: team_id,rank; organizer resolves unresolved final standings tie transparently.
- award: kind,label,team_id?,player_id?; organizer.
`championship_join(p_code text)` returns bundle; secure invitation redemption/member registration/participation confirmation.
`championship_notification_feed()` returns `{notifications,preferences}` for current user.
`championship_notification_command(p_action text,p_payload jsonb)` supports mark_read(id/all), preferences(JSON toggle kinds).

### Competition agent SQL functions (internal, execute revoked from public/anon/authenticated)
Own file `supabase/championship_competition.sql` (root embeds in migration AFTER foundation DDL, BEFORE root command functions):
- `championship_generate_fixtures(p_id uuid,p_options jsonb default '{}') returns void` (server scheduling/format validation).
- `championship_official_standings(p_id uuid,p_group text default null) returns jsonb` rank rows `{team_id,name,played,won,drawn,lost,goals_for,goals_against,goal_difference,points,rank,tied}`. Multiteam head-to-head mini-table, unresolved ties explicitly tied.
- `championship_statistics(p_id uuid) returns jsonb` array player totals derived from completed matches/events and recorded lineup snapshots.
- `championship_validate_finish(p_match uuid,p_payload jsonb default '{}') returns void` resolves match winner including two-leg aggregate/penalties; checks downstream played dependencies before winner corrections; sets winner_team_id and penalties, raises useful errors.
- `championship_refresh_competition(p_id uuid) returns void` advancement/group qualification/series stop/champion completion/automatic awards. Preserve completed downstream games; raise on unsafe retroactive changes.
Root calls validate_finish after score changes on official completed/forfeit matches and before finalization, then refresh. Refresh may insert/update matches/teams/championship fields but must not call root championship_command recursively. Root emits activity and notifications by changes.
All table names/columns contract above. JSON standings/statistics returned to views, never mutable unrelated client totals.
