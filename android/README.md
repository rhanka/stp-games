# Android package (`ca.senttech.games`)

Minimal Trusted Web Activity wrapper for **Jeux en famille / Family games** at `https://games.sent-tech.ca`.
It opens the site full screen via the user's browser (falling back to a Custom Tab when no browser trusts the origin), with standalone display mode, free screen rotation, `allowBackup="false"`, and `com.google.android.gms.permission.AD_ID` removed.

## Build on GitHub

This project uses the Gradle installation on GitHub's `ubuntu-24.04` runner (no wrapper, no binary in the repository).
Signing is not configured in this first version; no secret is read.

1. Open the repository's **Actions** tab.
2. Select the **Android** workflow and click **Run workflow**.
3. When it finishes, download the `android-unsigned` artifact (kept for 7 days). It contains:
   - `app-release.aab` (unsigned release bundle)
   - `app-debug.apk` (debug package)

`versionName` is read from the root `package.json`, and `versionCode` is computed as `major * 1_000_000 + minor * 10_000 + patch`.

## What the owner does

1. Create or open a Google Play Console developer account and register `ca.senttech.games`.
2. Create an upload keystore and enable Play App Signing in the Play Console (or configure signing in a later version of the workflow).
3. Copy the SHA-256 certificate fingerprint of the **Google Play app signing key** from the Play Console.
4. Publish `/.well-known/assetlinks.json` on `https://games.sent-tech.ca` with that fingerprint **before** expecting the browser bar to disappear. Without a valid Digital Asset Links file, Android opens the site with the browser address bar.
5. Upload the signed release bundle, store texts (`docs/play-store/STORE.md`), store images, and privacy policy (`docs/play-store/PRIVACY.fr.md` / `PRIVACY.en.md`).

## Sample `/.well-known/assetlinks.json`

Serve this file over HTTPS with `Content-Type: application/json` and replace the placeholder fingerprint with the SHA-256 fingerprint of your Google Play app signing key:

```json
[
  {
    "relation": [
      "delegate_permission/common.handle_all_urls"
    ],
    "target": {
      "namespace": "android_app",
      "package_name": "ca.senttech.games",
      "sha256_cert_fingerprints": [
        "REPLACE_WITH_SHA256_FINGERPRINT_FROM_GOOGLE_PLAY"
      ]
    }
  }
]
