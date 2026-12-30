# Answers to the Play Console forms — facts of the code only

For the three apps of `android/games.json`. Each answer below states the fact in the code that
supports it; the owner confirms the final answers in the console, which computes the ratings.
Markers `[TO CONFIRM]` are judgments only the owner can make.

## Data safety (all three apps)

**Does the app collect or share any user data? — No.**

Facts:

- The app is a Trusted Web Activity: it opens the site through the device's browser and collects
  nothing by itself. The advertising identifier permission (`com.google.android.gms.permission.AD_ID`)
  is removed in the manifest; Android backup is disabled (`allowBackup="false"`);
  `scripts/android-permissions.mjs` refuses any other permission at build time.
- All game data — scores, rounds in progress, progress, ratings and their comments, sound, voice,
  language and view settings, parental settings and the parent code — stays in the browser's local
  storage, session storage and offline cache on the device (`stp-games.*` keys, `src/core/storage.ts`).
  Nothing is transmitted: the content security policy allows connections to the site itself only
  (`connect-src 'self'`, `src/pwa/headers.ts`).
- The only network requests fetch the site's own files and check for a newer version. When a
  rating panel opens, one same-site GET to `/api/games/v1/me` checks whether an account service is
  available; it has no body and can carry cookies already present for that address. The site sets
  no account cookies and keeps the sign-in screens hidden while the service is unavailable
  (`src/shell/account/client.ts`).
- No analytics, no advertising SDK, no third-party scripts. Spoken instructions use only voices
  that run on the device (`localService === true`, `src/voice/voice.ts`).

**Does the app contain ads? — No.** (no ad SDK; the ad identifier permission is removed)

**Summary to paste:** « No user data is collected or shared. All game data stays in the browser
storage of the device and is never transmitted. No ads, no analytics, no account. »

`[TO CONFIRM]` the console's exact wording and any declaration about data stored on the device.

## Content rating (questionnaire answers, per app)

Common to the three apps:

- **Ads:** No. **In-app purchases:** No. **Price:** free.
- **Users interact with each other / user-generated content shared with others:** No. Fact: the
  rating panel lets a player write a plain-text comment (500 characters at most) that is stored
  only in the device's local storage and never transmitted or shown to anyone else
  (`src/shell/ratings/`). There is no chat, no account, no leaderboard, no sharing.
- **Location, contacts, calendar, photos, microphone, camera:** not used. Fact: no such permission
  in the manifest; the permissions check refuses anything not chosen.
- **Declared target age:** 13+ (owner's decision, 26 Dec). The site's own age bands are wider and
  children keep the site; the declared age can be widened later.

**Flipper des histoires / Storybook Pinball** (`ca.senttech.games.flipper`):

- A pinball game with five tables whose stories come from classic books: Treasure Island, Twenty
  Thousand Leagues Under the Seas, Around the World in Eighty Days, the Odyssey, and the Nine
  Worlds (Norse myths after Snorri Sturluson, about 1220) — `src/games/flipper/texts.ts`,
  `src/games/flipper/tables/`.
- Cartoon graphics; no blood, no realistic injury, no weapons. `[TO CONFIRM]` how the questionnaire
  treats peril mentioned in classic tales.
- Reading: short texts in French or English.

**Gomme brûlée / Burnt Rubber** (`ca.senttech.games.degringolade`):

- A kart racing game. Cartoon slapstick only: karts bump, and the gadgets are cartoon objects —
  tyre, mattress, foam, umbrella, boxing glove, can, piano (`gadgets` in
  `src/games/degringolade/texts.ts`). Rivals' powers are cartoon tricks (a bison charges, a rival
  wants your gadget).
- No blood, no realistic injury, no weapons, no crude humour in the texts.
- `[TO CONFIRM]` the questionnaire's "violence" answers for cartoon slapstick racing; expected
  mild.

**La barque coincée / The Stuck Boat** (`ca.senttech.games.labarquecoincee`):

- A harbour puzzle: boats push and block each other so the sailboat can reach the sea. No violence,
  no weapons, no failure punishment; an educational game about planning
  (`educational: true`, `src/games/la-barque-coincee/index.ts`).
- Reading: short instructions in French or English.

`[TO CONFIRM]` the rating the console computes for each app, and that it matches the declared 13+
audience.
