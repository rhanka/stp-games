# Loading the games

The catalogue appears without the code of any game. A game is loaded when the player chooses it, whole, before its page offers "Jouer".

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
| `src/pwa/library.ts` | What is stored, downloads, removal |
| `src/shell/loading/` | Opens a game, says what happens, lists what is kept |
| `src/pwa/sw.js` | Stores the versions, answers from the caches, updates the kept games |

The build writes in `index.html` the list of the files of each game, with their SHA-256: a page always knows the files of its own
version. A file that several games share is described once, and comes in the list of a game before the files that need it. The code of a game runs
once all of them are there.

Each game has its own script. The bundler puts what the page and the games share in the main script, which the games import. That script also
leads to every game, so the list of a game stops at the files of the page. The build stops if a file holds the code of two games, if a game needs the
code of another one, or if the page loads the code of a game. `src/pwa/build.test.ts` checks it on a real build.

The ergonomics debugger ([ERGONOMICS.md](ERGONOMICS.md)) is a file apart: it is loaded only when the address asks for it, is never stored, and
counts in no limit.

The library downloads four files at a time at most, checks each one, and stores it at once: after a cut, only the rest is downloaded.

## Several tabs, several versions

A new version can be applied in one tab while another one plays, shows a tutorial or loads a game. That tab loses nothing:

1. **A round and a tutorial need no file.** All the code of a game is in memory before its page is complete, and neither the games nor the
   renderers can load anything (`src/pwa/lazy.test.ts`).
2. **A game being loaded, or chosen later in an old tab, finds the files of its version.** Applying a version deletes nothing. The new worker
   answers the old tab from the caches of the old version. Older files go only when a page asks for it 10 seconds after its start,
   is the only window of the site, shows the version of the worker, and no other version is on its way. A page that was refused asks again
   when it is visible again or back on the catalogue, at most once a minute.
3. **Versions never mix.** The files have a hash of their content in their name, and are requested by that name only. When a file cannot be found, the game
   does not start and the page offers the new version.

`src/shell/loading/versions.test.ts` applies a version at each moment of a loading, with the real worker and the real library.

What this does not cover: a server that has already deleted the files of the previous version, as GitHub Pages does. A large game that is not yet
on the device can then not be downloaded from an old page: it says so, and what is common to both versions is not downloaded again.
The same holds for a small game when the first visit is cut short by a deployment.

An update also downloads the changed files of the large games kept on the device. If one is missing, the previous version stays in use.

## Without a worker

A browser can have no service worker, refuse it, block it (`register` then gives no registration), or never finish its install. The games then load
from the network, and nothing is kept for offline play. None of these cases writes an error in the console (`src/pwa/client.test.ts`).

## Limits, checked by the build

Transfer sizes: compressed for text, real size for the rest. The build prints the table and stops above a limit.
What a game shares with others counts in the limit of each of them. Every game shares the colours (0.1 kB): a request for that file does not tell
which game was opened, so `e2e/asked.ts` looks at the files that only one game has.

| | Limit |
| --- | --- |
| Page (`index.html` with the list of the files), its scripts and styles, without icons and pictures | 130 kB |
| Small game | 40 kB |
| Large game | 8 MB, and 2 MB for one file |

A game that becomes large leaves the app: players have to download it again.

## Measured sizes

In kB, as transferred, on 22 December 2026. The version of Node changes them by less than 1%.

| | Size |
| --- | --- |
| Page, with its scripts, styles and two fonts | 122.8 |
| Pictures of the games, after the first display | 25.3 |
| Scripts shared by several games: camera, picking, colours | 2.0 |
| All the games, with these scripts once | 165.8 |

| Game | With what it shares | Its own script |
| --- | --- | --- |
| aligne-4 | 3.6 | 3.5 |
| briques | 10.1 | 8.1 |
| cascade | 6.1 | 6.0 |
| course | 19.4 | 17.3 |
| dames | 7.8 | 7.7 |
| demineur | 7.2 | 7.1 |
| echecs | 22.3 | 20.3 |
| jardin-des-nombres | 4.5 | 4.3 |
| mahjong | 15.4 | 14.0 |
| mot-mystere | 30.1 | 28.8 |
| paires | 5.9 | 5.7 |
| petit-saut | 10.9 | 8.9 |
| reversi | 5.5 | 5.4 |
| serpent | 4.7 | 4.6 |
| solitaire | 10.5 | 10.3 |
| sudoku | 11.6 | 11.5 |
