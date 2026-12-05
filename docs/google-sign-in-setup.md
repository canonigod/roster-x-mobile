# Google sign-in activation

The web and iOS applications implement Google sign-in using Supabase. Google credentials belong only in the hosted provider configuration; never put the client secret in either app, an environment variable exposed to clients, or Git.

## Pending hosted configuration

The existing OAuth web client is in Google Cloud project `carrfolio`. Its matching downloaded credentials were located from the referenced "Fix admin dashboard and settings" conversation. The current Google configuration rejects the RosterX callback with `redirect_uri_mismatch`. No hosted Google settings have been changed yet; authenticated project-management access is required.

1. In Google Auth Platform → Clients, add this authorized redirect URI to the existing web client, preserving every existing callback:
   `https://piybkevfwxcdrclrnvgi.supabase.co/auth/v1/callback`
2. In the RosterX Supabase project's Google authentication provider, set the matching web client ID and secret, then enable Google. Request only the default identity/email/profile scopes. Preserve nonce validation and email confirmation settings.
3. In Supabase URL Configuration, preserve the site URL and existing redirects. Add `rosterx://auth/callback` for iOS, `http://localhost:3000/auth/callback` and `http://localhost:3000/reset-password` for local web development, and the corresponding exact callback/reset URLs for the actual production web origin before deploying.
4. Verify the public Auth settings show Google enabled, that an OAuth authorization request redirects to Google, and that Google no longer reports a redirect mismatch. Then test a full account sign-in on web and an installed iOS/development build.

## Application behavior

Both login and registration offer Continue with Google and prevent simultaneous email/Google submissions. Web returns through `/auth/callback`. iOS uses the system browser authentication session and the `rosterx` scheme; cancellation is harmless, callback paths/tokens are validated, and duplicate callback delivery is handled once. Google login requires an installed/development iOS build because Expo Go does not register the app's URL scheme.

Application tests do not prove that the hosted provider is enabled. The setup above remains pending until access is established and the changes are verified.
