# EVENORA — Your Life Atlas

EVENORA is a life-management application for organising tasks, bills, subscriptions, repairs, documents, household responsibilities, appointments, goals and other important details in one workspace.

## Technology
- React 19 + TanStack Start
- Supabase Authentication, PostgreSQL and private Storage
- Cloudflare Workers for the application server
- Paystack for subscription payments
- Capacitor for Android packaging

## Environment

See `.env.example` for the complete variable list.

Public build-time settings:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_SERVER_FN_ORIGIN` (Cloudflare Worker URL)

Server-only settings:
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `PAYSTACK_SECRET_KEY`
- `APP_URL`
- `APP_ALLOWED_ORIGINS`

Never expose service-role or Paystack secret keys to browser code or an Android package.

## Database setup

For a brand-new Supabase project, apply the migrations in `supabase/migrations/` in filename order. The consolidated baseline creates the existing EVENORA schema, RLS policies, auth triggers, billing tables, verification tables and private document bucket.

**Do not apply the fresh-project baseline to an existing database.** For an existing database, inspect its migration history and apply only missing migrations. Creating a new Supabase project does not transfer old users, records, or stored files.

## Local development

```sh
npm install --legacy-peer-deps
npm run dev
```

## Validation

```sh
npx tsc --noEmit
npm test
npm run build
```

## Cloudflare deployment

The Worker is configured in `wrangler.jsonc`. Deploy only after Cloudflare credentials and all runtime variables/secrets have been configured. A successful local build does not prove the deployed Worker can reach Supabase or Paystack.

## Android

Capacitor is configured to package the locally built client from `dist/client`; the Android native platform still needs to be generated/synced and built before an APK can be produced.
