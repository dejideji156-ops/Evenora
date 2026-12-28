# EVENORA Android port — Uptodown readiness

This document records findings from the uploaded source archive. It is an engineering checklist, not a claim that the Android app is already built or approved.

## Goal

Deliver a real Android application with meaningful Android integration while preserving the existing EVENORA product, Supabase authentication/data, and protected billing/account operations. Do not submit a plain website wrapper as the Android release.

## Source architecture found

- React 19 + TanStack Start + TanStack Router.
- Vite configuration uses `@lovable.dev/vite-tanstack-config`; the build config includes a Nitro/Cloudflare server target.
- Supabase JS is used directly by authenticated client routes.
- Server-only operations are implemented with TanStack `createServerFn` and authenticated middleware.
- Paystack checkout, payment verification, subscription cancellation, currency overview, owner currency checks, account export, and account deletion depend on those server functions.
- A PWA manifest and service worker already exist, but the service worker only caches a small app shell and does not implement reliable offline record storage/synchronisation.
- The database schema contains `reminders` and `documents` tables. The current source revision now adds a private document attachment workflow, but a complete reminder scheduler and native Android notifications are still missing.

## Blocking architecture decisions

1. The Android app must not expose Supabase service-role credentials or Paystack secret keys.
2. The server-only billing/account operations must remain behind the existing trusted server. A local-only Capacitor build cannot simply call TanStack server functions at its own `file://` origin.
3. A production Capacitor build must bundle the app assets locally; a remote website URL as the entire app is not an acceptable final implementation for this project.
4. The native app needs tested Android implementations for local notifications, document picking, file sharing/export, and Android back navigation.
5. Offline mode must clearly distinguish locally saved data from cloud-synchronised data and safely reconcile changes after reconnecting. The current service worker is not enough.

## Implementation sequence

- [ ] Preserve the original hosted app and Supabase project; do not change production credentials.
- [ ] Define a client/server boundary so a locally bundled Android client can securely call the existing hosted server operations.
- [ ] Add Capacitor Android project and native app identity, icons, status/navigation handling, and lifecycle integration.
- [ ] Implement reminder creation/editing and schedule/cancel real Android local notifications. Request notification permission contextually on Android 13+; do not request exact-alarm access unless the product truly needs minute-perfect alarms. Capacitor documents that Android 13 requires notification permission checks, and exact alarms have separate Android 12+ access rules.
- [x] Add a basic authenticated document attachment flow using the browser/Android file chooser, private Supabase Storage, metadata records, and short-lived signed URLs.
- [ ] Upgrade the file chooser to a tested native Android document picker and add native share/export. Use Android's system document picker rather than broad storage permissions.
- [ ] Implement offline-first local persistence and a safe sync queue; test conflict/error cases. Show a clear offline/sync state and never claim queued changes are synced before server confirmation.
- [ ] Test sign-up, sign-in, password reset, onboarding, all main sections, billing, account export/deletion, notifications, files, offline/online transitions, and app restart.
- [ ] Build and sign release APK; inspect permissions and package metadata; install and test on a physical Android device.
- [ ] Only then prepare the Uptodown submission and its privacy/support information.

## Product improvements included in this source revision

- The Today screen now includes a compact weekly momentum card: current completion streak, personal best, and seven-day activity dots. It is deliberately forgiving: a missed day does not delete the personal best, and there are no streak-loss warnings or forced check-ins.
- Completion history is stored as append-only events in `life_item_completions`; migration `0007_completion_activity.sql` creates the RLS-protected table, backfills currently completed items, and records future completion transitions. History remains available if an item is reopened or deleted. **Apply this migration to the Supabase database before deploying this revision**, otherwise the Today progress query will fail because the new table will not exist.
- The Documents section now supports attaching a file (up to 10 MB) when creating a document record, uploading it to the private `evenora-private` Supabase Storage bucket, saving metadata, and opening it through a short-lived signed URL. Supabase migration `20261228000200_private_document_bucket.sql` ensures that private bucket exists. Apply both migrations before deploying.
- Workspace navigation now uses section-specific icons instead of reusing a few generic icons.
- The previous local-date, Today filtering, reversible completion, mobile bottom-navigation, touch-target and focus-state fixes remain included.

## Uptodown review requirements checked

Uptodown's current publication criteria explicitly reject low-quality WebViews that merely display a website, incomplete functionality, unmodified templates, intrusive advertising, and apps with unclear purpose. It looks for original value, working functionality, enough depth, and accurate store information. Therefore a Capacitor shell alone is not a sufficient release milestone: native reminders, private document workflows, share/export, correct Android back handling, and real-device stability testing still need to be implemented and verified.

## Current verification status

- Source files inspected: yes.
- Dependency installation: not completed in this environment (the initial `npm install` attempt timed out).
- Android SDK / Gradle build environment: not detected.
- APK/AAB generated: no.
- Physical-device tests: not run.
- Uptodown approval: not established; approval is decided by Uptodown review.
