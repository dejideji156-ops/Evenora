<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Signed-in pages live under `src/routes/_authenticated/` (client-only gate that redirects to `/`); `/` is the public sign-in page. Why: the session is in browser storage, so the server cannot gate.
- User-owned data is read and written with the browser client under RLS, through TanStack Query. Why: every policy scopes rows to the signed-in user, so no server function is needed for plain CRUD.
- Sidebar sections map to record kinds only through `src/lib/sections.ts`. Why: section labels are plural and the database only accepts the singular kinds.
- Interface classes are prefixed `ev-` and take colours from the tokens in `src/styles.css`. Why: keeps the ported stylesheet from clashing with Tailwind utilities.
- The service worker is registered only on the published site, never in the editor preview. Why: cached shells make the preview show stale builds.
- Every signed-in page renders inside `src/components/AppShell.tsx`. Why: one sidebar and top bar, so navigation and sign-out stay consistent.
- All Paystack calls live in `src/lib/paystack.server.ts` and are loaded with a dynamic import inside server handlers. Why: route and `*.functions.ts` modules reach the browser bundle.
- A subscription row changes only inside `confirmPayment`, `recordRenewal`, `syncSubscription` or `cancelSubscription`, each after reading the transaction or subscription back from Paystack; its test/live mode comes from Paystack's response, never from app settings or the browser. Why: nothing a browser or webhook body says may grant a plan.
- `effectivePlan` in `src/lib/plans.ts` mirrors `public.effective_plan` in the database; change both together. Why: the database enforces plan limits, the UI only displays them.
- Owner-only data is enforced in the database with `has_role`; the `/owner` route guard is only for navigation. Why: route guards do not protect data.
- Server functions return `{ ok: false, message }` with a message written for people and log the real error server-side. Why: internal errors must not reach the browser.
- A currency is chargeable only when `provider_currencies` marks it `available` after the provider itself confirmed it; the browser never decides the charge currency or amount, and `startCheckout` re-checks both. Why: a converted price must never be presented or charged in a currency the provider refuses.
- Exchange rates and converted prices are written only by `src/lib/currency.server.ts`; converted `plan_prices` rows (`source = 'converted'`) change amount only through the owner's recalculate action, which clears their provider plan codes. Why: a subscription plan at the provider is tied to one amount.
- Amounts in every currency are stored as hundredths of the unit (Paystack's convention, including currencies without subunits). Why: one rule for storage, conversion and display.
