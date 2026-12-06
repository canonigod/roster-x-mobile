# RosterX for iOS

Native React Native app with Expo, matching the [web app](https://github.com/canonigod/roster-x)'s dark palette, images, copy, player ratings and team balancing. Targets iPhone only.

## Run

Use Node.js 22.23 or later (Expo SDK 58 requires a current Node runtime).

```sh
npm ci
cp .env.example .env.local
# Set EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.
npm run ios
```

`npm start` also shows a QR code for a compatible Expo Go installation on an iPhone. Real-device email callbacks require a development or standalone build with the `rosterx` URL scheme; Expo Go does not register that scheme.

## Included

- Email registration, email confirmation, persistent sign-in, password recovery, profile/password editing and sign-out.
- Google sign-in through the system browser for development/installed builds; Supabase is configured; the Google Cloud callback update is still required.
- Team setup, regular player create/edit/delete, player roles, priority status, ratings, photos and optional contact details.
- Four-step match setup with 2–10 teams, team names/colors, existing/manual players, in/late/out availability, fees, arrival time and notes.
- The same rating balancing and size limits as the web. Ratings remain in setup and never appear on completed match results or shared images.
- Saved match on this device, isolated by account; saving a new match replaces that account's previous saved match.
- **Share lineup image** captures the full result as a PNG and opens the iOS share sheet. Shares the actual image file, including all teams and match details, without a URL, player contacts, ratings or app controls.

## Supabase setup

Public URL: `https://piybkevfwxcdrclrnvgi.supabase.co`.

The hosted schema is installed. [`supabase/schema.sql`](supabase/schema.sql) records the initial setup for new projects; do not rerun it on this project. It creates `profiles`, `teams`, `members` and a private `avatars` bucket with owner-scoped row/storage policies, including access for up to five team owners. The tables and bucket were created through a verified direct database connection. Real password sign-in, shared web/mobile profile and player operations, uploads, signed downloads and ownership policies were verified against the hosted project using temporary test accounts, then all test data was removed.

In Supabase Authentication → URL Configuration, add `rosterx://auth/callback` to redirect URLs for confirmation/recovery links. Email authentication must be enabled. Co-owners use verified account emails; the creator can set up to five owners when creating a roster. Google sign-in is implemented and enabled in Supabase, but Google Cloud callback registration remains pending. See [activation steps](docs/google-sign-in-setup.md). No Firebase users, rosters or files have been migrated or removed. The web app now uses the same Supabase schema and authentication project. Existing Firebase accounts/data were not imported or deleted.

Only the project URL and publishable key belong in `EXPO_PUBLIC_*` variables. The database password and privileged service keys must never be included in the app or repository. Local `.env.local` is ignored by Git. Authentication sessions persist in the app's sandboxed AsyncStorage, following the Supabase React Native integration.

## Verify

```sh
npm test
npm run typecheck
npx expo install --check
npm run export:ios
```

Tests exercise balancing/validation, excluding unavailable players, safe share content, save failures, account isolation, native result sharing, and PostgreSQL ownership policies (including forged image-reference rejection). iOS export verifies bundling; it is not an App Store binary or a substitute for testing on an iPhone. The generated `dist` folder is ignored.

## Verification status

The app was launched in Expo Go on an iPhone 17 Pro simulator. [Sign-in preview](docs/previews/ios-sign-in.png). Typecheck, iOS bundle export, 8 domain/Postgres tests and 4 native UI tests passed. Live cloud roster/profile operations, image upload/download, and account isolation were verified. The local web and iOS callback URLs are allowlisted; email delivery and a full Google round trip remain unverified. The production build toolchain currently reports 3 moderate npm advisories inherited through Expo's minimatch dependency; no high/critical advisories. Do not use `npm audit fix --force`, which proposes downgrading Expo across major SDK versions.

## Build for iPhone / App Store

`eas.json` includes simulator, internal distribution and production profiles. Before signing a release, register `com.canonigod.rosterx` with your Apple Developer team and set the two public environment variables in the EAS build environment. Use the development profile for simulator builds; use `npm run dev` after installing the resulting simulator build. EAS login, Apple signing, store metadata and submission are not performed automatically.

```sh
npx eas-cli build --platform ios --profile production
```

## Adaptive iPhone layouts

The app permits rotation and adapts to the available window width, including changes while a screen is open. EAS profiles use the `sdk-58` image for the iOS 27.1 toolchain required by iPhone Duo; a JavaScript update alone cannot change the orientation or native SDK of an installed binary.

Before release, test a development build in Xcode 27.1 Device Hub on iPhone Duo: folded, open, partially open, both orientations, and both Split View windows. Check left/right rail safe areas, large accessibility text, keyboard scrolling, and retained player selections/form entries through each resize. Share a lineup from compact and expanded layouts and inspect the entire PNG. Also repeat the core flows on a standard iPhone.

The local Mac currently has Xcode 26.4.1 and iOS 26.4 simulators, so Duo hardware/pose behavior has not been verified locally. See [Expo’s Duo guide](https://expo.dev/blog/supporting-iphone-duo) for the required toolchain and device checks.

## Teams, players and match lineups

A team is a reusable **roster**, not one match side. For example, create CPF and add its 20 players; when creating a match, choose CPF and split the available players into Red and Blue. Each account can create up to five rosters. Unassigned players appear in the selection pool for every roster.

Match setup uses a native iOS calendar. Choose each player's match position or leave Auto selected. A saved match replaces Home's generator content and has Details and Lineup views, an image share button, and a delete action. The pitch shows team-colored circles and names without player photos. Matches expire 24 hours after kickoff and are removed when the app checks storage, including on resume. Saved matches remain isolated by account and local to each device.

See [implementation and database verification](docs/rosters-match-plan.md).
