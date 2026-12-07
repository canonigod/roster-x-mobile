# Championship system verification

Verified December 6, 2026 (America/New_York).

The mobile and web clients share Supabase championship snapshots and transactional RPCs. Existing team/player records are reused; historical championship rosters retain their own stable snapshot IDs. Pickup match storage and its expiry remain separate.

## Hosted database

Applied migrations to project `piybkevfwxcdrclrnvgi`:

- `20261207024158_championships_live_matches`
- `20261207024331_championship_withdrawal_and_invitation_recovery`
- `20261207024621_championship_captain_email_assignment`
- `20261207031407_championship_review_recovery_guards`

All championship tables have row security. Client roles cannot write match results directly. Internal functions have EXECUTE revoked from PUBLIC, anon and authenticated; only intentional RPCs are exposed. Public read RPCs enforce championship visibility and hide invitations, member lists and audit activity from spectators. Private images remain restricted except when deliberately published as visible championship assets.

Cron runs match reminders every five minutes. Notifications are persisted in-app with Realtime and preferences; this release does not send APNs push notifications, email or SMS.

A rollback-only hosted workflow verified create → publish → start → goal → final result and champion determination. A separate hosted test used two isolated signed-in clients and verified:

- Anonymous access to private state is rejected.
- Simultaneous authorized scorekeepers produce the correct authoritative total.
- Replaying a goal with the same request UUID counts it once.
- The second client receives actual PostgreSQL Realtime score updates.
- Pause/resume saves server timestamps.
- A disconnected client reloads current state on reconnect.
- Finalizing a result completes the championship and selects the winner.

Temporary accounts and championships were removed; remaining test account count was zero. The reusable opt-in smoke runner is `scripts/championship-hosted-smoke.mjs`; its configuration must reference isolated operator-created test accounts. Never commit credentials.

Supabase advisors report the intended authenticated write RPCs and anonymous visibility-enforcing read RPCs as SECURITY DEFINER endpoints. No unexpected callable internal championship functions were left exposed. The project's existing leaked-password protection warning remains unrelated to championships.

## Automated checks

- Mobile: 45 unit/PostgreSQL tests and 62 UI tests pass (107 total).
- Web: 167 tests pass across 18 suites.
- Mobile TypeScript check and Expo iOS export pass.
- Web production build and lint pass.

Coverage includes all tournament formats, best-of termination, odd-team byes, withdrawal progression, DST-aware scheduling/rest, group qualification, multiteam head-to-head ties, safe result corrections, persistent retries, invitation privacy and notification preferences/reminders.

## Verification limits

Browser inspection was attempted but no connected browser was available. No physical iPhone Duo visual verification was performed. Responsive layouts and native two-pane support are implemented, but require final visual review on the target device. Builds and tests do not substitute for that review.

Web changes stay on the existing feature branch/preview until merged. The App Store listing and public review requirements described in `app-store-release.md` remain separate from TestFlight build uploads.

Independent review fixes are regression-tested: definitive rejected mobile commands can be corrected without becoming stuck pending; ambiguous group qualification invalidates unplayed bracket slots and refuses unsafe corrections after knockout play begins; series games must start in order and teams cannot have simultaneous live fixtures.

Web preview deployment `724faaf` reached READY: https://roster-76yw8xi21-davids-projects-d8a521b5.vercel.app/championships . Mobile signed build 6 is queued with automatic App Store Connect submission; see release notes for IDs.
