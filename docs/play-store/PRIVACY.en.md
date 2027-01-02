# Privacy policy — the three apps (English)

Text for the Play Console privacy policy field of `ca.senttech.games.flipper`,
`ca.senttech.games.gommebrulee` and `ca.senttech.games.barque`. The same policy is
published on the site as `privacy.html` (French: `confidentialite.html`). Confirm the live copy
matches the release before giving the URL to Play Console. Publish the purchase paragraph
before enabling purchases. The owner confirms the person in charge.

---

# Privacy policy — Storybook Pinball, Burnt Rubber, The Stuck Boat

Published by 16987231 Canada Inc., Montréal, Québec, Canada.
Contact: contact@sent-tech.ca

This policy covers the site games.sent-tech.ca and its three Android apps, each a window on one
game: `ca.senttech.games.flipper` (Storybook Pinball), `ca.senttech.games.gommebrulee`
(Burnt Rubber) and `ca.senttech.games.barque` (The Stuck Boat). An app opens the site
through the browser of the device (a Trusted Web Activity, or a Custom Tab if no browser trusts
the origin). The app removes the advertising identifier permission and disables Android backup.

## What stays on this device

The site uses your browser's local storage for the following data:

- Language, the selected age band for finding games, catalogue sorting, pinned games and the last
  time each game was played. The age band is a catalogue preference; no birth date is asked.
- Saved rounds and moves, scores, results, progress, unlocked levels and game choices.
- Star ratings, any comments you enter with them and which games you have declined to rate. The
  editor asks players not to write personal information in a comment.
- Sound, voice and display preferences, counts of spoken game introductions, and local frame
  timings used to choose a 3D graphics quality.
- Parental controls and learning-mode settings, including schedules, time limits, the local parent
  access code, time earned or used, and failed unlock attempts.

Session storage can restore the catalogue search, filter and scroll position after an update
reload, and prevents repeated reloads for the same update. The mark of an app of one game
(`?app=<id>`) stays in the address: the page reads it at each load. The service worker uses the browser's cache to
store site files and downloaded games for offline play.

Anyone who uses the device can read, change or delete this data in the browser.

When purchases are enabled in Storybook Pinball on Google Play, Google Play processes the one-time purchase. The app uses Google Play to check whether the tables have been unlocked and keeps that answer on this device so you can play offline. The publisher’s site receives no purchase token or payment details. Clearing site data removes the device’s copy of the unlock. You can restore it online using the Google Play account that bought it.

## What goes over the network

Your browser makes HTTPS requests to games.sent-tech.ca for pages, scripts, styles, fonts, images,
game files and update checks. The host receives the requested URL and ordinary connection and
request information, such as your IP address and browser headers. File requests can indicate which
game or language files your browser loads.

When the page of a game opens, and so when each app starts, the site also makes a same-site GET
request to
`/api/games/v1/me` to check if an account service is available. It has no request body and can
carry cookies already present for that address. The current site sets no account cookies and keeps
sign-in and account screens hidden while the account service is unavailable.

The site does not upload saved games, scores, settings, ratings or comments. It uses no analytics,
advertising trackers or third-party scripts. Spoken instructions use the voices of your
device, or recorded synthetic voices downloaded from this site.

## Server logs

The site's server and the entry of the hosting do not record visits: not the address, nor the page
asked for, nor the browser (settings checked on 25 December 2026). Error messages of the entry are
kept for up to 366 days at the host (OVH, Quebec), with access limited to the administrators; one
of them may mention a request that failed. What the host OVH records for its own service is not
known.

## How to erase the data

- On each game's page, each rating and its comment can be deleted individually.
- In « Parent settings », « Erase everything » turns off the learning mode and time limits and
  removes the learning data (minutes, play times, settings and code).
- To erase everything (including scores, rounds in progress, ratings, sound, voice, language and
  view settings, and the offline cache): clear the site data for games.sent-tech.ca in the browser
  settings. The Android apps show the site through the browser: uninstalling an app alone does not
  erase this data.
