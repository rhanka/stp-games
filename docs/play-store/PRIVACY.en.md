# Privacy policy — Family games (DRAFT)

This draft describes only today's site `https://games.sent-tech.ca` and its Android app `ca.senttech.games`.

## Person in charge

`[TO CONFIRM: name and address of the person in charge]`

## What the site does not do

- No account to create.
- No advertisement.
- No tracker.
- Nothing sent from play: the only network calls fetch the files of the site itself (CSP header `connect-src 'self'`).
- For games with a voice, only local voices of the device are used (`localService === true`).

## Android app

The Android app `ca.senttech.games` opens `https://games.sent-tech.ca` through the device's browser (Trusted Web Activity, or a Custom Tab if no browser trusts the origin).

- Android backup is disabled (`allowBackup="false"`).
- The advertising identifier permission (`com.google.android.gms.permission.AD_ID`) is removed.
- The app collects nothing itself.

## Data kept on the device only

All data below stays in the browser's local storage (`localStorage`) and offline cache on the device. Nothing is sent.

- **Catalogue choices** (`stp-games.catalogue`): pinned games, their order, chosen sort, and start date of the last round of each game (no score).
- **Chosen age band filter** (`stp-games.age`): the "Games for…" filter selected in the catalogue. No birth date or declared age is asked.
- **Scores and results** (`stp-games.results`): best score and win flag per game, part, and level.
- **Rounds in progress and progress** (`stp-games.saved`): position, options, timestamp of the saved round, and per-game progress.
- **Ratings and comments** (`stp-games.ratings`): 1 to 5 star rating, optional plain-text comment (up to 500 characters), and dismissed rating invitations. The editor asks players not to write personal information.
- **Learning minutes and time limits** (`stp-games.learning`): optional educational mode and time-limit settings, minute balance, minutes given by an adult, active play times, daily counts, recent wrong answers to the adult question, and an optional 4-digit adult code (stored as-is in the browser).
- **Sound settings** (`stp-games.sound`): muted, music, effects, and voice choices.
- **Voice** (`stp-games.voice`): count of rounds explained aloud per game (up to three).
- **Language** (`stp-games.language`): chosen language (`fr` or `en`).
- **2D / 3D view** (`stp-games.view`): chosen view per game.
- **Offline cache** (service worker): files of the site, small games, and any large games or game parts downloaded on request.
- **Tab history** (`history.state`): reload retry counter if the first page fails to load.

Anyone who uses the device can read, change, or delete this data in the browser.

## Server logs

`[TO CONFIRM: server logs]` (addresses recorded, content, and retention period).

## How to erase the data

- In the catalogue, **"Erase my choices"** removes the catalogue choices (`stp-games.catalogue`) and the chosen age band filter (`stp-games.age`). It does not remove ratings or parent settings.
- On each game's page, each rating and its comment can be deleted individually.
- In **"Parent settings"**, **"Erase everything"** turns off the educational mode and time limits and removes `stp-games.learning` (minutes, play times, settings, and code).
- To erase everything (including scores, rounds in progress, ratings, sound, voice, language, and view settings, and the offline cache): clear the data of the site `games.sent-tech.ca` in the browser settings. The Android app shows the site through the browser: uninstalling it alone does not erase this data.
