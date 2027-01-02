# The three Android apps

One Android project (`android/`) builds one Trusted Web Activity per game of `android/games.json`:
**Flipper des histoires** (`ca.senttech.games.flipper`), **Gomme brûlée**
(`ca.senttech.games.gommebrulee`) and **La barque coincée**
(`ca.senttech.games.barque`). Each app opens straight on its game of
`https://games.sent-tech.ca`, full screen (standalone display: no browser bar once the origin is
verified, system bars kept), with its own name in French and English, its own colours, its own icon
and its own splash. The downloads are free, without ads or a game account. Flipper has an optional
Play purchase, off by default. See [the Flipper release checklist](play-store/RELEASE.md) and
[purchase design](play-store/PURCHASE.md). `android/README.md` describes the project,
the data file, the build, the signing and the target Android level (with its source and date).

## One game alone, in the app

The start address of each app carries a mark: `https://games.sent-tech.ca/?app=<id>#/jeu/<id>`.
`src/shell/solo.ts` reads the mark from the address at each load — the query is the only truth, and
hash navigation and reloads keep it — and accepts only the ids of `android/games.json`, read when
the site is built (`virtual:app-ids`, `src/shell/build/apps.ts`). With the
mark, the router (`src/shell/router.ts`) leads every road but the settings back to this game.
Opening parental settings from the game adds a history entry. System Back from settings returns
to the game, and Back from the game leaves the app. The game page keeps a link to parental settings.
The time-up page offers
no other game and no back link to the game itself; a new version is offered on the idle start
screen, with its button, since the catalogue that usually offers it never shows there. Without the
mark the site is unchanged. Sound and full screen come from the site itself (WebAudio, standalone
display). Offline, the store texts say what is true: the three games are light and come with the
first download of the visit — which can still be running when the first screen shows — and each
table, circuit or level opened once is downloaded then and kept on the device.

## Store pictures

The Android workflow renders the artwork in Chromium and publishes it in the
`android-store-pictures` artifact. The 512×512 icon and adaptive foreground use close-ups of the
3D flipper and ball, kart in profile, or red boat. The boat icon uses the model drawn in the game,
so changes to that model carry through on the next run. Each 1024×500 feature uses a single
wide play scene and its title in the site's Caprasimo typeface, with one graphic per language.
The six 1080×1920 phone pictures in each language cover different tables, tracks or harbour
puzzles. The harbour set includes the same hard board in 3D and 2D and a solved board.
The store texts are in `docs/play-store/STORE.md`.

## `/.well-known/assetlinks.json`

The Release workflow runs `node scripts/android-games.mjs assetlinks` before building the site.
The script uses `games.json` and the fingerprints Google gives (`android/fingerprints.json`). The
file stays absent until there is a fingerprint, and the workflow checks the packaged copy against
the generated file. The release archive checker
refuses every segment starting with a dot except this exact regular file, and nginx serves it with
an exact location from the current release only — see `android/README.md` for the full answer.
Without a valid asset links file, Android opens the site with the browser address bar instead of
full screen.

## Privacy

The policy pages (`src/pwa/privacy/`, published as `privacy.html` and `confidentialite.html`) name
the three apps and state the facts of the code. The parental settings of an app of one game link
them once `CONTACT_EMAIL` is set in `src/pwa/privacy.ts`; the ordinary site links them nowhere,
with or without a contact, and the pages carry no contact until the address is set. The store
texts are in `docs/play-store/PRIVACY.en.md` and
`PRIVACY.fr.md`; the answers to the data safety and content rating forms, facts of the code only,
are in `docs/play-store/FORMS.md`.

## Known limits

- The Android workflow runs the Chromium captures, artwork rendering and Gradle builds.
- The rest of the shell is at 29869 of its 30000 byte budget and `quatre-cases-libres` at 39990 of
  40000 after the single-game mode: the next change to shared shell code must watch the budgets
  (`src/pwa/packs.ts`).
- The adaptive icon foreground overrides the house pawn once the picture script has run; the
  monochrome layer reuses the same picture.

## What the owner does, in order

1. **Confirm the package names and the titles** in `android/games.json`. A package name is
   permanent once the app is at Google. Note: the brief calls the kart game « Dégringolade », but
   its title in the code is **Gomme brûlée / Burnt Rubber** — confirm which name the store shows.
2. **Publish the web version first, at least two weeks before any app goes public.** Set
   `CONTACT_EMAIL` in `src/pwa/privacy.ts`, review both policy pages, deploy the solo-capable web build,
   and check that `/privacy.html` and `/confidentialite.html` answer public HTTPS 200. The signing
   workflow refuses while the address is empty (`node scripts/android-contact.mjs`), and the
   ordinary site does not change, with or without the address: only the parental settings of an
   app of one game link the pages.
3. **Create or open the Google Play Console developer account** and register the three packages;
   create the three app listings.
4. **Enable Play App Signing** for each app and create the upload keystore. Put the keystore
   (base64) and its passwords in the secrets of the protected GitHub environment `games-android`
   (`ANDROID_KEYSTORE`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) and
   set `ANDROID_SIGNING` to `enabled` under the repository's Actions variables. Protect the environment with required
   reviewers and restrict it to the `main` branch: signing runs only from a manual dispatch on
   `main`, and only for a **signed** AAB does Play internal testing accept the upload.
5. **Copy the SHA-256 fingerprint of the Play app signing key** of each package from the Play
   Console into `android/fingerprints.json`, then release and deploy the web build so
   `/.well-known/assetlinks.json` is served (the release pipeline generates and carries
   this one hidden file; nginx serves it from the current release only) — **before** expecting the
   browser bar to disappear.
6. **Run the Android workflow** (Actions → Android → Run workflow, on `main`). Before each upload
   of an app, raise its `code` in `android/games.json` above the last code uploaded for that
   package — each package has its own code, and an update of one app alone needs no new site
   version. Download `android-store-pictures` and `android-signed` — the unsigned bundles are for
   inspection only: Play refuses an unsigned upload.
7. **Fill the three store listings**: the texts of `docs/play-store/STORE.md`, the pictures, the
   privacy policy URL, and the answers of `docs/play-store/FORMS.md` (data safety, content rating).
8. **Submit to internal testing**, install the Play-signed build, and verify: it opens full screen
   without the browser bar, straight on its game. Check that Back from parental settings returns to
   the game, Back from the game leaves the app, and the privacy policy stays reachable. For offline: once the first download has
   finished, close the app, switch to airplane mode, and open it cold — the game plays, and each
   table, circuit or level opened once before is there too. For the manual upgrade check, start with a device controlled by a web
   worker from before single-game mode. Leave an existing site tab open, deploy the current web
   release and cold-launch the Play-signed app. Check that it reaches the single-game start screen.
   If the old shell still opens, record that result and check that closing all site tabs and the
   app, then reopening online, activates the new worker. Once the solo shell is active, also check
   that a subsequent waiting update can be applied from its start screen. Promote only after
   reviewing the internal results and after the web version has been live for at least two weeks.
