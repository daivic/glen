# Glen for iOS and Android

This Expo SDK 54 app talks to the same Go portal as the web client. It does not ship a local database or credentials. Use Node 24 and npm.

1. Start a **separate** Glen instance following [the optional demo instructions](../DOCKER.md#optional-demo). Do not enable demo mode on a private database.
2. From `mobile` run `npm ci`, then `EXPO_PUBLIC_GLEN_URL=https://your-glen-origin.example npm start`. Use a trusted HTTPS origin without a path (no `/api`). This is public build configuration, never a secret. Use an SDK 54-compatible Expo Go or development build. For local development only, omitting the variable defaults to `http://localhost:3000` on iOS and `http://10.0.2.2:3000` on Android emulators. Where cleartext is disabled or on a physical device, use HTTPS. Configure the HTTPS origin at bundle time for release builds.
3. Pick Stayer or Lister and sign in. On demo servers, try each demo account separately. The top switch changes the **view of the same account**. Sign out under Profile before trying the other demo identity. Reload with the refresh button. Notifications are account-wide, while conversations are scoped to the current view.

The server owns permissions, balances and transactions. Requests use the existing HttpOnly cookie via native networking. No passwords, session tokens or portal snapshots are written to JS storage. The app hides its view while inactive and discards the workspace and drafts on background. Use Sign out to revoke a session. After a connection failure, check the latest state before resubmitting a write.

## Verification

- `npm run typecheck` and `npm test` (Node 24). The renderer tests substitute native primitives and synthetic data. They do not test actual native widgets, networking or cookies.
- `npx expo export --platform all` checks both JavaScript bundles, not native compilation or signing.
- Before release, test native cookie persistence and revocation, app switcher privacy, authenticated images, keyboard and safe areas, and foreground refresh on both platforms. With isolated demo accounts, apply for a home, review it as the owner, exchange messages, submit and resolve maintenance, and reconcile payment changes with the web portal. Do not use real payments in smoke tests.

Use web for private account enrollment and recovery, bulk imports, bank matching, reconciliation and detailed reporting. This is not a replacement for the web accounting workflow. Mobile currently fetches the complete `/api/state` snapshot rather than paginated or live updates.

The header uses `frontend/public/logo.svg`; `welcome.jpg` is the existing third Glen [photo](../frontend/photos.txt).
