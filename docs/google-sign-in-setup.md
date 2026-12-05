# Google sign-in activation

The web and iOS applications implement Google sign-in using Supabase. Google credentials belong only in the hosted provider configuration; never put the client secret in either app, an environment variable exposed to clients, or Git.

## Configuration status

The existing OAuth web client is in Google Cloud project `carrfolio`. Its matching downloaded credentials were located from the referenced "Fix admin dashboard and settings" conversation. The current Google configuration rejects the RosterX callback with `redirect_uri_mismatch`. The Supabase provider is now enabled with the matching client ID and secret, configured through the terminal using the existing CLI keychain login. The iOS and local web callback URLs are allowlisted. Public provider status and both OAuth redirects to Google were verified. Google itself still rejects the RosterX callback with `redirect_uri_mismatch`. No browser was used to authenticate to Supabase.

1. In Google Auth Platform → Clients, add this authorized redirect URI to the existing web client, preserving every existing callback:
   `https://piybkevfwxcdrclrnvgi.supabase.co/auth/v1/callback`
2. **Complete:** the RosterX Supabase Google provider is enabled with the matching client credentials. Only standard identity/email/profile scopes are requested; email confirmation and nonce settings were preserved.
3. **Complete for local/iOS:** Supabase allows `rosterx://auth/callback`, `http://localhost:3000/auth/callback` and `http://localhost:3000/reset-password`. Site URL remains `http://localhost:3000`. Add the corresponding exact production web callback/reset URLs before deploying.
4. Verify the public Auth settings show Google enabled, that an OAuth authorization request redirects to Google, and that Google no longer reports a redirect mismatch. Then test a full account sign-in on web and an installed iOS/development build.

## Application behavior

Both login and registration offer Continue with Google and prevent simultaneous email/Google submissions. Web returns through `/auth/callback`. iOS uses the system browser authentication session and the `rosterx` scheme; cancellation is harmless, callback paths/tokens are validated, and duplicate callback delivery is handled once. Google login requires an installed/development iOS build because Expo Go does not register the app's URL scheme.

Live terminal checks confirm the Supabase Google provider is enabled and both web/iOS requests redirect to Google. A full Google login still cannot complete until step 1 is done in the Google Cloud OAuth client. The terminal has no active gcloud login; the downloaded client secret grants OAuth application authentication, not Google project administration.
