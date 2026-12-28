# EVENORA Android build

This repository builds an Android APK using Capacitor and GitHub Actions.

## Build
1. Open the **Actions** tab.
2. Select **Build EVENORA Android APK**.
3. Tap **Run workflow** on branch `android/uptodown-release`.
4. When the run finishes successfully, open its run page and download the `EVENORA-Android-APK` artifact.

## Important architecture note
The Android shell loads the existing hosted EVENORA application at
`https://evenora-life-atlas.lovable.app`. This keeps the hosted application origin
for its existing server-side routes, authentication and payment processing. The app
therefore requires an internet connection and is not a fully offline standalone build.

The generated APK is a debug-signed test build. Before commercial distribution,
create a protected release keystore and build a signed release APK. Never commit
payment secrets, Supabase service-role keys, or keystore passwords to this repository.
