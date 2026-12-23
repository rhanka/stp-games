# Game theme: lots

Each lot goes online alone, in this order. Read `GAME_THEME.md` first; values and classes are in `theme/games.css`.

**For every lot.** Texts in French and English. Unit and browser tests change with the code. No inline style in HTML (`style-src 'self'`): Preact sets the variables `--g-*`. Pictures come from a dynamic import, as `virtual:pictures` on the branch `loading`, never from the main sheet: they would count in the core. Core under 130 kB (`src/pwa/packs.ts`, same branch). Look at phone pictures by day and in the evening, at 320 and 360, before asking for a review.

## Lot 1. Catalogue and start screen

Expected core: 74.3 + 29.3 (fonts) + 5.7 (sheet) + 3.2 (icons) + about 4 (code) = about 117 kB, with what lot 5 needs. Three pull requests are possible: a, b, c.

**a. Base.**
- Copy `theme/games.css` to `src/shell/theme/games.css`, and `fonts/*.woff2` with the two licences to `src/shell/fonts/`. Import the sheet in `src/main.tsx`, after `shell.css`. The old screens do not change: they have no `g-` class.
- `src/shell/theme/Icon.tsx`: puts `icons.svg?raw` once in the page, in a hidden element, and draws `<svg aria-hidden="true"><use href="#i-play" /></svg>`. `Pawn` draws `pawn-s`, `pawn-m` or `pawn-l` with a face; `--c` and `--s` are its colour and its shade: pink `#ff9da7 #e87486`, yellow `#ffcf45 #dfa422`, blue `#2f86c9 #1b629c`.
- Add `font-src 'self'` in `src/pwa/headers.ts`, its test and `docs/RELEASE.md` (the header, and the sentence that says "no web font"). The host already allows it.
- `theme-color` in `index.html`: `#2b4132` and `#170c07`.

**b. Catalogue** (`App.tsx`, `catalogue/*`).
- `<main class="g-theme">` instead of `page`. Hero, notes, shelves, search view, end, as in `GAME_THEME.md`.
- Shelves always use `arrange()` with the sort `category`, whatever sort is stored. The stored sort orders the search view.
- A box: `<a class="card g-box" href="#/jeu/<id>">`, `Cover`, `h3`, badges; the summary and the tags stay in `aria-describedby`, visually hidden. `card`, `cards` and `tools` stay as names for the tests, but their rules leave `catalogue.css`: it is loaded after the theme and would win. Colour of the band: `echecs #1c4a40`, `dames #6b2029`, `reversi #17493a`, `aligne-4 #74450b`, `demineur #2f5526`, `sudoku #363a6b`, `briques #1c4a6b`, `petit-saut #255a30`, `serpent #7d3018`, `cascade #144d4b`, `solitaire #173f2c`, `paires #6d2a41`, `jardin-des-nombres #7d400f`, `course #7a2323`, `mahjong #1f4b52`, `mot-mystere #53306a`, `bulles #155058`, `envahisseurs #23235e`, `labyrinthe #1d4b24`, `verger #3f4f16`, `bond-par-bond #1c5160`, `asteroides #33285f` (white text: 7.7 or more). Another game always gets the same one of these.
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

Done, in `EndPanel.tsx` and `PausePanel.tsx`. The panel takes the focus, not a button, as today: a key still pressed must not start a round. Titles: "Gagné !", "Égalité", "Partie terminée", and for a loss "Pas cette fois". After a loss, one chip proposes the level just under. Second line: the message of the game, then the score. `levelRank(options, plan)` gives the stars, with its test. `RoundReward` and `RatingInvitation` become slabs. Done when `.end` and the dialog "Pause" are found, the last position is visible behind the stars, and Escape and P still work.

## Lot 3. Play: bar, capsule, toast, view buttons

Done, in `PlayScreen.tsx`, `Capsule.tsx` and `src/shell/theme/round.css`. After `premium-render` (scene on the whole screen) and `orbit` (`ViewControls`). `GameInstance` gets an optional signal `turn` with two values, 0 and 1; `echecs`, `dames`, `reversi`, `aligne-4` and `paires` give it. Without it the capsule shows the score, or nothing. `status` and `hint` become one toast; the hidden status stays for screen readers and for the tests (`.status`). Done when no text is written twice and the canvas is as large as the screen.

## Lot 4. Colours of the canvases and of the other pages

Done. The values of `.g-theme` are on `:root`, with `data-category1` to `8`. Only the variables that the sources read go online: `src/shell/build/variables.ts`, made in lot 1, already does it. The flat boards are of wood, cloth and ivory (`GAME_THEME.md`, "Flat boards"), the parents pages a sheet in a frame.

## Lot 5. The other screens

One pull request for each, in this order; they do not depend on each other. Each one is in `game-theme.html` with its states, by day and in the evening. The texts are those of the app: only the shorter ones named here are new. The classes
are in section 8 of `theme/games.css`, and eleven icons came with them (`i-offline`, `i-large`, `i-less`, `i-more`, `i-move`, `i-drink`, `i-outside`, `i-rest`, `i-draw`, `i-seat`, `i-above`; "Lire" is `i-rules`): bring both files again. A panel over a scene is a `g-sheet` on a `g-veil`; it takes the focus, Escape closes it.

**a. A game that is not on the device** (`GamePage.tsx`, `loading/`). The start screen of the game stays, with its place, its name and its characters, so nothing jumps when the game is there. A slab at y 484 takes the place of the choices and the
dock has one button. Loading: "Le jeu se charge…" and `g-gauge`; Play is there, not available. Offline: the icon `offline`, "Pas de connexion, et ce jeu n'est pas encore ici.", Play becomes "Réessayer". A large game: its size on the button, "Télécharger (6 Mo)",
never by itself; then "2,4 Mo sur 6 Mo", the gauge, and "Arrêter". Under the scene, a shelf "Déjà sur cet appareil".

**b. Tutorial** (`HowToPlay.tsx`). `g-bar`: close at x 12, then `g-path` at 106: done, a brass disc of 28 with a tick; now, 40 with its number; to come, a hollow ring. It says "Étape 2 sur 4" to a screen reader. The scene is full
screen; the place to touch (`Target`) has a line of 2 in `brass-light` and a light of 34 %; the piece to play bobs three times, then rests. At y 480, a slab of 78 with a pawn and the sentence of the step; after the right move, the pawn laughs: "C'est bien ça !". Dock:
"Refaire" (56) and "Suivant", ivory (`g-quiet`) while the step is not done and brass after it: always available, as today. More than six steps: the path keeps the ones around the current one. Rules without a tutorial: a `g-panel` with numbers.

**c. Minutes used up, and the break, the evening, the night** (`learning/TimeUp.tsx`). `nap-*.webp`, 420 high; back; the title (`g-result`, at y 64, two lines); a panel at 414: the lines of `textsOf`, without the idea, which becomes three pictures (`g-ideas`), "Bouger",
"Boire", "Sortir" (the evening: "Lire", "Dessiner", "Se reposer"); then the open games as boxes, and a chip with a padlock, "Je suis un adulte". No clock, no gauge, no sad face, no red. The question for adults opens in place, in a card; the gifts are four
chips. Minutes left, on the other screens: a line of text, never a counter.

**d. Rating** (`ratings/RatingEditor.tsx`, `Stars.tsx`). A `g-sheet` at y 118. Five radio buttons (`g-mark`, 56) under `star-empty` and `star-full`; the count in words under them; a pawn on the edge of the panel whose face follows the count: one, unsure; two, calm; three and four, smiling;
five, laughing. Never sad: a low rating is fine. Then the comment (92 high, 16 px, so that iOS does not zoom), the note on privacy, "Annuler" and Play "Enregistrer". The invitation at the end of a round is two chips, "Noter ce jeu" and "Non merci", once per visit and game, as today.

**e. Install** (`Install` in `App.tsx`). A view of its own, opened only by touching "Installer". Four boxes on the shelf and the icon of the app; two chips, "iPhone, iPad" and "Android, ordi", the right one chosen from the start; three numbered slabs with the icon that the
player must look for (`needsManualInstall`), or the one button that the browser offers (`canInstall`). Then: "Ensuite, ça marche sans connexion." When the app is installed, the page and its invitation do not exist.

**f. Parents** (`learning/ParentsPage.tsx`, `limits/`). For adults: `g-panel` on the whole page, no scene. `g-switch`, with a tick and its state in words; each amount is a `g-stepper`, two `g-round` of 44 around the number, on the list of values of today; both in a
`g-card`; the gauge of the day beside its sentence. The same pieces make the page of the time limits: its three ready choices are `g-chip`, the hours are steppers. Needs lot 4 for the fields.

## Lot 6. Painted pictures

Boxes, featured games, shelf, places of the start screen, level characters, stars: the files are in `pictures/`, the brief is in `PICTURES.md`, section 5. It can start as soon as lot 1 is online.

## Lot 7. The package

When the design system team has accepted `ds-proposal/`, its `games.css` replaces `sent-tech.css` and the first section of the local sheet, but for the spring in `linear()`; `<html>` gets `data-st-theme="games"`, and the filter of the build the new name of the file. Its version 0.23.3 also repairs the block for the dark mode of the device, so `cssMinify: false` can leave `vite.config.ts`; on 22 December 2026 npm still had 0.23.0. The classes that it takes over leave the sheet one by one.
