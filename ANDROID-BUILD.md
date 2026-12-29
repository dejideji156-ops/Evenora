# EVENORA Android build

## Build the Uptodown APK

1. Open the repository's **Actions** tab.
2. Select **Build EVENORA Android APK**.
3. Run the workflow on `android/uptodown-release`, or wait for the branch push to start it.
4. When it succeeds, download the `EVENORA-Uptodown-APK-v2` artifact.

## Native Android capabilities included in this branch

- Android local notifications for new records with a due date (scheduled for 9:00 AM local time on the due date, subject to Android notification permission).
- Android system document picker for attachments, with the existing 10 MB upload limit and private Supabase Storage upload.
- Android Sharesheet for sharing a record.
- Android system Back-button handling.

## Important architecture note

EVENORA currently uses its hosted TanStack Start service for authentication, server functions, and payment processing. The Capacitor shell therefore keeps the hosted service origin. This is a hybrid Android app: the listed device capabilities are native Android plugins, while account data and server-side operations remain online. This branch does not claim full offline access to cloud records.

## Package identity and version

- Application ID: `app.evenora.lifeatlas` (kept consistent with the earlier Android workflow).
- Version code: `2`.
- Version name: `1.0.1`.

The workflow signs the release APK with the standard debug signing key so it can be built without repository secrets. For a long-term public release, use a private release keystore and keep its credentials in GitHub Actions secrets. Do not commit payment secrets, Supabase service-role keys, or signing credentials.
