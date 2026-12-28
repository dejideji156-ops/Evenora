# EVENORA bug fix and UI update

## Fixed
- The Today workspace previously used `toISOString()` to derive today's date. That returns a UTC date and can shift the calendar day for users in other time zones. It now uses local year/month/day values.
- The Today workspace previously displayed every unfinished record, including records due in the future. It now shows overdue, due-today, and undated open records, while leaving future-dated records in their own sections.
- Completed records could not be reopened from the list. The completion control now toggles between open and completed and announces the correct action to assistive technology.
- Open records past their due date now show an Overdue label.

## UI improvements
- Replaced the narrow mobile icon rail with a fixed, horizontally scrollable bottom navigation bar so all workspace sections remain reachable on small screens.
- Added bottom safe-area spacing, larger touch targets, clearer completed-record styling, and visible keyboard focus states.

## Validation
- TypeScript/TSX syntax transpilation passed for the changed application file and the new date helper/test.
- CSS brace-balance check passed.
- Full Vitest, lint, and production build were not run: dependency installation timed out in this environment. Run `npm install`, then `npm test`, `npm run lint`, and `npm run build` before release.
- These changes do not constitute an Android build or Uptodown approval.


## Product and engagement update
- Added a compact weekly momentum card to the Today screen with current streak, personal best, and active days across the last seven local calendar days. It is based on actual completion timestamps, not app opens.
- Added database migration `drizzle/migrations/0007_completion_activity.sql` to create a private, append-only completion history, backfill existing completed records, and record future completion transitions. Apply the migration to Supabase before deploying this revision.
- Replaced generic repeated sidebar icons with icons that match each workspace section.
- Added unit coverage for streak calculation, including yesterday's grace period and expired streaks.

- Added a Documents attachment workflow: attach a supported file up to 10 MB while creating a document record, upload it to the private Supabase bucket, save metadata, open it using a short-lived signed URL, and remove it from the private bucket. The bucket migration is `0008_private_document_bucket.sql`.
