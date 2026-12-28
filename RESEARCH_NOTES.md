# EVENORA — product and Android release research

Research date: 28 December 2026. The recommendations below are tied to the actual EVENORA source architecture, not a generic app template.

## What was changed in this revision

1. **A calm progress loop:** a Today-screen weekly momentum card measures completed responsibilities, not app opens or logins. It shows current consecutive completion days, best run, and a seven-day activity strip. The personal best survives breaks; no streak-loss push messages, artificial scarcity, or forced daily check-ins are used.
2. **Completion history:** an append-only, row-level-security-protected `life_item_completions` table records transitions into `completed`. This means reopening or deleting a task does not erase the activity history. Migration: `0007_completion_activity.sql`.
3. **Actual document attachments:** the Documents section can attach a file up to 10 MB when creating a document record, upload it into a private Supabase Storage bucket, retain metadata, create a five-minute signed URL for opening, and delete the private object. Migrations: `0008_private_document_bucket.sql` (the existing `documents` table and storage policies are reused).
4. **Cleaner mobile navigation:** section-specific icons replace repeated generic icons, and the earlier horizontally scrollable bottom navigation remains in place.
5. **Earlier reliability fixes remain:** local-calendar date handling, Today filtering, reversible completion, mobile safe-area padding, larger touch targets, and keyboard focus visibility.

## Why these additions

EVENORA's core value is reducing the mental load of life administration. A small completion-based progress indicator supports a sense of progress without turning the app into a game. A private attachment workflow addresses the real task of keeping a receipt, warranty, bill or document beside the responsibility it belongs to. The rest of the navigation stays familiar and uncluttered.

## Android requirements that remain before an Uptodown submission

- **Native reminders:** use Capacitor Local Notifications. Android 13+ requires runtime notification permission checks. Exact alarms are a separate Android 12+ permission/setting and should not be requested unless exact timing is central. Prefer normal/inexact reminders for ordinary life-admin tasks.
- **Native file selection:** the current upload uses the HTML file input, which can work in a browser/WebView, but the release should be tested with Android's Storage Access Framework/system picker and content URIs. Avoid broad storage permissions.
- **Share/export:** use the native Android share sheet for records and downloaded files. Verify FileProvider paths for files outside the cache directory.
- **Back navigation:** listen for Android hardware back events and navigate through the app history before exiting.
- **Offline:** add a local persistence layer and explicit sync queue only after conflict handling is designed; do not pretend that the current PWA shell cache is full offline support.
- **Server boundary:** keep Paystack secret keys, Supabase service-role credentials, payment verification and other server-only operations on the hosted server. A local Android bundle must call those secure hosted endpoints; do not copy secrets into the APK.
- **Testing:** test login, onboarding, all workspace sections, file upload/open/delete, notification permission denial, reminder delivery, payment checkout/verification/cancellation, account export/deletion, back navigation, offline/online transitions and app restart on physical Android devices.

## Primary references

- Uptodown, [App publication criteria](https://support.uptodown.com/hc/en-us/articles/360052792972-Uptodown-s-app-publication-criteria): rejects low-quality WebViews, incomplete functionality, unmodified templates and intrusive ads; expects original value, complete working features, enough depth and accurate store information.
- Capacitor, [Local Notifications v8](https://capacitorjs.com/docs/v8/apis/local-notifications): Android 13 notification permission checks and Android 12+ exact-alarm considerations.
- Capacitor, [App API v8](https://capacitorjs.com/docs/v8/apis/app): Android back-button event handling and restored plugin results.
- Capacitor, [Share API v8](https://capacitorjs.com/docs/v8/apis/share): native share sheet and Android FileProvider configuration.
- Capacitor, [Network API v8](https://capacitorjs.com/docs/v8/apis/network): connection state and network-change events.
- Android Developers, [Storage Access Framework](https://developer.android.com/guide/topics/providers/document-provider): system picker for user-selected documents across local and cloud providers.

## Important release gate

Apply database migrations `0007_completion_activity.sql` and `0008_private_document_bucket.sql` to the Supabase project before deploying this source revision. Then run the full test, lint and production build commands. This ZIP is an updated source package, **not an APK**. It has not been installed on a device, and Uptodown approval cannot be guaranteed.
