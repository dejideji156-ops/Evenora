# EVENORA project rules

## Architecture
- EVENORA is an independently maintained React + TanStack Start application.
- The web application is built for Cloudflare Workers; Capacitor packages the locally built client from `dist/client`.
- Do not add Lovable runtime, SDK, gateway, server, connector, or deployment dependencies.
- Supabase is the application database, authentication, and private document storage provider.
- Paystack is the payment provider. Keep all Paystack secret-key usage in server-only modules.

## Data and security
- User-owned browser CRUD must use the Supabase browser client and rely on row-level security.
- Service-role credentials are server-only and must never be placed in `VITE_*` variables or an APK.
- Keep SQL migrations in `supabase/migrations/`. Drizzle SQL is the schema source history; new project setup must use the consolidated Supabase baseline.
- Never apply the fresh-project baseline to an already initialized database. Existing databases should receive only migrations they have not applied.
- Keep private documents in the `evenora-private` bucket with user-scoped object policies.
- Never commit credentials, tokens, or .env files.

## Application
- Signed-in routes live under `src/routes/_authenticated/`; the session is browser-managed.
- Signed-in pages use `src/components/AppShell.tsx`.
- Section-to-record-kind mapping lives in `src/lib/sections.ts`.
- Interface classes use the `ev-` prefix and design tokens in `src/styles.css`.
- Load `src/lib/paystack.server.ts` dynamically from server handlers only.
- A subscription changes only after verifying the transaction or subscription directly with Paystack.
- A paid plan must never be granted from browser input or an unverified webhook payload.

## Verification
- Run `npx tsc --noEmit`, `npm test`, and `npm run build` before considering a change complete.
- A successful build is not proof that Cloudflare runtime secrets, Supabase connectivity, payments, or Android packaging work; test those separately.
