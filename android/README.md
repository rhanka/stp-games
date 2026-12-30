# Three Android apps, one project

One Trusted Web Activity per game of `android/games.json`, each opening straight on its game of
`https://games.sent-tech.ca`, full screen (standalone display: no browser bar once the origin is
verified, system bars kept), with its own name in French and English, its own colours, its own icon
and its own splash.

## The one data file

`android/games.json` holds, for each game: its `id` on the site, its `package`
(`ca.senttech.games.<name>`, letters only), its French and English `titles`, its `start` address
(the site, the mark `?app=<id>` that keeps the visit on this game alone, and `#/jeu/<id>`), its
`colours` and its declared `age`.

**The package names are proposals. A package name is permanent once the app is at Google: the owner
confirms them before the first upload.**

| id | package | fr | en | age |
| --- | --- | --- | --- | --- |
| `flipper` | `ca.senttech.games.flipper` | Flipper des histoires | Storybook Pinball | 13+ |
| `degringolade` | `ca.senttech.games.degringolade` | Gomme brûlée | Burnt Rubber | 13+ |
| `la-barque-coincee` | `ca.senttech.games.labarquecoincee` | La barque coincée | The Stuck Boat | 13+ |

`scripts/android-games.mjs` is the only reader of the file:

- `node scripts/android-games.mjs check` validates it and checks that each id is a game of the site.
- `node scripts/android-games.mjs res` writes the resources of each game (names in both languages,
  colours, the web relation of the site) into `android/app/generated/<id>/res`, which
  `android/app/build.gradle` wires into one product flavor per game. The folder is not committed.

`scripts/android-store.mjs` makes the store pictures of each app from the game's own box and game
pictures (the painted `box-<id>.webp` and `part-<id>-*.webp` of `src/shell/theme/pictures`, or the
box the game draws itself): the store icon 512×512, the adaptive icon foreground at five densities,
the feature graphic 1024×500 and two phone pictures 1080×1920. It needs sharp and runs on the
runner (the Android workflow); its outputs go to `android/store/<id>/` and into the generated
resources, neither committed.

## `/.well-known/assetlinks.json`

`node scripts/android-games.mjs assetlinks` writes `public/.well-known/assetlinks.json` from the
packages of `games.json` and the SHA-256 certificate fingerprints that Google Play gives, which the
owner puts in `android/fingerprints.json` (`{ "<package>": ["AA:BB:…"] }`). As long as there is no
fingerprint, the file is absent — and the command removes a stale one.

**Our publisher does not serve a folder that starts with a dot.** The release archive checker
(`scripts/deploy/publisher/release-check/archive.mjs`, `validateEntryPath`) refuses any path segment
that starts with a dot (« tar: hidden file refused »), for the manifest and the archive alike, so
this file cannot go through the signed release pipeline as it is. The nginx of `deploy/site/nginx`
would serve it (its URI rule allows dots and `try_files` would find the file), but the file can
never arrive that way. Serving `/.well-known/assetlinks.json` needs an explicit exception in the
publisher, or another way to put the file on the host — an owner and platform decision. Without a
valid asset links file, Android opens the site with the browser address bar instead of full screen.

## Build

No Gradle wrapper and no binary in the repository: the build uses the Gradle of the runner (see the
Android workflow). Locally, with a JDK 21 and Gradle:

1. `node scripts/android-games.mjs check res`
2. `cd android && gradle :app:bundleRelease` — one unsigned bundle per game, in
   `app/build/outputs/bundle/<id>Release/`. `versionName` comes from the root `package.json` and
   `versionCode` is `major * 1_000_000 + minor * 10_000 + patch`, the same for the three apps (each
   has its own version space at Google).

Signing is not configured yet; see `docs/ANDROID.md` for the target Android level, the store
pictures, `/.well-known/assetlinks.json` and the list of what the owner does.
