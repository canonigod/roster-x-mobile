# Shared saved pickup matches

Saved pickup matches now use `public.pickup_matches` in the shared RosterX Supabase project. One account has one current saved match; replacing or deleting it applies to web and iOS. Row security limits access to that account. UTC expiry is persisted at save time, 24 hours after the selected local kickoff, so device timezone changes do not change expiry. Clients refresh when opened/focused and every 15 seconds while the home screen is open; server cleanup runs every five minutes.

Existing account-scoped device saves import on first opening the updated app. Import uses INSERT ON CONFLICT DO NOTHING so it cannot overwrite a newer cloud save. A deletion keeps an empty owner row to prevent an old device importing the deleted match again. Unscoped browser saves are not imported because their ownership cannot be established. Local data is retained if upload fails.

Migrations `20261207031653` and `20261207032039` are deployed. Account isolation and tombstone protection passed PostgreSQL tests and a hosted rollback-only smoke check. Mobile: 46 unit/PostgreSQL tests + 66 UI tests pass; web: 171 tests pass. Typecheck, iOS export and web production build pass.

The installed old iOS binary still stores locally. Its saved match uploads only after installing the updated binary and opening Home while online with the same account; expired matches are not reimported.

Build 7: `ddcbfab2-5309-4669-82eb-928674513e5a`, automatic submission `2620198a-4e54-4ffd-bd14-182691537065`. Scheduling does not mean Apple processing or public approval is complete. Physical-device cross-platform interaction has not been manually verified.

Web PR #1 merged as `286950b4de1d79a178689960007a39b9e81e7fbd`. Production deployment reached READY; https://roster-x.vercel.app returned HTTP 200 and its served homepage bundle contains the `pickup_matches` shared storage implementation. The sync client source is `b4d8ef0`; existing unrelated LoginHero working-tree edits were preserved and not included.
