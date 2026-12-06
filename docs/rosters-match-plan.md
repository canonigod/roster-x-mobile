# Rosters and saved-match update

Teams are reusable rosters, limited to five created by an account. Match sides are independent temporary groups (for example Red and Blue). Each player has an account owner and an optional roster. Match setup offers the selected roster plus unassigned players; availability remains editable per match. Existing rosters and players are retained.

Database changes remove the old one-roster constraint, preserve account ownership on players, permit null roster assignment, enforce the five-roster limit with a per-account transaction lock, and keep all rows protected by RLS. Deleting a roster unassigns its players instead of deleting them.

Both apps gain Teams/Players pages, roster selection and per-match positions. Position assignment is deterministic per generated side and respects manual choices. Saved details show a red-accent match card, Details/Lineup tabs and colored-circle pitch layouts, with no player photos or team ratings. Home shows only the saved match while one exists. Saved matches remain local to each account/device, as before. Expiry is 24 elapsed hours after local kickoff date/time; loaders remove expired data, and open Home screens check expiry on focus/timer. iOS does not execute app timers while terminated; expired records are removed when the app next resumes.

Verification covers PostgreSQL ownership/limit rules and data preservation; all-player selection and assignment; kickoff validation/expiry boundaries/deletion; position preservation and fallback layouts; plus existing auth/share regression suites, builds and native export. The native calendar must open an actual iOS date picker, not a text date field.

Hosted migration `20261206034202` was applied and recorded in Supabase. A hosted SQL smoke transaction verified the five-roster limit, assignment/unassignment and other-account isolation, then rolled back all test data. Trigger RPC execution is explicitly revoked from anon/authenticated. Assigned-player access follows roster membership, so revoked collaborators lose access. Unassigning transfers the player into the acting account's private pool. PostgreSQL tests also verify this revocation/detachment behavior and image-reference protection. Existing saved AM/PM kickoff strings remain readable during expiry checks.

Security advisors confirm no findings for the new functions. Pre-existing findings remain for the platform's public `rls_auto_enable` event-trigger function and disabled leaked-password protection; neither was introduced by this migration.
