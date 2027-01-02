# Three Android apps, one project

One Trusted Web Activity per game of `android/games.json`, each opening straight on its game of
`https://games.sent-tech.ca`, full screen (standalone display: no browser bar once the origin is
verified, system bars kept), with its own name in French and English, its own colours, its own icon
and its own splash.

## The one data file

`android/games.json` holds, for each game: its `id` on the site, its `package`
(`ca.senttech.games.<name>`, letters only), its `code` (the version code of its package at Google),
its French and English `titles`, its `start` address (the site, the mark `?app=<id>` that keeps the
visit on this game alone, and `#/jeu/<id>`), its `colours` and its declared `age`.

**The owner confirmed the three package names on 30 December 2026. A name is permanent once the app is at
Google.**

| id | package | code | fr | en | age |
| --- | --- | --- | --- | --- | --- |
| `flipper` | `ca.senttech.games.flipper` | 20189 | Flipper des histoires | Storybook Pinball | 13+ |
| `degringolade` | `ca.senttech.games.gommebrulee` | 20189 | Gomme brûlée | Burnt Rubber | 13+ |
| `la-barque-coincee` | `ca.senttech.games.barque` | 20189 | La barque coincée | The Stuck Boat | 13+ |

`scripts/android-games.mjs` is the only reader of the file:

- `node scripts/android-games.mjs check` validates it and checks that each id is a game of the site.
- `node scripts/android-games.mjs res` writes the resources of each game (names in both languages,
  colours, the web relation of the site) into `android/app/generated/<id>/res`, which
  `android/app/build.gradle` wires into one product flavor per game. The folder is not committed.

The Android workflow runs `scripts/android-shots.mjs` after the site build and Chromium
installation. It captures six portrait 1080×1920 pictures of each game in play, in each
language. With `scripts/android-store.mjs` it also renders the 512×512 icon and five adaptive
foreground densities from the actual 3D models, and one 1024×500 game scene with the localized
title for each language. Outputs go to `android/store/<id>/` and the generated resources.

## Flipper purchase switch

Set `VITE_PLAY_BILLING=1` for **both** Vite and Gradle to build the internal billing
variant. In Actions, select `play_billing` on both the manual Android and Release
dispatches for an approved billing trial or release. The hosted web app must carry the
billing code for the enabled TWA. Regular releases and tag builds compile it out. Only the enabled Flipper
wrapper loads Android Browser Helper Billing and adds `&billing=play` to its launcher query.
The site checks for the wrapper’s app referrer and standalone display before applying locks.
The permission audit requires `com.android.vending.BILLING` only for the enabled Flipper bundle.
Follow the approval and device checks in [the release checklist](../docs/play-store/RELEASE.md).

For local phone captures and the browser regression check, build the enabled web variant
and run `node scripts/android-play-billing.mjs browser on` under the local test wrapper. The script
simulates the launcher and Play, and saves the French and English screenshots in `tmp/android`.
The Play billing proof workflow runs both modes and publishes the enabled phone captures.
It discovers each app's proof scripts by its ID in `android/games.json`.
Pass `off` when verifying the default build.

## `/.well-known/assetlinks.json`

`node scripts/android-games.mjs assetlinks` writes `public/.well-known/assetlinks.json` from the
packages of `games.json` and the SHA-256 certificate fingerprints that Google Play gives, which the
owner puts in `android/fingerprints.json` (`{ "<package>": ["AA:BB:…"] }`). As long as there is no
fingerprint, the file is absent — and the command removes a stale one.

The release archive checker (`scripts/deploy/publisher/release-check/archive.mjs`,
`validateEntryPath`) refuses every path segment that starts with a dot — except this exact regular
file, `.well-known/assetlinks.json`, which it lets through for the manifest and the archive alike;
its folder, its neighbours and the same name elsewhere or in another case stay refused. The nginx
of `deploy/site/nginx` serves it with an exact `location = /.well-known/assetlinks.json`, from the
current release only, so a removed fingerprint is not served out of the former release. The file
therefore goes through the signed release pipeline like any other file of `public/`: run the
command, then build and deploy the web site. Without a valid asset links file, Android opens the
site with the browser address bar instead of full screen.

## Build

No Gradle wrapper and no binary in the repository: the workflow downloads the pinned **Gradle
9.6.0** — the minimum and default version AGP 9.5 asks for, per its release notes — and verifies
its SHA-256 before use (`scripts/deploy/install-tools.sh`, tool `gradle`). The picture script uses
the **sharp** of `android/tools/`, pinned to an exact version with its committed lock and installed
with `npm ci --ignore-scripts`: sharp's prebuilt binaries come with its optional dependencies, so
no install script runs. The Android workflow (`.github/workflows/android.yml`, manual dispatch or
a `try/android*` branch)
checks the data file, makes the resources and the store pictures, builds the three release bundles
and checks their permissions (`scripts/android-permissions.mjs` reads the manifest of each built
bundle — a zip whose manifests are protocol buffers — identifies each bundle by the package of its
manifest, requires exactly one bundle per package of `games.json`, and refuses any permission we
did not choose: only the `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` that androidx.core declares for
each package). It uploads two artifacts, kept 7 days:

- `android-unsigned` — the three bundles, one per game, in `app/build/outputs/bundle/<id>Release/`.
  `versionName` comes from the root `package.json`; `versionCode` is the `code` of the package in
  `games.json`. Each package has its own version space at Google, and its code alone grows: before
  each upload of an app, raise its `code` in `games.json` above the last code uploaded for that
  package — Google refuses a code that is not higher, and none above 2100000000. An update of one
  app alone (an Android-only fix, for instance) needs no new version of the site.
- `android-store-pictures` — the store pictures of `android/store/<id>/`.

**Signing.** Today the bundles are unsigned. When the owner has created the protected GitHub
environment `games-android` with the upload keystore secrets (`ANDROID_KEYSTORE`, base64;
`ANDROID_STORE_PASSWORD`; `ANDROID_KEY_ALIAS`; `ANDROID_KEY_PASSWORD`) and set the variable
`ANDROID_SIGNING` to `enabled`, the workflow's `sign` job signs the three bundles with the upload
key (jarsigner) and uploads `android-signed`. Until then that job is skipped and nothing is signed.
Signing runs only from a **manual dispatch on `main`**, through the environment — which the owner
protects with required reviewers and restricts to `main` — so trial pushes and dispatches from
other branches never sign; the job passes the passwords to jarsigner through the environment
(`:env`, not on the command line) and removes the decoded keystore on exit. The job also refuses
while `CONTACT_EMAIL` is empty in `src/pwa/privacy.ts`
(`node scripts/android-contact.mjs`): the store listings need the privacy policy URL, and the
pages and their links stay hidden without a contact. Play App Signing then re-signs each app with
Google's key at upload.

Locally, with a JDK 21 and Gradle: `node scripts/android-games.mjs check res`, then
`cd android && gradle :app:bundleRelease`.

## The Android level Google asks for

Read at the source on **2026-12-30**:
- <https://support.google.com/googleplay/android-developer/answer/11926878> (Play Console Help,
  « Target API level requirements for Google Play apps »);
- <https://developer.android.com/google/play/requirements/target-sdk>.

Since **31 August 2026**, new apps and app updates on Google Play must target **Android 16 (API
level 36) or higher**. The three apps target API 36 (`targetSdk = 36`, `compileSdk = 36`,
`minSdk = 26`), which satisfies the requirement today; the source and the date are also written at
`targetSdk` in `app/build.gradle`. Check the source again before each release.
