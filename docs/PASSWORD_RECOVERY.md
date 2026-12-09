# Development password recovery

The current frontend runs locally through Expo at `http://localhost:8082`.
Vercel hosts the authenticated API, not the Expo frontend. The served frontend
was checked against `https://upijkvzhlxxppnshowdy.supabase.co`: its compiled public
key matches the local configuration and that project's Auth settings endpoint
returns 200 with email authentication enabled. No private key is used by the app.

The failed recovery links used Supabase's default `http://localhost:3000` Site
URL, where no application was listening. The project Site URL is now
`http://localhost:8082`, with the exact `http://localhost:8082/` redirect allowed.
The app now handles recovery sessions and expired links, and offers **Forgot
password?** on its web sign-in screen.

## Reset the existing account privately

1. Keep Expo running on the Windows PC. If it is stopped, run
   `npx expo start --lan --port 8082` in the repository.
2. On that same PC, open `http://localhost:8082`, enter the existing app account's
   email, and click **Forgot password?**. Alternatively use **Send password
   recovery** in that user's Supabase Authentication panel.
3. Open only the newest recovery email, once, on the same PC. Old emails retain
   their old redirect and used/expired links cannot be reused. Do not share the
   link or its URL fragment in chat or screenshots.
4. Enter and confirm a new password (at least 12 characters) in the app's
   **Reset your password** screen, then click **Update password** yourself.
5. Click **Return to sign in** and sign in with the existing email and new
   password. You can then use the same credentials in Expo Go on the iPhone.

`localhost` on an iPhone refers to the phone, not the PC. This development reset
flow must currently be completed on the PC. A deployed HTTPS web frontend and
native recovery deep links remain future work; the Vercel API URL cannot serve
the Expo recovery form. Do not change the redirect to the API URL.

## Security and verification

The SDK validates the recovery session against Supabase before enabling the
form. Passwords are sent directly to Supabase Auth via `updateUser({ password })`,
never to the application backend, logs or local evidence storage. Recovery
tokens stay in the memory-only browser Auth client and are removed from the
address bar. The recovery screen prevents mounting the inspection workspace;
it performs no processing, membership writes or account creation/deletion.
After success it discards the local recovery session and asks for a fresh login.

The original UUID `0b43df78-d25b-4129-82e1-8cdd6eefec9d` and administrator
membership in Impulse Inspect Development were verified and left intact.
Supabase may update `last_sign_in_at` when a recovery link is consumed; that
alone does not prove password sign-in or a completed password change.

`npm run test:auth` runs isolated desktop/mobile browser tests with intercepted
synthetic Auth requests: valid recovery, mismatched confirmation, password-only
update, return to sign-in, rejected sessions, expired links, URL cleanup,
memory-only sessions and explicit reset-email redirects. It sends no real email
and changes no real password. The owner must still complete the real email and
password-entry steps privately. Paid AI remains disabled.
