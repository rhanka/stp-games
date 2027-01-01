# Answers to the Play Console forms — facts of the code only

For the three apps of `android/games.json`. Each answer below states the fact in the code that
supports it; the owner confirms the final answers in the console, which computes the ratings.
Markers `[TO CONFIRM]` are judgments only the owner can make.

## Data safety (all three apps)

The facts of the code today, with the accounts closed online. `[TO CONFIRM]` marks what only the
owner can confirm.

- The app is a Trusted Web Activity: it opens the site through the device's browser and collects
  nothing by itself. The advertising identifier permission (`com.google.android.gms.permission.AD_ID`)
  is removed in the manifest; Android backup is disabled (`allowBackup="false"`);
  `scripts/android-permissions.mjs` reads the manifest of each built bundle and refuses any
  permission not chosen.
- All game data — scores, rounds in progress, progress, ratings and their comments, sound, voice,
  language and view settings, parental settings and the parent code — stays in the browser's local
  storage, session storage and offline cache on the device (`stp-games.*` keys, `src/core/storage.ts`).
  With accounts closed online, the site uploads none of this game data. The content security policy
  permits connections only to the same origin (`connect-src 'self'`, `src/pwa/headers.ts`), where an
  account service could receive ratings and comments if enabled.
- Every request goes to the host, games.sent-tech.ca, which receives the usual connection data of
  any website: the requested address, the IP address, the browser headers. The files requested can
  show which games and languages the browser loads. `[TO CONFIRM]` what the host and the ingress in
  front of it log and keep, and for how long — a fact of the platform, not of the code.
- The requests fetch the site's own files and check for a newer version. When the page of a game
  opens (so at each start of an app), it also asks the host whether an account service exists: one same-site GET to
  `/api/games/v1/me`, with no body, which can carry cookies already present for that address. With
  the accounts closed online, no account answer comes back, the account panel stays hidden and
  nothing more is sent; the client would send ratings and comments only to such a service, if one
  existed (`src/shell/ratings/GameRating.tsx`, `src/shell/account/client.ts`).
  `[TO CONFIRM]` that no account service answers online today.
- No analytics, no advertising SDK, no third-party scripts. Spoken instructions use voices
  that run on the device (`localService === true`, `src/voice/voice.ts`) or recordings served by the site.

**Does the app collect or share any user data? — `[TO CONFIRM]` by the owner.** The app itself
collects nothing. With accounts closed online, game data stays on the device. The host receives
the usual connection data of every request. Whether that counts as collection for the console's form,
and the exact answer to paste, is the owner's call with the console's wording.

**Does the app contain ads? — No.** (no ad SDK; the ad identifier permission is removed)

**Summary to paste:** `[TO CONFIRM]` — written once the owner has confirmed the host's logging and
the absence of an account service online; the facts above are what it must say.

## Content rating (questionnaire answers, per app)

Common to the three apps:

- **Ads:** No. **In-app purchases:** No. **Price:** free.
- **Users interact with each other / user-generated content shared with others:** No. Fact: the
  rating panel lets a player write a plain-text comment (500 characters at most) that is stored
  only in the device's local storage; with the accounts closed online, it is never transmitted or
  shown to anyone else (`src/shell/ratings/`). When the panel opens, the page asks the host whether
  an account service exists (one same-site GET, no body); the client would share ratings and
  comments only with such a service. There is no chat, no leaderboard, no sharing.
  `[TO CONFIRM]` that no account service answers online today.
- **Location, contacts, calendar, photos, microphone, camera:** not used. Fact: no such permission
  in the manifest; the permissions check refuses anything not chosen.
- **Declared target age:** 13+ (owner's decision, 26 Dec). The site's own age bands are wider and
  children keep the site; the declared age can be widened later.

**Flipper des histoires / Storybook Pinball** (`ca.senttech.games.flipper`):

- A pinball game with seven tables whose stories come from classic books: Treasure Island, Twenty
  Thousand Leagues Under the Seas, Around the World in Eighty Days, the Odyssey, the Nine Worlds
  (Norse myths after Snorri Sturluson, about 1220), The Thousand and One Nights (after Antoine
  Galland, 1704), and The Jungle Book (after Rudyard Kipling, 1894) — `src/games/flipper/texts.ts`,
  `src/games/flipper/tables/`.
- Cartoon graphics; no blood, no realistic injury, no weapons. `[TO CONFIRM]` how the questionnaire
  treats peril mentioned in classic tales.
- Reading: short texts in French or English.

**Gomme brûlée / Burnt Rubber** (`ca.senttech.games.gommebrulee`):

- A kart racing game. Cartoon slapstick only: karts bump, and the gadgets are cartoon objects —
  tyre, mattress, foam, umbrella, boxing glove, can, piano (`gadgets` in
  `src/games/degringolade/texts.ts`). Rivals' powers are cartoon tricks (a bison charges, a rival
  wants your gadget).
- No blood, no realistic injury, no weapons, no crude humour in the texts.
- `[TO CONFIRM]` the questionnaire's "violence" answers for cartoon slapstick racing; expected
  mild.

**La barque coincée / The Stuck Boat** (`ca.senttech.games.barque`):

- A harbour puzzle: boats push and block each other so the sailboat can reach the sea. No violence,
  no weapons, no failure punishment; an educational game about planning
  (`educational: true`, `src/games/la-barque-coincee/index.ts`).
- Reading: short instructions in French or English.

`[TO CONFIRM]` the rating the console computes for each app, and that it matches the declared 13+
audience.
