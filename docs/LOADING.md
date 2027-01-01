# Loading the games

The catalogue appears without the code of any game, and without its pictures. A game is loaded when the player chooses it, whole, before its page offers "Jouer".

| | Small (`light`, the default) | Large (`weight: 'large'`) |
| --- | --- | --- |
| Offline | Kept with the app, by the service worker, at the first visit | Once downloaded |
| On its page | Loaded at once, with a progress bar | "Télécharger (6 Mo)", then progress, "Arrêter", "Reprendre" |
| On its card | Nothing special | "À télécharger : 6 Mo", or "Sur cet appareil" |
| Removed | With the app | "Jeux sur cet appareil", at the end of the catalogue |

No game is large today. Sizes shown to the player are those of the files once decompressed, which is also the room they take.

## Where things are

| Code | Role |
| --- | --- |
| `src/shell/build/` | Runs with the build: cards and pictures of the games, from the games themselves ([CATALOGUE.md](CATALOGUE.md)) |
| `src/pwa/packs.ts` | Runs with the build: the files of each game, and the limits below |
| `src/core/parts.ts`, `src/shell/games.ts` | Give a round the part that its options name; load the code of a game and of its parts |
| `src/pwa/library.ts` | What is stored, downloads, removal; asks for the lists of files |
| `src/shell/build/code.ts` | Runs with the build: where the code of each game is, in the same shares |
| `src/shell/rest.ts`, `src/shell/loadRest.ts` | The rest of the shell: what the first page does without |
| `src/shell/loading/` | Opens a game, says what happens, lists what is kept, asks early for the rest of the shell and the 3D part |
| `src/pwa/sw.js` | Stores the versions, answers from the caches, updates the kept games |

The build writes the list of the files of each game, with their SHA-256, in shares of about 20 games (`src/core/shares.ts`), and `index.html` names the shares. The name of a share holds the
beginning of its own SHA-256, which the page checks: a page always knows the files of its own version. A file that several games share is described once in a share, and comes in the list of a game before the files that need it. The code of a game runs
once all of them are there.

Each game has its own script. All that `src/main.tsx` needs, with what the games share of it, is in one file, which the games import: `src/shell/build/pageCode.ts`. Left to itself, the bundler
cuts it by ways of sharing, in files that compress less well and that the first page has to load all the same. That file also
leads to every game, so the list of a game stops at the files of the page. The build stops if a file holds the code of two games, if a game needs the
code of another one, or if the page loads the code of a game or the 3D renderer. `src/pwa/build.test.ts` checks it on a real build.

## The two languages

`src/start.ts` is the first script. It finds the language, then loads the texts of that one and the page together, with all the cards when the first screen needs them. The language is the choice kept on the device
(`stp-games.language`), or else the first language of the browser that is French or English, or else English. It never changes while the page lives: a choice in the
settings loads the page again.

- The texts of the shell and the cards of the first screen are in one file for each language (`src/shell/build/languages.ts`), written by the build from the `texts.ts` files. The page loads one
  of the two; the worker keeps both, so the choice works without a connection. The build counts the page in each language and holds the heavier one to the limit.
- A game keeps both languages in its own script, within its own limit. One made of parts does not: its texts, and those of each part, are in a file for each language, loaded before its code
  (`src/shell/games.ts`). The device keeps both, and the heavier one counts in the limit. Write them in files that end with `export const X = spoken({ fr, en });`.
- `manifest.en.webmanifest` is the same app under its English name. `src/shell/language.ts` adds the link once the language is known: `index.html` has none, so the browser never reads
  the French name on an English page.
- **One app, whatever its language**: both manifests have the same `"id": "/"`. A browser recognises an installed app by this identity. Without an `id` it is `start_url`, and an `id` is resolved
  against the origin of `start_url` ([W3C, "process the id member"](https://www.w3.org/TR/appmanifest/), read on 23 December 2026). The manifest served that day at <https://games.sent-tech.ca>
  had no `id` and `"start_url": "./"`: its identity was `https://games.sent-tech.ca/`, which is what `/` gives there. So an app that is installed stays the same one.
  `src/pwa/manifest.test.ts` compares both, and `e2e/language.spec.ts` asks Chromium what it has read.
- A host that serves the site under a path, such as `/games/`, must write that path as the `id` of both files: `/` would be the identity of whatever is at the root.
- Not verified: an app installed on a real device, before or after this change, and when a browser gives an installed app its new name.

## The parts of a game

A game whose options offer several stories or worlds does not download them all: `meta.parts` names the option, and each choice has a file of its own,
`src/games/<id>/parts/<value>.ts` ([GAME_CONTRACT.md](GAME_CONTRACT.md)). The pinball has five: its tables. Chess has one: `only: ['apprendre']` says that a single choice of the option needs a file, the school. The other
choices come with the game, and that part is asked for when the player chooses it: the first time, it needs a connection.
`vite.config.ts` keeps the game itself in one file: cut in two by the bundler, because the parts use its kit, it weighed 0.6 kB more.
Petit Saut has six, its worlds beside the garden, which is in the game. Its `later.ts` holds the first four: they all come by themselves just after
the game and are kept offline from the start, and a round never waits for more than its own. That file is nearly full, so `midi` and `toits` are parts alone, and so will
be each world after them: asked for when the player chooses it, the first time with a connection, and kept from then on.
Écris, et hop ! has one, its stories: no option names it, so the page shows no choice, and it comes with the game.

| | First part, the default choice | The others |
| --- | --- | --- |
| Downloaded | With the game: a small game promises a round without a connection | When the player chooses it, before "Jouer" |
| Offline | As the game | Kept from then on, like a large game, and brought to each new version |
| In the list of the build | Among the files of the game | An entry of its own, `flipper/<value>` |
| Removed | With the game | With the app, or with its game when that one is removed. The page only offers to remove a large game |

The page before a round shows the parts over the levels (`src/shell/PartChoice.tsx`), in a row that slides under the finger, ready for ten: the edge of the next one is always seen, and the
one that is chosen, by touch or with the arrow keys, comes to the middle. For each one a picture, `part-<game>-<value>.webp`, its name, and what the player has done
there: stars for the hardest level won, and the best score at the level chosen now (`src/shell/results/store.ts`, entry `stp-games.results` of this device). A part that is not on the
device while there is no connection has its picture in grey and says "Connexion nécessaire"; it can still be chosen.

"Comment jouer" plays its steps on the part that is chosen, or on the first one while that part is not there.

The page asks for a part as soon as it is chosen. "Jouer" waits for it: a round never loads anything. If that takes more than 0.6 s, the page says
"Ce choix se charge…"; without a connection, that this choice is not on the device yet, with "Réessayer", and the other choices still play. A part comes by itself
when the connection is back, like a game, a page and the other cards: 0.3 to 1.5 s after its return, at random, so that all the players do not ask at the same second. A connection that comes
and goes brings one try, then another one 5 s later at the earliest; without another return, nothing asks again but "Réessayer" (`src/shell/loading/connection.ts`), and the worker when it takes the page at a first visit.
When a button goes away with the focus, the focus goes to the notice (`src/shell/loading/keepFocus.ts`), then to the round. Unverified: whether a screen reader then says the words of the notice twice, as a live region and as the box that has the focus.
A page without an answer for 20 s says that it takes long, and offers to load the page again; an answer that comes later is still taken.
The notice stays during a try that the page begins by itself, with "On réessaie à chaque retour de la connexion." under it from the first one on (`src/shell/loading/trying.ts`): one line, said once, whose points move during a try: on a network that blinks, the words and their buttons do not come and go. After 5 s without news, any wait says that it takes long and goes on, once, until it ends (`src/shell/loading/Waiting.tsx`): a request can stay 20 s without an answer, and a game asks twice, so its failure is told after 40 s.
When the device is full, or refuses a file for another reason, the round is played and the part is not kept: it has no mark, so the next version does not look for it.

What the parts and the game share stays in the script of the game. What several parts share, and the game does not, is in a file that is in the list of each of
them. The build stops if the game carries the code of a part, or if no option names it. `src/pwa/build.test.ts` checks both on real builds, one of
them with two made-up parts, and `versions.test.ts` follows a part from one version to the next.

## A page that does not grow with the games

The first page weighs about the same with 30 games and with 200. What says something of every game is beside it, in files that the worker keeps with the app:

| What | When the page asks for it |
| --- | --- |
| All the cards, one file for each language (`src/shell/catalogue/cards.ts`) | Right after the first display; with the page when the address is not the first page, or when the player has kept something on this device: pins, an order, a round |
| The lists of files, in shares (`src/pwa/library.ts`) | Once the first page is quiet; the share of a game at once when the player opens it |
| Where the code of the games is, in shares (`src/shell/build/code.ts`) | When a game of that share opens. It is in the list of files of each of its games |

The page itself has the outline of the shelves, and the cards of the first screen: the first 8 boxes of the first 3 shelves, and the games with a large picture (`src/shell/catalogue/firstPart.ts`).
The other boxes have their place at its size, so nothing moves when their cards come. The search, and a game whose card is not there yet, wait with "La page se charge…" and "Réessayer".
When those cards do not come, a notice above the shelves says so, with "Réessayer" and "Recharger la page"; when they do, a line for the screen readers says how many games there are.

A share that does not come is a file of the game that does not come: same message, same "Réessayer". `src/pwa/growth.test.ts` builds the site with 30 then 200 games that it makes up, and stops
if the page grows by 1.5 kB between the two. A table that names every game must not come back in the first page: `src/pwa/build.test.ts` looks for them.

## The rest of the shell

The first page holds the shelves, the search, and the place of a game while it loads. The page of a game, with its round and its tutorial, what guards the time of a child and the 2D renderer are
one more script, `src/shell/rest.ts`. It follows the rules of the files of a game, because every game has it in its list, first: checked, kept offline with the app, whole in memory before "Jouer",
with the same message and the same "Réessayer" when it does not come. So a round and a tutorial still need no file.

The page asks for it early, with the 3D part.

The page of the settings for the parents (`src/shell/learning/ParentsPage.tsx`, with the time limits) is a script apart, asked for when it is opened: few need it, and no game does. The worker
keeps it with the app, so it opens without a connection. Opened before its script is there, it says "La page se charge…" after 0.6 s, and offers "Réessayer" when it
does not come, then "Recharger la page" first once that try is refused (`src/shell/loading/Awaited.tsx`).

When the site has another version than the page, a script that is gone will not come back: those pages then have no "Réessayer" (`src/pwa/outdated.ts` asks the site for its version). Their one
button is "Recharger la page", or "Mettre à jour maintenant" once the new version is ready on the device.

The rest of the shell has a limit of its own and counts in no game, even for what a game shares with it. The build stops if it holds the code of a game, the 3D renderer or the audio engine.
What is added to the first page has to be needed by the first page: an import that brings the round or the page of the settings back into it stops `src/pwa/build.test.ts`.

## When the first page does not come

At a first visit nothing is on the device yet, and a network that changes cuts several files at once. Three things then stand between the player and an empty screen:

- `src/shell/firstLoad.ts`, a script that needs no other file. Once the browser has an answer for each file of `index.html`, it looks for a style sheet or a script that has not come. It then asks for all these files
  after 0.5 s, 2 s and 5 s, and loads the page again once they all answer: a script that failed stays failed in its page. The tries are counted in `history.state`, which
  a reload keeps: three reloads is the most. The browser keeps that number with the history of the tab, on the device too when it restores its tabs; the site writes nothing else. A browser that refuses to count gets no reload, only the notice. A page that is drawn is never loaded again, a round can be under way: its style sheet alone is asked for anew.
- The notice in `index.html`, "La page a du mal à s'ouvrir." with "Réessayer", in the language of the browser. That script shows it after the last try, or after 20 s when nothing was refused and the page is still awaited.
- Without that script either, the notice comes by itself after 10 s: it is an SVG, hidden by its attribute `visibility`, that the element `<set>` shows (SMIL, the animation of SVG); `<switch>` with
  `systemLanguage` picks the language, and its empty link loads the page again. The security policy refuses a script or a style inline, and none of these.

A fault of the page itself has limits. In `src/main.tsx`, up to and with its first drawing, it gives the notice at once, and no reload: the same page would have it again (`src/main.tsx` puts the notice back). In a module that `src/main.tsx` imports, it cannot be
told from a file that has not come: the page is loaded again, three times at the most, then the notice comes. In `src/start.ts` itself, before it asks for the rest, nothing is asked again and the notice comes after 20 s. After the first drawing, nothing is said: the page is drawn, and stays.

Not covered, without that script:

- A style sheet or the first script that never answers: the browser paints nothing while it waits, so the notice cannot be seen, and the screen stays empty until the browser gives up on the file. A file that is refused does not do this.
- The game in the address: the link opens the first page. With the script, the button keeps the game.
- A slow load that ends well after 10 s can show the notice for a moment.
- A screen reader may not announce the notice by itself, and the focus does not go to its link.
- The French of a country that `systemLanguage` does not list gets English.

The page takes the place of the notice when it is drawn. Nothing helps when `index.html` itself does not come at a first visit: the browser shows its own page. Neither do the tries begin again by themselves when the
connection comes back after the notice: the button does it. The choice of language kept on the device is not read: the browser gives its own.
`systemLanguage` lists "fr-FR" and the others beside "fr": SVG matches the beginning of what the page writes with what the browser says, not the other way.

## The 3D part

The shared 3D renderer, with its shaders, shadows and moods, is not in the page: the first page shows no 3D. It is one script, that the games in 3D
import (`scene: SceneRenderer` in their `index.ts`). So it is in the list of each of them, and follows the rules of their own files: checked, kept
offline with the app, whole in memory before "Jouer", with the same message and the same "Réessayer" when it does not come. A 2D game does not
have it in its list, and never waits for it.

The page asks for it early, after the rest of the shell, once its first load is over and the browser is idle (`src/shell/loading/early.ts`): it downloads the part unless the
device has it, then has its code read without running it. The code is read only once a worker answers the page: before that, at a first visit, it would
be downloaded a second time. A failure is silent there; the game that needs the part asks again. This download never delays a new version.

The library asks for a file once, whoever needs it at the same time: two games, or a game and the early download, follow the same request.
The request ends when the last one stops waiting. The worker takes from the caches what the page has already stored.

The ergonomics debugger ([ERGONOMICS.md](ERGONOMICS.md)) is a file apart: it is loaded only when the address asks for it, is never stored, and
counts in no limit.

The library downloads four files at a time at most, checks each one, and stores it at once: after a cut, only the rest is downloaded.

A page that gives a reload up, because the player went on, stops all its own downloads with it (`window.stop`). What was cut is then asked again: files of games, the 3D part and its early download (still one request for all who wait), scripts, covers and grounds. Fonts are not: a page can do without them.

## The sound

The audio engine, with all its music, is one script that no game has in its list. The page asks for it when a round starts with some sound on, never before,
and a round does not wait for it: the music comes in once it is there, and a round without it is only silent. The worker keeps it with the app from the first
visit, so it is there without a connection ([MUSIC.md](MUSIC.md)).

The [voice](VOICE.md) is a file of the games that speak, as the 3D renderer is of those in 3D: the page has only its button and its paper.
Likewise, the opt-in four-controller adapter (`src/core/gamepads.ts`) is imported only by a game that declares `GameModule.gamepads`, so it loads with that game or its chooser and adds nothing to the first page or the rest of the shell.

## Painted pictures

The pictures of [the design](design/PICTURES.md) are in `src/shell/theme/pictures/`. None is in the first load: `catalogue/pictures.ts` asks for the
list of their addresses (`theme/pictures.ts`, a script apart), then each `<img>` or background asks for its own file.

| When | What |
| --- | --- |
| After the first display | the picture of the week, the shelf, the boxes near the screen (`loading="lazy"`), in the light of the moment |
| At the start of a game | its place, the shadows and the three characters: 24 to 35 kB |
| At the install of the worker | all of them, for both lights, with the rest of the version: 338 kB. The device can change its light without a connection |

They are decoration: `alt=""`, the words are in the page, and a quiet ground stays when a file is missing. They come from the site itself, as files and
never as `data:` addresses, so the security policy needs no exception (`img-src 'self'`). Their names are given by CSS variables that the script
sets, which `style-src 'self'` allows too.

## Boxes drawn by the games

A new game draws its box itself ([CATALOGUE.md](CATALOGUE.md)). It is data, by shelf, and a script of 5 kB that draws it: neither is a painted picture.

| When | What |
| --- | --- |
| After the first display | the list that says in which file each box is, less than 1 kB |
| A box comes near the screen | the file of its shelf, 15 kB at most, and the painter with the first one. The worker keeps the file; at a first visit, the page names it to the worker once that one is there (`keepSeenBoxes`) |
| The player has opened a game | the files of all the other shelves, by the worker (`keepBoxes` in `src/pwa/update.ts`) |
| At the install of the worker | the painter alone, with every file that it imports, even one that games share. A new version copies the files that have not changed |

**With 200 games**, 27 of them painted, 173 boxes would weigh 105 to 175 kB, at 0.6 to 1 kB each, in 12 to 15 files. The top of the catalogue shows two or three shelves: 30 to 45 kB, after
the first display. This is an estimate from the first boxes, not a measure.

## Several tabs, several versions

A new version can be applied in one tab while another one plays, shows a tutorial or loads a game. That tab loses nothing:

1. **A round and a tutorial need no file.** All the code of a game is in memory before its page is complete, and neither the games nor the
   renderers can load anything (`src/pwa/lazy.test.ts`). The sound may still be on its way: nothing in a round depends on it.
2. **A game being loaded, or chosen later in an old tab, finds the files of its version.** Applying a version deletes nothing. The new worker
   answers the old tab from the caches of the old version. Older files go only when a page asks for it 10 seconds after its start,
   is the only window of the site, shows the version of the worker, and no other version is on its way. A page that was refused asks again
   when it is visible again or back on the catalogue, at most once a minute.
3. **Versions never mix.** The files have a hash of their content in their name, and are requested by that name only. When a file cannot be found, the game
   does not start and the page offers the new version.

`src/shell/loading/versions.test.ts` applies a version at each moment of a loading, with the real worker and the real library.

What this does not cover: a server that has already deleted the files of the previous version, as a host may do. A large game that is not yet
on the device can then not be downloaded from an old page: it says so, and what is common to both versions is not downloaded again.
The same holds for a small game when the first visit is cut short by a deployment.

An update also downloads the changed files of the large games kept on the device. If one is missing, the previous version stays in use.

## A box without its picture, seen once

On 23 December 2026, one opening of version 0.2.13 on a slowed phone profile showed no drawn box after 60 seconds. The cause is unknown: 30 more openings, half of them of older versions, did not show it again, and that
first test had not noted the state of the page. If it comes back, these are what would tell the causes apart:

- the number of cards, and of the places of pictures that are empty: with none filled, the list of the painted pictures (`loadPictures`) has neither come nor failed;
- for the first boxes, whether each is an image or a canvas, whether the image is complete and its width, and whether the canvas was reported near the screen;
- the requests that are still open, those that failed, and the tries that `insist` began again after the page had cut its own downloads (`stops`);
- whether the 3D context of the boxes was made or lost, and the errors of the console;
- whether a scroll, which reports the places again, brings the pictures.

Nothing records this in the page today.

## Without a worker

A browser can have no service worker, refuse it, block it (`register` then gives no registration), or never finish its install. The games then load
from the network, and nothing is kept for offline play. None of these cases writes an error in the console (`src/pwa/client.test.ts`).

## Limits, checked by the build

Transfer sizes: compressed for text, real size for the rest. The build prints the table and stops above a limit.
The limits enforced are those of `src/pwa/packs.ts`; this table repeats them.
What a game shares with others counts in the limit of each of them, except the rest of the shell, the 3D part and the builder of the cities, which have their own. Every game shares the colours (0.1 kB): a request for that file does not tell
which game was opened, so `e2e/asked.ts` looks at the files that only one game has.

| | Limit |
| --- | --- |
| Page (`index.html`, with the cards of the first screen), its scripts and styles, without icons and pictures | 130 kB |
| All the cards, in one language | 30 kB |
| All the lists of files | 40 kB |
| One share of the addresses of the code | 5 kB |
| The rest of the shell, which every game has in its list, counted once | 30.2 kB |
| The page of the settings for the parents, with what it needs beside the rest of the shell | 5 kB |
| The 3D part, which the games in 3D share | 21 kB |
| The builder of the cities (`src/cities`, without its places and themes, which are parts of a game), counted once | 12 kB |
| The sound: engine and music | 14 kB |
| Painted pictures, for one light | 280 kB |
| Boxes drawn by the games: one box, one file of a shelf, their painter | 1, 15, 6 kB |
| One picture: featured game, place, character, box, shadows, part, shelf | 28, 18, 10, 8, 6.5, 5, 2.5 kB |
| Small game, a story counted in one language | 40 kB |
| Petit Saut, a small game with its own limit | 80 kB |
| One part of a game, or what it shows later (`later.ts`), not counted in the game | 15 kB |
| Large game | 8 MB, and 2 MB for one file |

A small game above 40 kB stops the build, unless `OWN_LIMITS` in `src/pwa/packs.ts` gives it a limit, with the reason. Only Petit Saut has one: it is
featured on the home page and must stay playable offline.

A game that becomes large leaves the app: players have to download it again.

## Measured sizes

No size of a game is written here: two branches that each change a game would then change the same lines, and the numbers would be old at the next merge. `npm run build` prints them all, in kB as
transferred, each beside its limit: the page in each language, the 3D part, the sound, the pictures, what several games share, then each game with what it shares and its own script, and its parts.
On GitHub, open the job `check` of a run: the table is at its end. To compare two versions, build both.

The version of Node changes the sizes by less than 1%. The Node of a Linux distribution can show 0.6% less than an official one, as on GitHub: near a limit, only the official one tells whether the build passes.

The build leaves out of the page the thousand variables of the design system that nothing reads (`src/shell/build/variables.ts`), the comments and the
indentation of the sheets (`src/shell/build/sheets.ts`), and the texts of the language that is not shown.

