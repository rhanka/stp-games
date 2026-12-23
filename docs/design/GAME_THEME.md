# Game theme: "La table de jeu"

Chosen by the owner on 22 December 2026. See it in `game-theme.html`. Every value and class named here is in `theme/games.css`, the icons are in `theme/icons.svg`, the fonts in `fonts/`. What to build, lot by lot: `GAME_THEME_LOTS.md`. Sizes are pixels on a 360 x 640 phone (the sheet uses rem, so the text size of the player works); "a / b" is day / evening.

## 1. Principles

1. **One house, two lights.** The living-room table for boards and cards, the garden for the rest: the same table and lamp as `docs/design/3d/`. Day and evening follow `data-color-mode`.
2. **What can be touched is a piece.** Ivory; brass for the main action and for what is chosen. An edge of 3 to 5 px says "press", and the piece goes down by that edge. One brass Play per screen.
3. **Picture, then one word, then text.** A child who cannot read chooses by the picture. Never a `select` or a bare list of radio buttons.
4. **The scene has the whole screen.** Nothing is written twice. A text over a scene stands on a piece or on a veil.
5. **Colour never speaks alone.** Chosen: brass, a tick, a raised picture. Turn: a ring and a sentence. Star not won: hollow.
6. **No pressure.** No countdown, no streak, no lost points, no red at a loss.

## 2. Colours

New roles, `--st-semantic-game-*`, on `:root`. The design system has none like them.

| Role | Day | Evening | Use |
|---|---|---|---|
| `room-wall` `room-shade` `room-text` | `#8a9f76` `#2b4132` `#fff8ea` | `#5c3418` `#170c07` `#fff1d6` | wall behind the shelves; shade under a board, and behind a picture that loads; writing over a scene |
| `room-veil` `room-foot` | `rgb(18 36 26 / .84)` `rgb(40 20 8 / .94)` | `rgb(20 8 4 / .84)` `rgb(14 6 2 / .94)` | veils at the top and at the foot of a picture |
| `ivory-light` `ivory-dark` | `#fffaf0` `#f0dcb6` | `#f9ebce` `#dfc493` | face of a piece, from top to bottom |
| `ivory-ring` `ivory-edge` | `#a26f1f` `#b48748` | `#8d6220` `#7a5628` | its ring of 2 px, its edge |
| `ivory-text` `ivory-textSoft` | `#2c1a0f` `#63432a` | `#2c1a0f` `#5a3c25` | writing on ivory |
| `brass-light` `brass-dark` `brass-edge` `brass-text` | `#ffe08c` `#f1b043` `#a4661a` `#2c1a0f` | `#ffd781` `#e8a23a` `#865010` `#2c1a0f` | Play, chosen |
| `mark-fill` `mark-rim` | `#45b8f0` `#12303f` | the same | places where a piece can go, in a scene |
| `frame-light` `-face` `-edge` `-shade` | `#a8744c` `#6b3f27` `#331a0d` `rgb(20 7 0 / .5)` | `#6f4a33` `#3f2417` `#140a05` `rgb(0 0 0 / .6)` | frame of wood around a flat board and around a page for the adults |
| `focus-line` `focus-halo` | `#fffdf8` `#12306b` | the same | focus: a white line, a blue halo |
| `drop` | `rgb(38 20 6 / .42)` | `rgb(0 0 0 / .55)` | shadow of a piece |

Existing roles, given a value on `:root`: the present components follow, and so do the canvases, which read `document.body`.

| Role | Day | Evening |
|---|---|---|
| `surface-default` `-subtle` `-raised` | `#fbf3e3` `#f1e4ca` `#fffaf0` | `#22150d` `#2b1c12` `#34241a` |
| `text-primary` `-secondary` `-muted`, link | `#2c1a0f` `#63432a` `#75553a` `#7a3e08` | `#f8eedc` `#d3bfa1` `#b59d7d` `#f5c46b` |
| `border-subtle` `-strong` `-interactive` | `#dcc79c` `#93692f` `#8a4b0c` | `#4a3423` `#9b7a4f` `#f1b043` |
| `action-primary` `-primaryText` | `#8a4b0c` `#fffaf0` | `#f1b043` `#2c1a0f` |
| `feedback-success` `-warning` `-error` `-info` | `#2c6b34` `#8a4b0c` `#a5281b` `#1d5c86` | `#7fc487` `#f1b043` `#f2917f` `#8cc6ec` |
| `data-category1` to `8` | `#1f66a3` `#b23a22` `#2f7a45` `#9a6206` `#6d4a9e` `#b13468` `#1c7577` `#7c4526` | `#6db3ea` `#f08a72` `#7dc48a` `#f0bd52` `#b79be6` `#f08db4` `#5fc4c4` `#d1996f` |

**Contrast** by the WCAG formula, at the worst end of a gradient. Text needs 4.5, shapes need 3.

| Pair | Day / evening | Pair | Day / evening |
|---|---|---|---|
| ivory-text, textSoft on ivory | 12.4, 6.6 / 9.9, 5.9 | text-primary on default, subtle, raised | 15.1, 13.2, 16.0 / 15.5, 14.3, 12.9 |
| brass-text on brass | 8.7 / 7.7 | text-secondary on the same | 8.0, 7.1, 8.5 / 9.9, 9.2, 8.3 |
| room-text on shade | 10.4 / 17.2 | text-muted on default, subtle | 6.1, 5.4 / 6.8, 6.3 |
| ivory-ring on ivory, on a panel | 4.2, 3.9 / 4.6, 3.3 | link; primaryText on primary | 7.6; 6.5 / 11.0; 8.7 |
| ivory on shade | 10.6 / 16.3 | border-strong on default, raised | 4.4, 4.7 / 4.5, 3.7 |
| mark on its rim | 6.2 / 6.2 | success, warning, error, info | 5.8, 6.2, 6.5, 6.5 / 8.6, 9.3, 7.7, 9.7 |
| focus on any ground, the better of line and halo | 4.4 or more | categories on default | 4.6 or more / 7.2 or more |

Ivory on the wall is only 2.8 by day: the icon in `ivory-text` carries the meaning. Never write directly on `room-wall`: the names of the shelves are on the shade.

## 3. Type

| Font | Size/line and class | Use |
|---|---|---|
| Caprasimo 400 | 47/56 `g-title`, 40/50 `g-result`, 25/32 `g-heading` and Play, 24/30 name in `g-slab`, 21/28 `g-brand`, 17/18 name on a box | names and results, never a sentence |
| Gabarito 700 | 19/26 `legend`, 17/24 `g-label`, chips, plates, toasts, 15/24 badges | what is touched, scores and numbers (its digits have one width) |
| the system font | 17/26 `g-panel`, 16/24 elsewhere, 15/22 `small` | what is read. Nothing under 15 |

`--g-letters`, the number of letters of a title, makes a long name smaller: "Jardin des nombres" keeps to one line. Both fonts have the SIL Open Font License 1.1, without a reserved name; the licences are beside the files and the copyright is kept inside them. Subset: the 143 and 146 characters of French and English. Weight: Caprasimo **15.7 kB**, Gabarito **13.5 kB**. To make them again, with Node alone: `node subset.mjs in.woff out.woff2`, from `@fontsource/caprasimo` and `@fontsource/gabarito` 5.3.1.

**Offline**: they are files of the build, with a hash in their name, kept by the service worker with the page; no other site is asked. One that comes too late waits for the next visit (`font-display: optional`; Georgia and the system font until then), so no text changes its place. The host already allows fonts of the same origin; the policy written in `docs/RELEASE.md` and in `src/pwa/headers.ts` does not yet say `font-src 'self'`.

## 4. Pieces

States of all pieces: rest; mouse over (a box goes up 4 px); focus; pressed (down by its edge in 80 ms, 7 % darker); chosen; not available (no edge, 60 %, and a sentence says why). "DS" is the design system.

| Class | Size | What it is | Nearest DS component, and what it lacks |
|---|---|---|---|
| `g-round` | 48, icon 24; `g-main` 56, icon 28 | back, pause, rules, settings, home, and the pin on the start screen; always with a name for screen readers | `IconButton`: an edge |
| `g-play` | 56 high, 140 wide or more, edge 5 | the one action of the screen: an icon and a word | `Button` primary lg: an edge, a display font |
| `g-chip`, `g-chips` | 44 high, edge 3; two or three side by side, gap 8 | second action, or a choice in a word or two | `Button` secondary, `SelectionChip` |
| `g-choice`, `g-plate` | tile 120 x 326 with a plate of 108 x 44; in `g-slabs`, 312 x 56 | `<label class="g-choice"><input type="radio">` picture `<span class="g-plate">` word, `g-rank` (one to three stars of 12), `g-tick` `</span></label>`. The native button covers the tile: arrows, name and form as today | `TileGroup`: a picture, an edge, a tick |
| `g-slab` | 320 x 56 or more; 92 with a picture of 61 x 76; radius 16 | one thing to open, or one message and its button | `Tile`: a picture, an edge |
| `g-niche`, `g-row`, `g-box` | shelf 296 high; box 140 x 192, radius 8: picture 140 x 152, band 40 | a shelf that scrolls sideways and its boxes; colour of the band in `--g-band` | none, stays in stp-games |
| `g-pin` | target 44 at the top right corner of a box, disc of 32 that shows | the pin, a button beside the link and above it: touching it never opens the game. Not pinned: a white outline on a dark disc (4.5 or more on any picture). Pinned: brass, filled icon, `aria-pressed` | `IconButton` |
| `g-capsule` | 48 high, 84 wide or more | whose turn, or the score | none, stays in stp-games |
| `g-toast` | 46 high or more, 336 wide at most | the message of the moment | `Toast`: a place over a scene, no title |
| `g-stars`, `g-star` | 84, 104, 84 | the stars of a round | none, stays in stp-games |
| `g-find`, `g-field` | 320 x 48, icon 24 | the search | `Search`: a look over a picture |
| `g-panel`, and `g-sheet` around it | 640 wide at most, margins 20; over a scene, at its foot, radius 28 at the top | what is read; pause, rating | `Card`, `Modal`: at the foot of the screen |
| `g-path` | steps of 28, the present one 40, gap 24 | the steps of a tutorial: a tick, a number, an empty ring | `Stepper`: without words, over a scene |
| `g-mark` | five of 56 | my rating: native radio buttons under the stars | `Rating`: its stars are under 44 |
| `g-switch`, `g-stepper`, `g-gauge`, `g-card`, `g-ideas` | 68 x 36; two `g-round` of 44; 14 high; radius 16; discs of 60 | settings of the parents, waiting, a break | `Switch`, `NumberInput`, `ProgressBar`: an edge |

### Flat boards

What a 2D view is made of is in `src/gl/wood.ts`: the same table, woods and pieces as in the 3D views, seen from above. A board is never a pale rectangle on white: it is a hollow in a frame, on planks. A thing that stands out has a light edge above and a dark one below; a hole has the contrary. The page puts a flat canvas in a wooden tray (`theme/round.css`).

| Drawing | Use |
|---|---|
| `drawTable`, `drawFrame`, `drawInset`, `drawHollow` | the planks, a frame around a box, the shadow inside of it, a tray to put things in |
| `drawSquare`, `felt`, `feltDark` | maple and walnut for chess and draughts, cloth for Reversi and Solitaire |
| `drawHole`, `lacquer`, `hole` | the grid of Aligne 4, in blue as on its box |
| `drawDisc`, `drawSign`, `drawTile`, `drawPlate` | ivory, ebony, red and yellow pieces; a sign on each side (ring, cross, point, diamond), so that colour never speaks alone; tiles, plates for a text |
| `drawMarkBox`, `drawMarkDot`, `drawMarkRing` | where one can play: the blue of `mark-fill` in its dark rim, as in 3D |
| `drawAlarmSquare` | a king in check: a red square with an edge of ivory, because no red shows on both maple and walnut |
| `drawButton` of `src/gl/ivory.ts` | the buttons in a canvas: ivory, or brass for what is chosen or the one action |
| `Theme.vivid`, `skyOf` of `src/gl/vivid.ts` | bricks, flowers, cars: lighter than `data-category*`, which are made for ivory; the air above a garden, blue in both lights |

`src/gl/wood.test.ts` keeps the contrast in both lights: a text on wood 4.5, a piece on its ground 3, by its face or by the edge around it.

**Pages for the adults**, the time that is up and the rules: a sheet of paper in the same frame, on the wall of the room; buttons of ivory and brass, hollow fields.

## 5. Screens

**Catalogue**, from the top:
- *Hero*, 400 high: the picture of the featured game, edge to edge. At the top, `g-bar` with three pawns and "Jeux en famille" (the `h1`), then the search field, always in sight, at y 58. At the foot: "À l'affiche", the name in 47, one line, and Play (140 x 56), which opens the start screen. The game changes each week among those that have such a picture: week number modulo their count, no network.
- *Notes*: slabs, only when there is something to say, in this order: new version, new address, minutes left, install; then "Dernier jeu" with its picture and a brass counter.
- *Shelves*, 296 each: pinned games, then one shelf for each category; categories with fewer than three games share one ("Mémoire, calcul, cartes"). Name on the shade; margins 20, gap 14: the third box is cut by the edge, which shows that the row goes on. On a box: the pin at the top right, badges at the top left (my stars, educational, to download), the name on two lines at most, two pawns if two can play.
- *Search*: when the field has the focus or a word, the featured game and the shelves leave their place to four chips for the sort, one for "Jeux éducatifs", the count, and `g-grid`, two boxes in a row. The field does not move. A round counter at its right, or Escape, brings the shelves back.
- *End*: a panel with what is kept on the device, the parents page, the version.

**Start of a game.** `g-scene`, as high as the screen, in one of the two places (`g-place`, see `PICTURES.md`): back at x 12, sound at 188, pin at 244, rules at 300, all at y 12; the name centred at y 60; the level; a row of chips at y 512; then `g-dock`, which stays at the bottom: settings counter if there are settings, and Play, 312 or 244 wide, at y 570. Below: the settings, the rules, what the game teaches, my rating.
- *Level*: three tiles of 120, each one third of the scene on every phone. The chosen picture is in full light, 8 px up, 6 % larger, and its plate is brass with a tick; the others are dimmed to 60 %. A game whose choices are not levels ("Addition jusqu'à 10") shows slabs, one under the other. Without a painted picture, the tile shows the pawns of `icons.svg`: small pink, medium yellow, large blue with a crown.
- *Two players*: the level is disabled, its legend becomes "Chacun son tour", the pieces stay in full light.

**Play.** The scene fills the screen. Over it, at y 12: Pause, `g-capsule` in the middle, Rules. The name of the game is a hidden `h1`.
- *Whose turn*: two tokens of 40 in the capsule. They have the colours of the pieces of the game (white and brown, or the two discs of Reversi and of Aligne 4), blue and orange without pieces, at 3 or more on the dark disc. The one who plays has this disc and a brass ring, the other is at 55 %; a hidden status says "À toi de jouer, avec les blancs." A game without turns shows its score, in Gabarito 22. A round told in steps (`chapter`) shows the step in the place of the name: "Le fortin 2/4".
- *Message*: a toast above the bottom row or over the board, never on it, not even while it comes, from above: it has two lines at most, then in 15/18, in a room of 52 kept for it; a sentence and its help have a line each, and when one of them is over 36 letters the help comes after its sentence. It leaves after 3.4 s (6 s above 40 letters) or at the next touch of the board; a touch of the capsule shows it again, so nothing is lost with time. On a wide screen, a board with the buttons of its view takes all the height: the message is then at its left, against it, when 296 px are free there.
- *Two thumbs* (`fingers: 2`): the lower half belongs to them. The game goes down to the foot of the screen and has no bottom row: "2D / 3D" stands under Rules, 48 x 72, one over the other, and the toast is at the top left, beside the table on a wide screen. A touch closes it only after 3.4 s, as the thumbs never stop.
- *Bottom row*, y 580: turn left at x 12, turn right at 72, "Vue de base" between them and "2D / 3D" (100 wide, at 248) when the view has moved; or the actions of the game as two chips of 150. To take back a move is "Annuler" in every game: "Reprendre" is the word of the pause. The scene keeps its important part between y 68 and 518.
- *Pause*: the scene darkens; at the bottom, a panel with a pawn asleep on its edge: Play "Reprendre", two chips "Musique" and "Bruitages", each with its icon and a tick when it is on, then slabs of 52 "Recommencer", "Comment jouer", "Quitter la partie".

**End of a round**, over the last picture of the game, which stays visible: three stars at y 8, the result (`g-result`) at y 118, one line at y 168 ("Gagné au niveau Moyen"), then home, settings and Play "Rejouer" at y 570. Stars are the rank of the level that was won, one to three: no new rule to learn. A game without levels, a draw or a loss shows none: the result at y 52, one kind line at 104, and the same buttons. A loss says "Pas cette fois" and may offer one chip, "Essayer en Facile", never touched in advance; once it is, Play says "Jouer en Facile". The sentences stand on the veil and on a piece of it of their own: 4.5 or more on any picture. Minutes earned and the invitation to rate are slabs under the line.

**The other screens** (tutorial, rating, minutes, parents, install, a game that is not here) are in `game-theme.html`, with their briefs in lot 5.

**Evening** changes colours and pictures, never a place or a size. **At 320**, tiles shrink and nothing is cut. **From 640**, pictures keep their height and melt into the shade.

## 6. Motion and sound

Press 80 ms. Release, choose, open: 420 ms on a spring (`game-motion-easing`). Toast 450 ms. Stars 850 ms, one after the other every 200 ms. Nothing in the interface moves by itself. With reduced motion there is no movement: changes are immediate, and a pressed piece only gets darker. The rounds have music and effects, soft and on at first, with a button at the top of the start screen (`docs/MUSIC.md`). The interface itself makes no sound. To make later: `choose`, `deal`, `star`.

## 7. With the design system

Kept: its layers, names, spacing, density `lg` (48), form behaviour, and the layout of the parents pages. The theme departs on purpose from two of its rules: a spring on pieces, where it asks for no elastic easing, and shadows with an edge. What is missing there is in `ds-proposal/README.md`, with a theme in its own format (`ds-proposal/packages/theme-games/`, the same values as the sheet of the app): an edge and a pressed state for `Button`, a picture in `TileGroup`, `Rating` at 44, `Toast` over a scene, tags that can be read in the evening. Only the variables that are read go online: the filter of the build (`src/shell/build/variables.ts`, lot 1) makes 1.5 kB of the 22.3 kB of `sent-tech.css`, and 1.9 of the 27.2 of the theme.

## 8. Not verified

The sheet was parsed and weighed (5.7 kB compressed), but not run in a browser: sizes come from the metrics of the fonts and from calculation. To look at first: the `fieldset` used as a grid with its `legend`, the dock over the scene, the icons through `use`, the fonts under the content policy.
