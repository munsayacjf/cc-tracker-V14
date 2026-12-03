# CC Tracker React migration

This isolated workspace lives on the react-migration branch. The existing V14 app remains intact at the repository root and is the reference implementation.

## Stack
- React 19
- Vite 7
- Tailwind CSS 4 with the Vite plugin
- React Router
- Lucide React
- Supabase JS client

## Setup
1. cd react-app
2. cp .env.example .env
3. Add the existing Supabase project URL and anon/public key to .env
4. npm install
5. npm run dev

## Migration safety
- Do not modify production main during migration.
- Preserve encryption, IndexedDB key storage, QR/ECDH pairing, Supabase auth, sync, data schema, import/export and calculations.
- Port one feature at a time and compare with V14 using the same test data.
- Do not connect production user data until compatibility and security tests pass.
- Never add Supabase service-role keys or private credentials to the client.

## Status
Scaffold only. The initial React pages establish the app shell and visual direction. Dashboard data, calendar calculations, authentication, encryption, pairing, and other V14 workflows still need to be ported and tested before replacing V14.
