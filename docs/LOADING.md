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
| `src/pwa/library.ts` | What is stored, downloads, removal |
| `src/shell/rest.ts`, `src/shell/loadRest.ts` | The rest of the shell: what the first page does without |
| `src/shell/loading/` | Opens a game, says what happens, lists what is kept, asks early for the rest of the shell and the 3D part |
| `src/pwa/sw.js` | Stores the versions, answers from the caches, updates the kept games |

The build writes in `index.html` the list of the files of each game, with their SHA-256: a page always knows the files of its own
version. A file that several games share is described once, and comes in the list of a game before the files that need it. The code of a game runs
once all of them are there.

Each game has its own script. The bundler puts what the page and the games share in the main script, which the games import. That script also
leads to every game, so the list of a game stops at the files of the page. The build stops if a file holds the code of two games, if a game needs the
code of another one, or if the page loads the code of a game or the 3D renderer. `src/pwa/build.test.ts` checks it on a real build.

## The two languages

`src/start.ts` is the first script. It finds the language, then loads the texts of that one and the page together. The language is the choice kept on the device
(`stp-games.language`), or else the first language of the browser that is French or English, or else English. It never changes while the page lives: a choice in the
settings loads the page again.

- The texts of the shell and the cards of the catalogue are in one file for each language (`src/shell/build/languages.ts`), written by the build from the `texts.ts` files. The page loads one
  of the two; the worker keeps both, so the choice works without a connection. The build counts the page in each language and holds the heavier one to the limit.
- A game keeps both languages in its own script, within its own limit.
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
`src/games/<id>/parts/<value>.ts` ([GAME_CONTRACT.md](GAME_CONTRACT.md)). The pinball has two: its tables. Chess has one: `only: ['apprendre']` says that a single choice of the option needs a file, the school. The other
choices come with the game, and that part is asked for when the player chooses it: the first time, it needs a connection.
Écris, et hop ! has one, its stories: no option names it, so the page shows no choice, and it comes with the game.

| | First part, the default choice | The others |
| --- | --- | --- |
| Downloaded | With the game: a small game promises a round without a connection | When the player chooses it, before "Jouer" |
| Offline | As the game | Kept from then on, like a large game, and brought to each new version |
| In the list of the build | Among the files of the game | An entry of its own, `flipper/<value>` |
| Removed | With the game | With the app, or with its game when that one is removed. The page only offers to remove a large game |

The page before a round shows the parts over the levels (`src/shell/PartChoice.tsx`): for each one a picture, `part-<game>-<value>.webp`, its name, and what the player has done
there: stars for the hardest level won, and the best score at the level chosen now (`src/shell/results/store.ts`, entry `stp-games.results` of this device). A part that is not on the
device while there is no connection has its picture in grey and says "Connexion nécessaire"; it can still be chosen.

"Comment jouer" plays its steps on the part that is chosen, or on the first one while that part is not there.

The page asks for a part as soon as it is chosen. "Jouer" waits for it: a round never loads anything. If that takes more than 0.6 s, the page says
"Ce choix se charge…"; without a connection, that this choice is not on the device yet, with "Réessayer", and the other choices still play. A part comes by itself
when the connection is back. When its files are there but it does not start, the page offers "Réessayer", which tries again in place, and "Recharger la page".
When the device is full, or refuses a file for another reason, the round is played and the part is not kept: it has no mark, so the next version does not look for it.

What the parts and the game share stays in the script of the game. What several parts share, and the game does not, is in a file that is in the list of each of
them. The build stops if the game carries the code of a part, or if no option names it. `src/pwa/build.test.ts` checks both on real builds, one of
them with two made-up parts, and `versions.test.ts` follows a part from one version to the next.

## The rest of the shell

The first page holds the shelves, the search, and the place of a game while it loads. The page of a game, with its round and its tutorial, the pages of the parents and the 2D renderer are
one more script, `src/shell/rest.ts`. It follows the rules of the files of a game, because every game has it in its list, first: checked, kept offline with the app, whole in memory before "Jouer",
with the same message and the same "Réessayer" when it does not come. So a round and a tutorial still need no file.

The page asks for it early, with the 3D part. The pages of the parents need no game: opened before that script is there, they say "La page se charge…" after 0.6 s, and offer "Réessayer" when it
does not come (`src/shell/loading/Awaited.tsx`).

It has a limit of its own and counts in no game, even for what a game shares with it. The build stops if it holds the code of a game, the 3D renderer or the audio engine.
What is added to the first page has to be needed by the first page: an import that brings the round or the pages of the parents back into it stops `src/pwa/build.test.ts`.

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

## Painted pictures

The pictures of [the design](design/PICTURES.md) are in `src/shell/theme/pictures/`. None is in the first load: `catalogue/pictures.ts` asks for the
list of their addresses (`theme/pictures.ts`, a script apart), then each `<img>` or background asks for its own file.

| When | What |
| --- | --- |
| After the first display | the picture of the week, the shelf, the boxes near the screen (`loading="lazy"`), in the light of the moment |
| At the start of a game | its place, the shadows and the three characters: 28 to 42 kB |
| At the install of the worker | all of them, for both lights, with the rest of the version: 387 kB. The device can change its light without a connection |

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

## Without a worker

A browser can have no service worker, refuse it, block it (`register` then gives no registration), or never finish its install. The games then load
from the network, and nothing is kept for offline play. None of these cases writes an error in the console (`src/pwa/client.test.ts`).

## Limits, checked by the build

Transfer sizes: compressed for text, real size for the rest. The build prints the table and stops above a limit.
What a game shares with others counts in the limit of each of them, except the rest of the shell, the 3D part and the builder of the cities, which have their own. Every game shares the colours (0.1 kB): a request for that file does not tell
which game was opened, so `e2e/asked.ts` looks at the files that only one game has.

| | Limit |
| --- | --- |
| Page (`index.html` with the list of the files), its scripts and styles, without icons and pictures | 130 kB |
| The rest of the shell, which every game has in its list, counted once | 30 kB |
| The 3D part, which the games in 3D share | 20 kB |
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
featured on the home page and must stay playable offline. With the four worlds and two powers still to come, it weighs 69.2 kB.

A game that becomes large leaves the app: players have to download it again.

## Measured sizes

In kB, as transferred, on 23 December 2026. The version of Node changes them by less than 1%: these are
from an official Node 24.18.0; GitHub has an official 22.24.0. The Node of a Linux distribution can show 0.6% less: near a limit, only the first one tells whether the build passes.

| | Size |
| --- | --- |
| Page in French, the heavier one, with its scripts, styles and two fonts | 105.1 |
| The rest of the shell | 27.9 |
| The 3D part | 20.0 |
| The sound, engine and music | 10.6 |
| Painted pictures by day, with the 27 boxes, two of them again in English, and the two parts | 241.7 |
| Painted pictures in the evening, with the same boxes and parts | 249.8 |
| All of them once, with their addresses | 391.3 |
| Scripts shared by several games: camera, picking, colours, the steps of a slow device, the table and its pieces, the voice | 32.2 |
| All the games, with these scripts and the 3D part once | 652.0 |

The build leaves out of the page the thousand variables of the design system that nothing reads (`src/shell/build/variables.ts`), the comments and the
indentation of the sheets (`src/shell/build/sheets.ts`), and the texts of the language that is not shown.

The games below are without the 3D part.

| Game | With what it shares | Its own script |
| --- | --- | --- |
| a-sa-place | 29.8 | 18.5 |
| aligne-4 | 20.2 | 7.4 |
| asteroides | 28.4 | 25.6 |
| bac-endormi | 40.0; loaded later: 3.7 | 39.4 |
| bond-par-bond | 24.4 | 12.8 |
| briques | 11.7 | 9.0 |
| bulles | 24.2 | 23.1 |
| cascade | 10.2 | 7.2 |
| course | 21.6 | 18.8 |
| cube | 30.1 | 24.3 |
| dames | 31.2 | 13.0 |
| degringolade | 39.8; its part: `paris` 8.5 | 31.8 |
| demineur | 11.0 | 8.0 |
| dix-par-boite | 25.1 | 13.5 |
| echecs | 38.8; its part: `apprendre` 10.0 | 20.6 |
| ecris-et-hop | 39.6; its part: `histoires` 14.8 | 26.7 |
| envahisseurs | 26.2 | 23.4 |
| flipper | 38.8; its parts: `ile-au-tresor` 13.5, `vingt-mille-lieues` 15.0 | 32.4 |
| jardin-des-nombres | 8.4 | 5.3 |
| labyrinthe | 18.8 | 14.7 |
| mahjong | 17.2 | 15.3 |
| mot-mystere | 33.3 | 29.6 |
| paires | 30.5 | 12.5 |
| petit-saut | 75.5, for a limit of 80 | 71.2 |
| poudre-d-escampette | 39.6; its parts: `descente` 4.2, `jour` 3.6, `libre` 4.5 | 32.1 |
| reversi | 23.3 | 8.8 |
| serpent | 9.0 | 5.9 |
| solitaire | 37.7 | 18.7 |
| sudoku | 16.0 | 13.0 |
| un-chat-par-jardin | 35.6 | 25.0 |
| verger | 19.8 | 17.2 |
