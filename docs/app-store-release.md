# RosterX iOS release

## Release target

- Expo project: `@canonigod/roster-x-mobile`
- Bundle ID: `com.canonigod.rosterx`
- Apple team: `BCHSSPBR23`
- App Store Connect app: [6843536053](https://appstoreconnect.apple.com/apps/6843536053)
- Initial version/build: `1.0.0 (2)`
- [Production build](https://expo.dev/accounts/canonigod/projects/roster-x-mobile/builds/1f54b899-b70a-43e5-a472-c37183045a79)
- [Upload attempt](https://expo.dev/accounts/canonigod/projects/roster-x-mobile/submissions/8039efd5-dc07-43fe-b6d4-bbb06d4203aa)

Apple signing is configured in EAS. Public Supabase configuration is stored in the EAS production environment. Private signing/API keys remain in the credentials service and must not be committed.

## Upload result

The production build and EAS submission both finished successfully. Apple has received version `1.0.0 (2)`; it was not yet listed among TestFlight builds in the immediate processing check. No version is live and no App Review request has been submitted.

The pulled `store.config.json` is an incomplete draft: metadata validation reports a missing `privacyPolicyUrl`. It has not been pushed as a completed listing.

## Public-release work remaining

An upload to App Store Connect does not publish the app or submit it for App Review. Check the linked build/upload pages for the current state.

- Replace the temporary listing name; Apple reports `RosterX` is already taken.
- Complete the listing description, support/privacy URLs, screenshots, app privacy disclosures, pricing/availability and review access information.
- Implement in-app account deletion (account creation exists; deletion does not).
- Add and verify a privacy-preserving equivalent login option for Google sign-in, such as Sign in with Apple, per review guideline 4.8.
- Verify the full Google callback round trip on a signed build.
- Confirm rights to the existing football-player hero artwork before public distribution.
- Test the signed release on real iPhones and the iPhone Duo simulator before claiming Duo compatibility.

References: [Expo submission](https://docs.expo.dev/submit/ios/), [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/).

## Duo split layout update — build 3

Build `1.0.0 (3)` and its App Store Connect upload finished successfully:

- [Build](https://expo.dev/accounts/canonigod/projects/roster-x-mobile/builds/7638b022-92bc-4072-a10b-f725f498ab48)
- [Submission](https://expo.dev/accounts/canonigod/projects/roster-x-mobile/submissions/678b4322-8236-4b4a-b884-0a0db4759170)

Authentication and Home now use independent panes on expanded displays. iOS 27.1+ uses Expo UI's native ArrangementView to follow the fold. Compact displays retain the stacked layout. The hero image uses its original aspect ratio and contain scaling. Form data survives closing/reopening and rotation in tests.

Checks: 8 domain/Postgres tests, 23 UI tests, TypeScript and iOS export passed; the signed cloud native build also passed. Actual Duo visual/hinge testing remains pending: the local Xcode is 26.4.1, and the attempted remote Duo simulator was rejected because the Expo account plan does not enable Simulators. No subscription was changed. This native dependency requires installing the new TestFlight build, not just reloading the previous binary.

## Rosters and pitch lineups — build 4

Production build `1.0.0 (4)` and its App Store Connect submission both finished successfully:

- [Build](https://expo.dev/accounts/canonigod/projects/roster-x-mobile/builds/5a338366-fea2-4360-9e19-e6cff0d73d41)
- [Upload](https://expo.dev/accounts/canonigod/projects/roster-x-mobile/submissions/afa8dc65-be22-4c0b-934e-24904be4ea2c)

Includes Teams/Players management, up to five owned rosters, unassigned player pool, roster/player match selection, native iOS date calendar, saved-match Home/delete/24-hour expiry, and colored-circle pitch lineups with manual/automatic positions. Checks: 14 domain/Postgres tests, 31 UI tests, typecheck and iOS export; web companion has 150 passing tests plus lint/build. Hosted Supabase migration and rollback-only smoke checks passed. Apple processing is separate from upload success; App Review and public-release prerequisites above still apply. Device visual validation remains pending.


## Usability fixes build 5

Build `c0ea44f1-8ee5-4817-9458-87008b873beb` and submission `953afc69-5c19-4ed6-8697-c8dcb5570519` finished successfully. This uploaded the team management, calendar/time and lineup readability/goalkeeper fixes to App Store Connect. Public App Review is separate.


## Championships build 6

The championship production build was queued as `ffcad797-62db-4b13-8ae3-20be403fe8a0` (version 1.0.0, build 6), with automatic App Store Connect submission `0a5222f3-4411-416a-92c5-aa25d69727e1`. This entry records scheduling, not Apple processing completion or public App Store approval. Source feature commit: `7f4075a`.

## Pickup match sync build 7

Build `ddcbfab2-5309-4669-82eb-928674513e5a` is queued with automatic App Store Connect submission `2620198a-4e54-4ffd-bd14-182691537065`. This update moves pickup saves to shared Supabase storage and imports account-scoped device saves on opening Home. See `pickup-match-sync.md`.

## Simplified championship setup — build 8

Build `692897e3-5414-4492-835e-cb8aaa53e721` is queued with automatic App Store Connect submission `b376de66-81f1-4e6e-af21-fc4857b5cdf0`. Users can auto-create two balanced championship sides from a saved player roster, or open manual team selection. Automatic setup reuses the pickup rating-balancing algorithm, preserves roster membership, gives each player one championship side, and skips to review. One 12-player roster creates Red and Blue with six players each. Existing full setup remains available for edits and advanced settings. Web source `86592d7`; mobile source `3edbeff`. No new database schema is required. Tests cover actual shared-roster creation/publish, balanced player allocation and both entry paths. Physical-device UI verification remains outstanding.

## Championship deletion — build 9

Build `5795b90a-9537-4d45-a002-74aacb10bf27` is queued with automatic App Store Connect submission `0069613b-4599-4c6c-9fda-d58019d1340f`. Organizers can permanently delete championships after confirmation, including drafts, canceled and completed championships. Saved base rosters and players remain untouched; championship-specific fixtures, events and records cascade away. The shared transactional command handles retries after deletion. Web: Manage → Delete championship. Mobile: View → manage → Manage → Organizer actions → Delete championship.

Migration `20261207042948_delete_championships` is applied. Hosted rollback testing deleted a championship after official winner finalization. Tests verify unauthorized rejection, mandatory confirmation, repeated requests, full cleanup and preservation of a reused 12-player roster. Mobile 49 unit/PostgreSQL + 69 UI tests pass; web 177 tests pass; native typecheck/export and web build pass. Physical-device UI verification is outstanding. Web source `8bbbf90`, mobile source `c859eb6`.

## Form recovery, champions and seasons — build 10

Build `ebdccfed-a0c2-4212-9c91-a7bb9c3c852a` is queued with automatic App Store Connect submission `92c2df1c-b7bc-4d72-9044-57b589437559`. Includes optional autogenerated championship names, required-field labels and step/input recovery, champion confetti and social PNG badge, yearly official season leaderboards and community Golden Ball ballots. Mobile source `791dce4`; web source `ab8f36c` reached production READY at roster-x.vercel.app. Migration `20261207044811` is applied. Details and verification limits: `season-stats-and-voting.md`. This records scheduling, not completion of Apple processing or public App Review.
