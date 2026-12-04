# V14 → React migration

The React application is being rebuilt against the V14 source of truth. V14 remains the production app on `main`; all migration work stays on `react-migration`.

## Compatibility preserved

- Supabase project, Google OAuth session and `cc_tracker_data` row shape
- V14 IndexedDB database `cc-tracker-device-keys`, object store `keys`, and per-user CryptoKey record
- V14 AES-256-GCM envelope format and payload structure
- V14 ECDH P-256 / HKDF-SHA256 trusted-device pairing protocol and `cc_device_pairings` table
- V14 encrypted backup format and restore path
- Existing tracker fields: cards, buys, installments, archives, reconciliations, categories, recurring expenses, savings goals, monthly income and profile name

## React modules migrated so far

- Google sign-in and protected routes
- Encrypted cloud load/save, encrypted browser cache, offline fallback, realtime refresh and conflict pause
- Device pairing in both directions (scan a trusted device QR, or show a QR for another device)
- Dashboard due-this-month summary, upcoming payments, card filter, billing calendar and statement-cycle purchases
- Cards: add/edit/delete, billing details, credit limits, designs, activity and upcoming payments
- Purchase and installment entry
- Payments: due-date groups, mark paid, installment paid-month history, completed archive and restore/delete actions
- Analytics: monthly spending, credit utilization, installment commitments, recurring expenses, savings goals, financial health estimate and obligations forecast
- Profile: account details, statement reconciliation, encrypted backup/restore and trusted-device pairing

## Safety and rollout

- Do not deploy this branch over V14 until real-account testing is complete.
- The React app must be served on the same origin as V14 (a different path is okay) to reuse the existing IndexedDB CryptoKey. A localhost/dev origin has a separate IndexedDB; use the V14 trusted-device pairing flow when testing there.
- Google OAuth must allow the React callback URL in Supabase Auth redirect URLs.
- Never create a replacement cloud row for an account whose encrypted row exists but whose device key is missing. The app must show pairing instead.
- Validate data counts, card metadata, purchases, installments, archives and reconciliation records against V14 before enabling normal use.
- The production `main` branch has not been changed.
