# Hosted Supabase verification

Project: `piybkevfwxcdrclrnvgi`. Verified at 2026-12-05T18:12:29.271Z.

The initial schema was applied to the previously empty public schema through a direct Postgres connection with full TLS certificate verification. No Firebase resources were changed.

Created `public.profiles`, `public.teams`, `public.members` with row-level security and explicit authenticated grants; created private `avatars` bucket (5 MB; JPEG/PNG/WebP); applied ownership/storage policies and image-reference validation triggers.

## Live checks passed

- Real email/password sign-in for three isolated test accounts.
- Web profile writes are readable by mobile.
- Web-created team and player are readable by mobile.
- Mobile player edits appear in web roster.
- Real image upload, signed download, profile/player/team image references.
- Invited co-owner reads images and edits shared roster.
- Unrelated accounts cannot read profiles, rosters or private images, or forge image references.
- Web player deletion is reflected in mobile.
- Unauthenticated access is denied.

Tests called the actual web and mobile data-service implementations against hosted Auth, PostgREST and Storage. Three disposable, confirmed users were created only for verification without sending email. All test uploads, auth sessions/users, profiles, teams and members were removed afterward.

## Limits

Email delivery, confirmation/recovery redirect allowlists and Google are not verified/configured by these database checks. Project-management access is still needed for those settings. Existing Firebase accounts/data have not been imported. The local web/mobile environment points to this project; production hosting/build environments must receive their corresponding public URL and publishable-key variables. No production web deployment or App Store submission was performed.
