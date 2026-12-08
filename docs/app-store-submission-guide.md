# RosterzX: App Store submission guide

Prepared December 7, 2026 for version 1.0.0. App Store Connect app ID: **6843536053**. Apple team: **BCHSSPBR23**. This is a working submission pack, not evidence of approval or a completed upload. Apple makes the final review decision.

## 1. Current configuration and remaining submission checks

The following state was verified in the implementation/configuration work for this release; it does not establish physical-device behavior or Apple approval:

- Public brand: **RosterzX**. The prior temporary App Store name is retired. Keep the final installed name, screenshots, and listing consistent.
- Verified Apple provider/legal owner: **David Rittenhouse Canonigo**. Public support: **info@linkely.io**. The separate private App Review phone is saved in App Store Connect only and must not be copied into source control or public pages.
- Production pages: [Privacy](https://roster-x.vercel.app/privacy), [Support](https://roster-x.vercel.app/support), [Terms](https://roster-x.vercel.app/terms). Recheck anonymously from a phone after the final deployment.
- Original artwork replaced the previous footballer hero. Keep rights records for remaining logos, fonts, and supplied images; new screenshots are still pending.
- Native and web Apple login code is implemented; Apple capability and Supabase provider are enabled with nonce validation enforced. Native identifier: `com.canonigod.rosterx`; web Services ID: `com.canonigod.rosterx.web`. Server Apple secrets are configured. The web OAuth secret expires **June 5, 2027**: rotate it before then and verify the new secret in production.
- Account deletion and safety SQL migrations are applied. Reporting, organizer blocking, and a moderation queue are implemented. Only a trusted server-assigned `rosterx_moderator` role may access the queue. Deletion Edge Function is deployed. A live disposable-account check verified authentication/database cleanup and nested image removal; Apple-specific reauthorization and revocation still require a physical-device check.

Remaining checks:

- [ ] Verify the final public pages, monitored support mailbox, privacy disclosures, and legal copy against the release behavior.
- [ ] Complete signed physical-device Apple consent, Hide My Email, returning login, and token-revocation/deletion QA. Code and provider configuration alone do not pass this check.
- [ ] Verify the deployed deletion function, authentication identity cleanup, database/storage cleanup, shared-content handling, and local cache clearing with disposable accounts.
- [ ] Test objectionable-content filtering, photo/content reports, organizer blocking, moderator-only queue access, hide/dismiss/restore actions, and timely support handling in production. App Review guideline 1.2 requires functioning safeguards and a real response process. [Apple review guidelines, 1.2](https://developer.apple.com/app-store/review/guidelines/#user-generated-content)
- [ ] Assign the trusted moderator role through server-controlled administration, never an editable user profile; confirm ordinary accounts cannot grant themselves the role or read reports.
- [ ] Create working reviewer credentials and seed fictional sample rosters/championships. Keep credentials in App Store Connect, not this repository.
- [ ] Build and upload a new signed release containing these changes; capture actual screenshots and complete TestFlight testing. Previous uploads do not prove the new code is included.

## 2. Login and account deletion

Because Google login authenticates the primary app account, guideline 4.8 requires an equivalent privacy-preserving option unless an exception applies. Native Sign in with Apple and web Apple OAuth are implemented; physical-device consent and revocation checks remain pending. Test first sign-in, returning sign-in, cancellation, Hide My Email, missing display name, and sign-out. [Apple review guidelines, 4.8](https://developer.apple.com/app-store/review/guidelines/#login-services)

Configuration checklist:

- [x] Enable Sign in with Apple for `com.canonigod.rosterx`.
- [ ] Inspect the new signed release to confirm its provisioning profile and Apple authentication entitlement match.
- [x] Configure the enabled Supabase Apple provider for native `com.canonigod.rosterx` and web `com.canonigod.rosterx.web`, with nonce checks enforced.
- [ ] Recheck the web callback and native token audience on the signed release; rotate the OAuth secret before June 5, 2027.
- [x] Configure Apple server secrets. Keep private keys and Supabase service-role credentials server-side; never put them in Expo public environment variables or the app bundle.
- [x] Deletion Edge Function deployed with backend secrets; live non-Apple deletion verified.
- [ ] Check Supabase email delivery. If you send mail to Apple relay addresses, configure the sender/domain with Apple’s private email relay service. Verify delivery with Hide My Email; do not require a personal email to finish signing up.
- [ ] Test Google OAuth with the production redirect scheme and allowlist. Do not leave the provider limited to unpublished test users if ordinary users need access.

Account-creation apps must provide in-app account deletion, including associated data except legally required retention. Apple login deletion must also revoke the user’s Apple tokens. Deactivation or a support-email-only flow is insufficient for this app. [Apple account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/)

- [ ] In the actual release app, open Profile → Delete account; confirm success and that the session ends.
- [ ] Use disposable email, Google, and Apple accounts. Inspect the database and image storage after deletion: authentication identity, profile, owned uploads, roster contacts, memberships, events/votes, and user-generated shared content must follow the documented deletion policy.
- [ ] Verify how co-owned teams and shared championship records are handled. Do not silently delete another owner’s unrelated data, and do not leave deleted personal details behind.
- [ ] Verify server-side Apple token revocation, with a recent Apple authorization if needed. Deleting only the Supabase auth row does not establish that revocation occurred.
- [ ] Confirm permission errors and network failures show an honest error, retain a recoverable session, and allow retry. Check deletion of an account that owns no teams and one with a populated season.
- [ ] Verify local cached account data is cleared and cannot appear when a different account signs in.

## 3. App Store listing copy

Use **RosterzX** in the name field (8 characters; maximum 30). Suggested subtitle: **Fair teams. Better football.** (28 characters). Suggested primary category: **Sports**. Secondary category is optional; do not add one unless it accurately describes the app.

**Description draft**

> Make your next football game easier to organize.
>
> RosterzX helps organizers manage players, build balanced teams, and follow their championships throughout the season.
>
> • Keep player rosters, positions, availability, and skill ratings together.
> • Generate balanced teams for pickup games.
> • Manage private or public championships and record match results and events.
> • Follow season statistics and Golden Ball voting.
> • Share team lineups when you choose.
> • See championship updates inside the app.
>
> An account and an internet connection are required for shared features. Golden Ball voting recognizes players within your championship; it is not a paid competition or a betting feature.

Only retain each bullet if available in the submitted build. Avoid claiming push notifications, automatic live score feeds, professional league affiliation, prizes, or features scheduled for later.

**Keywords draft** (86 UTF-8 bytes):

```text
football,soccer,pickup,teams,roster,lineup,championship,league,season,players,balanced
```

**Promotional text draft**

> Organize your players, generate balanced football teams, and keep your championship season in one place.

**Other fields**

| Field | What to enter |
| --- | --- |
| Name | RosterzX |
| Version | 1.0.0; ensure it matches the uploaded build |
| Copyright | 2026 David Rittenhouse Canonigo |
| Support URL | https://roster-x.vercel.app/support |
| Privacy Policy URL | https://roster-x.vercel.app/privacy |
| Marketing URL | Optional; only use an actual public product page |
| Review contact | David Rittenhouse Canonigo; info@linkely.io; private review phone already saved in App Store Connect |
| Sign-in required | Yes; enter a working seeded demo account |
| Price | Free if no purchase flow is introduced |
| Release | Manual; `automaticRelease: false` in store.config.json |

Apple’s version metadata permits a 4,000-character description, 100-byte keyword field, and 170-character promotional text. Confirm the current form limits when entering localized copy. [Apple platform version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)

## 4. App privacy questionnaire

Do **not** select “Data Not Collected”: account records and roster content are sent to Supabase. The table is a disclosure draft based on current source and must be reconciled with the final build, Supabase project settings, hosting/log retention, and any added SDKs. Apple’s definition covers integrated third parties too. [Apple App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/)

| Apple data type | Current reason | Purpose / linked / tracking draft |
| --- | --- | --- |
| Contact Info → Name | Profile/player names and provider-supplied name | App Functionality / Linked / No tracking |
| Contact Info → Email Address | Login, roster contacts, organizer access | App Functionality / Linked / No tracking |
| Contact Info → Phone Number | Optional profile/player phone fields | App Functionality / Linked / No tracking |
| Identifiers → User ID | Supabase account IDs and access relationships | App Functionality / Linked / No tracking |
| User Content → Photos or Videos | Uploaded profile/player/team images; photos currently | App Functionality / Linked / No tracking |
| User Content → Other User Content | Team/championship names and descriptions, ratings, results, events, votes, statistics, safety reports and block records | App Functionality / Linked / No tracking |
| Contacts | Assess manually entered third-party player/owner contact lists against Apple’s contact-list definition; no device address-book import exists | If applicable: App Functionality / Linked / No tracking |
| Other data / diagnostics | Inspect hosting, database/auth request logs, crash reporting, IP handling, and retention before selecting | Answer from actual collection and purpose; do not guess “none” |
| Location | Team location is manually entered free text; no GPS collection in current feature set. Assess address/coordinate content and provider IP-derived location practices | Disclose applicable type if actually collected |
| Purchases, financial info, health, advertising device ID, browsing/search history | No corresponding feature or SDK identified in the reviewed mobile dependencies | Recheck release binary and providers before selecting no |

Optional entry is still collection when users submit it. Personal player ratings and match stats are sports app content, not automatically Health & Fitness data. Do not mark information “not linked” merely because the account ID is a UUID. Do not mark Apple relay email as anonymous. Current app code has no ads or cross-app tracking SDK, so tracking and an ATT prompt are not planned; reassess if partners use app data for tracking. The published policy and App Store answers must agree. [Apple privacy definitions and questionnaire](https://developer.apple.com/app-store/app-privacy-details/)

## 5. Age rating and content rights

Complete the current questionnaire in App Store Connect rather than choosing an age badge in advance. Disclose user-generated content, sharing/messaging capabilities where applicable, and actual safeguards. Do not answer “no UGC” simply because there is no chat. Answer all mature-content, violence, gambling, contests, advertising, unrestricted web access, and health questions from actual behavior. Championship rankings and Golden Ball voting are competition features even without payment or prizes. The current draft sets `contests: FREQUENT_OR_INTENSE` because competition and season rankings are core features, `userGeneratedContent: true`, and gambling/loot boxes/advertising false. This is a truthful conservative draft for the final questionnaire, not a promised age rating. Apple defines contests to include competing for rankings or personal goals, including sports; no paid prize is required. [Apple age rating definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions) Do not select Kids Category unless you intentionally meet its additional obligations. Apple calculates ratings and regional differences from the answers. [Apple age rating setup](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/)

Check content rights in App Information against the licensed materials and content actually included. Original artwork has replaced the prior footballer hero; check that the final binary and screenshots use the replacement and retain rights records for remaining assets.

## 6. Screenshots and icon

Capture the **actual release app** with fictional sample data. Suggested sequence: balanced lineup, player roster, championship overview, match events/results, season statistics/Golden Ball. Keep text legible and crop out private email addresses, phone numbers, tokens, and debugging overlays. Do not create fake functional screenshots or show unavailable functionality.

Apple accepts 1–10 JPEG/PNG screenshots per device size. Use the current specification table for the required iPhone display family and any iPad support actually enabled; upload the accepted native pixel dimensions. Do not enable iPad solely to reuse enlarged iPhone images. An app preview video is optional. [Apple screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)

- [ ] Supply the production app icon; check transparency/platform requirements in the upload validation.
- [ ] Capture clean screenshots showing RosterzX and the replacement original artwork.
- [ ] Check every advertised feature against the uploaded version.
- [ ] Keep screenshots and their source test data in a reproducible local folder; none have been created by this guide.

## 7. Copy-paste App Review notes

Replace bracketed items and remove unverified claims before pasting. Credentials belong in App Store Connect’s protected sign-in fields, not a public document or Git.

```text
RosterzX helps football organizers manage rosters, generate balanced
teams, record championship matches, and view season statistics.

Sign-in is required. The demo account supplied in the sign-in fields is active
and contains fictional sample data. No one-time code or special network is
required for that account. [Verify this before submission.]

Review path (confirm exact labels against this build):
1. Sign in using the supplied email/password demo account.
2. Open the sample roster [NAME] to view players and generate balanced teams.
3. Open Championships → [SAMPLE NAME] to view matches and season statistics.
4. Open Profile to edit optional profile information or delete the account.

Apple and Google sign-in are also available. Apple Hide My Email is supported.
Account deletion: Profile → Delete account → confirmation. Please use the
separate disposable deletion account [IF PROVIDED] for destructive testing.

Championship notifications appear inside the app; this version does not send
push notifications. There are no payments, subscriptions, advertising,
real-money betting, or paid contests. Golden Ball is player recognition voting.

Content safety controls: Open a championship → Report content / Block organizer.
Championships → Safety / Blocked organizers shows reporting status and unblock
controls. Trusted moderators have a queue for reviewing and hiding content.
[Verify these paths and filtering on the submitted build before using these notes.]

Privacy policy: https://roster-x.vercel.app/privacy
Support: https://roster-x.vercel.app/support (info@linkely.io)
Terms: https://roster-x.vercel.app/terms
Review contact: David Rittenhouse Canonigo; see private contact fields.
[Describe any region-specific behavior, or state none only after verifying.]
```

Keep all backend services live for the entire review. Reviewer credentials must expose all relevant roles/features; provide a second organizer account if required. Update notes when the build changes. [Apple complete-review guidance](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review/)

## 8. Build, TestFlight, and submit

1. Confirm the correct bundle identifier, Apple team, app ID, version 1.0.0, and a fresh build number in the actual release configuration. Check production Supabase URL/key, callback URLs, access policies, storage permissions, and Apple/Google providers. Verify required Expo public variables are present during the release build.
2. Use the repository’s configured EAS/Xcode distribution workflow. Build a signed App Store binary. Run upload validation, including SDK/privacy manifest and required-reason API checks for bundled dependencies. Inspect permission strings: request only used permissions, with plain descriptions of why each is needed. Answer export-compliance questions from the actual encryption used; do not blindly choose an exemption.
3. Upload to the existing app record **6843536053**, wait for processing, and resolve warnings. Do not create a duplicate app record to work around name availability.
4. Install the processed build via TestFlight on a real supported iPhone. Test cold launch, onboarding, email/password, Google, Apple Hide My Email, roster CRUD, team generation, photo denial/upload, public/private access, events/results, statistics/voting, sharing, in-app notifications, offline errors, sign-out, deletion, and switching accounts. Test public and private data access with unrelated accounts.
5. Test the smallest supported screen, large text, VoiceOver labels, keyboard dismissal, and interrupted network requests. If iPad remains supported, test an iPad layout too. Confirm web privacy/support links work from the release app without requiring sign-in.
6. In App Store Connect, finish agreements, availability, pricing, content rights, age rating, privacy answers, support/privacy links, screenshots, review contact and credentials. Complete any regional trader/contact requirements that the account or territories require.
7. Select the processed build for version 1.0.0, resolve all form validation, choose manual release, then submit for review. Save the build number and a private record of completed checks. Submitting is not the same as approval or publication.
8. Monitor App Review messages. For a rejection, reproduce the exact issue on that build, fix it, retest, upload a new build when necessary, and respond with the concrete change and navigation. After approval, verify the final listing, then manually release when ready.

Build 11 is signed and finished; Apple entitlement is verified. Deletion Edge is deployed and its non-Apple live cleanup passed. Private reviewer credentials are saved to App Review. Physical-device Apple consent/revocation, a production moderation exercise, final screenshots/upload processing and Apple approval must still be verified. The repository store.config.json uses the supported EAS localized `supportUrl`/`privacyPolicyUrl` fields and manual release; `/terms` is linked in review notes/public pages rather than invented as an unsupported metadata field.

## Release preparation status

December 7, 2026: both Apple sign-in providers configured; deletion Edge deployed and verified with a disposable account, including nested uploads; Storage writes reject deleted accounts with stale JWTs. The App Store listing is named RosterzX. The unused Expo Go record was renamed RosterzX Legacy Draft. Private reviewer credentials and contact details are saved only in Apple review fields.

Production build 11: `a5424c26-ae53-4bae-810a-842ae8dfc74b`. Upload submission: `73dc4dca-153a-4882-97d8-f7306b0d784c`. A scheduled upload is not an App Review submission or approval. Check processing and select the newest build before review.

Apple age questionnaire saved via the current API: user content, public discovery/social features, shared match locations and frequent competitions are disclosed. The installed EAS metadata client omits newer required `socialMedia`, `socialMediaAgeRestricted`, `sharedLocation` and `datingAndRelationships` fields; a future `eas metadata:push` may fail until its client is updated. Check these answers in App Store Connect; do not blindly replace them with an older export. The app does not use an under-13 social-feature gate and does not claim one.

Build 11 finished successfully. Inspection of both the provisioning profile and signed binary confirms `com.apple.developer.applesignin = [Default]` for `com.canonigod.rosterx`. The web main deployment for commit `bdb57c4` is READY and `/privacy`, `/support`, `/terms` all return HTTP 200 publicly.

App Privacy: an unpublished draft has been prepared in App Store Connect for name, email, phone, account ID, photos, other user content, manually entered contacts, organizer interaction logs, support/safety reports and other operational data, all linked for app functionality and no tracking. Reconcile the draft with actual service retention and provider behavior before publishing; do not select Data Not Collected.

The private App Review phone must not be reused for public support or any public EU trader contact. Public support is info@linkely.io. If Apple requires public trader details, review the requirement and provide appropriate public business contact information separately.

Live backend verification also confirmed unauthenticated deletion is rejected and the deleted disposable account cannot upload a new photo with its old access token. Existing user accounts were not touched. Current checks: 65 native unit tests, 91 native UI tests, 209 web tests, native TypeScript and iOS bundle export, web lint and production build.

## App Store Connect status for build 11

Apple processed build 11, and it is attached to version 1.0.0. Apple accepted four iPhone screenshots showing the lineup, saved match, player roster, and championship. The listing description, keywords, and copyright were restored and passed Apple's submission validation.

Apple's review check still requires three items in [App Store Connect](https://appstoreconnect.apple.com/apps/6843536053/distribution):

1. **App Privacy.** Review the saved disclosure draft against the app's real data practices and select **Publish**.
2. **App Information → Content Rights.** Complete the rights declaration. The bundled soccer artwork is original. The app can display photos uploaded by users, which are covered by the community rules.
3. **Pricing and Availability.** Set the price to **Free** if that is the intended price and check the selected territories. Apple's current pricing API requires credentials unavailable to the signed-in CLI session.

After those requirements are satisfied, choose **Add for Review**, then **Submit to App Review**. Manual release is selected. Before submitting, use build 11 on a physical iPhone to verify first sign-in with Hide My Email and Apple account deletion with a separate test account.
