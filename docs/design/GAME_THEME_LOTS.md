# Game theme: lots

Each lot goes online alone, in this order. Read `GAME_THEME.md` first; values and classes are in `theme/games.css`.

**For every lot.** Texts in French and English. Unit and browser tests change with the code. No inline style in HTML (`style-src 'self'`): Preact sets the variables `--g-*`. Pictures come from a dynamic import, as `virtual:pictures` on the branch `loading`, never from the main sheet: they would count in the core. Core under 130 kB (`src/pwa/packs.ts`, same branch). Look at phone pictures by day and in the evening, at 320 and 360, before asking for a review.

## Lot 1. Catalogue and start screen

Expected core: 74.3 + 29.3 (fonts) + 4.8 (sheet) + 2.7 (icons) + about 4 (code) = about 115 kB. Three pull requests are possible: a, b, c.

**a. Base.**
- Copy `theme/games.css` to `src/shell/theme/games.css`, and `fonts/*.woff2` with the two licences to `src/shell/fonts/`. Import the sheet in `src/main.tsx`, after `shell.css`. The old screens do not change: they have no `g-` class.
- `src/shell/theme/Icon.tsx`: puts `icons.svg?raw` once in the page, in a hidden element, and draws `<svg aria-hidden="true"><use href="#i-play" /></svg>`. `Pawn` draws `pawn-s`, `pawn-m` or `pawn-l` with a face; `--c` and `--s` are its colour and its shade: pink `#ff9da7 #e87486`, yellow `#ffcf45 #dfa422`, blue `#2f86c9 #1b629c`.
- Add `font-src 'self'` in `src/pwa/headers.ts`, its test and `docs/RELEASE.md` (the header, and the sentence that says "no web font"). The host already allows it.
- `theme-color` in `index.html`: `#2b4132` and `#170c07`.

**b. Catalogue** (`App.tsx`, `catalogue/*`).
- `<main class="g-theme">` instead of `page`. Hero, notes, shelves, search view, end, as in `GAME_THEME.md`.
- Shelves always use `arrange()` with the sort `category`, whatever sort is stored. The stored sort orders the search view.
- A box: `<a class="card g-box" href="#/jeu/<id>">`, `Cover`, `h3`, badges; the summary and the tags stay in `aria-describedby`, visually hidden. `card`, `cards` and `tools` stay as names for the tests, but their rules leave `catalogue.css`: it is loaded after the theme and would win. Colour of the band: `echecs #1c4a40`, `dames #6b2029`, `reversi #17493a`, `aligne-4 #74450b`, `demineur #2f5526`, `sudoku #363a6b`, `briques #1c4a6b`, `petit-saut #255a30`, `serpent #7d3018`, `cascade #144d4b`, `solitaire #173f2c`, `paires #6d2a41`, `jardin-des-nombres #7d400f`, `course #7a2323`, `mahjong #1f4b52`, `mot-mystere #53306a`, any other `#63432a` (white text: 7.7 or more).
- Without files, `--g-picture` and `--g-board` stay at `none`: shade and wall alone. The picture of a box is the one that the game records today. Lot 6 brings the painted ones.
- The pin stays on the box: `PinButton`, with the class `g-pin`, is in the `li` after the link, never inside it. The code that keeps the focus on it and says the news does not change. A second one, a `g-round`, is in the bar of the start screen.
- The search field is in the hero, in sight at once. The find view opens when the field has the focus, a word, or the educational filter; the field stays the same element, so that the focus and the keyboard stay.
- The pinned shelf keeps "Changer l'ordre", as a chip in `g-head`; `PinOrder` opens in a `g-panel`.
- Coming back from a game: the place in the page is kept as today (`place.ts`), and the place of each row too.
- Tests that change: "Trier par" is a group of radio buttons in the find view; a game can be on several shelves, so links are counted once each. Tests that must pass unchanged: the searchbox "Rechercher", the button "Épingler <titre>", `a.card h3`, `.count`, `.cover canvas`, `.pin-order li`, `.educational-icon`, `h1` "Jeux en famille", "Jeux éducatifs", "Effacer mes choix".

**c. Start** (`GamePage.tsx`, `components.tsx`).
- `src/shell/startPlan.ts`, a pure function with its test, sorts the options that apply. *Level*: the option whose values are `facile, moyen, difficile` or `easy, medium, hard`; if none, the first with three choices; if none, the first. *Row*: the next option with two or three choices. *Settings*: the others, `vue` first, as two pictures. `vue` is never the level nor the row.
- `LevelChoice` (three tiles), `Slabs` (any other list), `Chips` (the row and the settings). All are native radio buttons in a `fieldset` with the present label as `legend`: tests by label do not change.
- A level that no longer applies because two people play stays on screen, `disabled`.
- One `form` around the scene, the settings and the dock. The settings counter scrolls to the settings and gives them the focus. The submit button keeps its name "Jouer".
- Messages of the session (`refused`, `stopped`, `failed`) and minutes left: a slab under the name. `TimeUp` does not change in this lot.
- Focus order: back, pin, rules, level, row, settings, Play.
- Check `echecs`, `sudoku`, `serpent`, `jardin-des-nombres`, `mot-mystere`.

## Lot 2. End and pause

`EndPanel` and `PausePanel` in `PlayScreen.tsx`. The panel takes the focus, not a button, as today: a key still pressed must not start a round. Titles: "Gagné !", "Partie nulle", "Partie terminée", and for a loss "Pas cette fois". Second line: the message of the game, then the score. `levelRank(options, plan)` gives the stars, with its test. `RoundReward` and `RatingInvitation` become slabs. Done when `.end` and the dialog "Pause" are found, the last position is visible behind the stars, and Escape and P still work.

## Lot 3. Play: bar, capsule, toast, view buttons

After `premium-render` (scene on the whole screen) and `orbit` (`ViewControls`). `GameInstance` gets an optional signal `turn` with two values, 0 and 1; `echecs`, `dames`, `reversi`, `aligne-4` and `paires` give it. Without it the capsule shows the score, or nothing. `status` and `hint` become one toast; the hidden status stays for screen readers and for the tests (`.status`). Done when no text is written twice and the canvas is as large as the screen.

## Lot 4. Colours of the canvases and of the other pages

The values of `.g-theme` move to `:root`, with `data-category1` to `8`. A script of the build writes only the variables that the sources read, in place of `sent-tech.css`: about 21 kB less. Done when the tests of the contrast of the pieces pass in both lights, and the parents pages were looked at.

## Lot 5. The other screens

Tutorial, rating, minutes and parents, install, a game that is not on the device: see `game-theme.html`. One pull request for each.

## Lot 6. Painted pictures

Boxes, featured games, shelf, places of the start screen, level characters, stars: the files are in `pictures/`, the brief is in `PICTURES.md`, section 5. It can start as soon as lot 1 is online.

## Lot 7. The package

When the design system team has accepted `ds-proposal/`, `@sentropic/design-system-theme-games` replaces the values of the local sheet. The classes that it takes over leave the sheet one by one.
