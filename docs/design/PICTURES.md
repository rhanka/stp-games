# Pictures of the game theme

54 files in `pictures/`, all original, drawn by a small program (`pictures/studio/`). WebP, at twice their size on the page, except `shade-*`. They show the two places of the 3D direction: the
table of the living room and the garden, by day (`-light`) and in the evening (`-dark`).

## 1. Who draws what

| Picture | Drawn by | Reason |
| --- | --- | --- |
| A game in play: scene, pieces, light, sparks | the 3D engine | it moves. Échecs and Grand damier already look like this in the app. Targets for two others: `pictures/reference/solitaire-*.webp`, `aligne-4-*.webp`; the rest is in `design/3d-games` |
| Behind pause, end and tutorial | the 3D engine: its last frame, darkened by the sheet | nothing to load, and the final position stays in sight |
| The end of a round (`reference/end-won-*`, `end-lost-*`, `end-draw-*`) | the 3D engine: the camera goes down to the fallen king, or to the two kings that stand | the game is there already |
| Boxes, featured games, shelf, places of the start screen, level characters, stars, the family asleep | files | they are needed before any game is loaded, or without one |
| Icons, small pawns, ticks | `theme/icons.svg` | they take the colour of their button |
| A game that has no painted box | the box that it draws itself, in the light of the painted ones ([CATALOGUE.md](../CATALOGUE.md)) | a new game never waits for a picture |

## 2. Files

Sizes in CSS pixels on a phone of 360. Weights in kB (1 kB = 1,000 bytes), real size: WebP does not compress further.

| Files | Size | One | All, for one light |
| --- | --- | --- | --- |
| `box-<game>`: the 16 games of today; 6 to come: `bulles`, `envahisseurs`, `labyrinthe`, `verger`, `bond-par-bond`, `asteroides` | 132 x 144: what a box shows, down to its title; nine files still have the foot under it, 132 x 165 | 2.3 to 5.1; `box-flipper` 7.2 | 111.4, both languages; 3.8 on average |
| `hero-echecs`, `hero-petit-saut` | 360 x 400 | 10.5 to 18.5 | 29.4 by day, 29.1 in the evening |
| `shelf` | 360 x 100 | 1.9 | 1.9 |
| `place-table`, `place-garden` | 360 x 840 | 7.3 to 14.9 | 19.2 by day, 23.5 in the evening |
| `shade-table-men`, `shade-table-pawns`, `shade-garden-pawns` | 360 x 840 | 1.1 to 2.6 | 3.4 by day, 6.3 in the evening |
| `level-men-1` to `3` (pawn, knight, king), `level-pawns-1` to `3` (the family) | 120 x 153 to 254 | 4.1 to 7.0 | 31.0, 32.5 |
| `star-full`, `star-empty` | 108 x 108 | 2.6, 3.4 | 6.0 |
| `part-<game>-<part>`: a table of the pinball, on the choice before a round, the same in both lights | 120 x 80 | 3.5, 4.3, 4.7 | 12.5 |
| `part-degringolade-<track>`: a track of the kart, seen from behind the machine, the same in both lights. Kept at 192 x 128, Paris 1900, the cartoon Paris and the pass at 168 x 112, so that all the pictures together stay under their limit | 120 x 80 | 2.3 to 2.7 | 14.8 |
| `nap`: the family asleep in the garden, when the minutes are used up | 360 x 420 | 17.7, 17.8 | 17.7, 17.8 |

The build prints what one light weighs, and [LOADING.md](../LOADING.md) gives the limits. The start of a game loads one place, one shade and three characters: 24 to 35 kB.

The square box of [Par les cornes](PAR_LES_CORNES.md#before-the-race) also serves as its first picture during download.
It counts towards the 8 kB box limit and the 280 kB shelf total in each light.
To fit the box in the shelf budget, the three soft shadows by day and the garden shadow in the evening use one ink and a small palette
of opacities, encoded as lossless WebP. They keep the same proportions at 168 × 392 and 150 × 350 respectively.

The four `art/place-*.webp` prints arrive only with the race. Both orientations in both lights count together
towards the 8 MB large game limit. `checkBudgets` in `src/pwa/packs.ts` also checks each print against the same
18 kB limit as a shelf place. The 280 kB check covers pictures delivered by the shell.

## 3. Nothing of this in the core

The core stays under 130 kB: page, scripts, sheet, icons, fonts. Every file above stays out, behind a dynamic import, as `virtual:pictures` today. The colours of the sheet are there at once, and the
size of each picture is known, so nothing jumps.

| When | What | kB |
| --- | --- | --- |
| Right after the first display | the featured game, the shelf, the boxes in sight (`loading="lazy"`) | about 42 |
| Then, by the service worker | the other files of the light in use | 242 by day, 249 in the evening, in all |
| When the light changes, or with a connection and nothing else to load | the files of the other light | about 90 |
| When an adult turns the educational mode on | `nap`, both lights: it must be there offline | 35 |

If this is too much, leave out the second featured game first (12), then the garden (14 to 17).
Limits, checked by the studio for each file and to add to `src/pwa/packs.ts` as a line of its own (`pictures`, 280 kB for one light): box 8, featured game 28, place 18, character 10, star 4.5, `nap` 18.

## 4. How they are placed

- **Everything is decoration**: `alt=""`, or a background. The names are in the text.
- `src/shell/theme/pictures.ts` lists the addresses by name and light; Preact sets the variables. An address from the same origin is allowed by the security policy.
- *Box*: `<img width="132" height="165">` in `g-box`, held by its top; the band of the title is under it, and the file ends there: 264 x 288 pixels. *Featured game*: `--g-picture` on `g-hero`. Only a game with a `hero` file is featured. *Shelf*: `--g-board` on `g-niche`.
- *Start*: the class `g-place` goes on the element of the choice (`g-level` or `g-slabs`, or an empty `div` for a game without a choice), with `--g-picture` for the place and `--g-shade` for the shadows, only with the
  three characters. The sheet makes the place as wide as the scene and hangs it from the foot of the choice: characters and shadows meet from 320 to 430 wide, whatever the height. It has 160 more above a screen
  of 640, for tall phones. A character is one third of the scene wide, and its file ends at the foot of its stand.
- *Characters*: `men` for Échecs. `pawns` for every other game with three levels: small, medium, large with a crown, so the size says the level without a word. Two players: all three in full light.
- *Garden* for Petit Saut, Serpent, Le jardin des nombres, Le mot mystère, Labyrinthe de lucioles and La cueillette. *Table* for the others. A game with a place of its own (a harbour, a lagoon, space)
  may bring one `place-` file of 18 kB at most.
- *Stars*: 84, 104 and 84 wide, full or hollow, and one hidden sentence: "2 étoiles sur 3" / "2 stars out of 3".

## 5. Lot 6, as a brief

1. Copy the files of the 16 games, without `studio` and `reference`, to `src/shell/theme/pictures/`. Bring the rules of `g-scene`, `g-place` and `g-level` from `theme/games.css`: they changed after 91e33b8.
2. `Cover`: `<img>` if the game has a file, today's drawing if not. A test says which games have none.
3. Hero, shelf and start screen take their pictures; the wood and the window drawn in CSS leave.
4. The service worker stores the files of the light in use, then those of the other one. The build prints their weight.
5. Look at 320, 360 and 412, in both lights: the stands must meet their shadows. Turn the network off: the catalogue must stay complete.

## 6. To make or change a picture

```sh
SHARP_FROM=/path/to/a/project/with/sharp/package.json node docs/design/pictures/studio/studio.mjs /tmp/pictures box-sudoku
```

Quality 40, 50 for a star, with `preset: 'photo'` and `smartDeblock`. They were chosen on both versions side by side, at two pixels for one unit of the page, first 48 to 60, then 40 to 50 in 0.2.46: 28 kB less for one light with the boxes
cut under their title and the smaller shadows, and no difference to be seen. Smaller files for the other pictures were tried and left: at 85% of the size, the edges of the pieces are softer on a tablet, and the characters weigh more.
The seven boxes with letters or numbers whose font was missing on the day, `box-solitaire-en` and `box-flipper` keep their files of before. The next step, if a light comes near its limit again, is AVIF: 31% less at the same likeness, measured on eight of them.

Plain Node, no graphics card; the whole set takes about three minutes on eight threads. `sharp` writes the files and is not a dependency of the app. Caprasimo and Gabarito (`fonts/`) must be installed for the
letters and the numbers on the pieces. Without Gabarito, the letters are empty squares, and `sharp` does not read the WOFF2 files of `fonts/`: `box-solitaire-en`, the cards K, Q and A, was painted with the outlines of `src/patience/letters.ts` in place of the text. `box-flipper` is not from the studio: it is the game itself, the ball aboard the ship, cut and made smaller. So are the `part-flipper-*`: each table in its busiest picture. The three `part-poudre-d-escampette-*` are the scene of the game too, drawn by the formulas of the shaders in plain numbers, quality 48.
They are written with the settings of the studio: quality 48 for the parts, and 24 for the box, full of small things, which looks the same as before and weighs 7% less.
A new game: one entry in `covers-more.mjs`: a shape for each thing, a colour for each material, a camera. The subject stays in the upper two thirds, away from the band.

## 7. Not verified

- The files were looked at one by one and put together by a program, never in a browser or on a phone.
- Weight on a slow line and memory of 22 decoded boxes on an old phone: unknown. Each box is 264 x 330 pixels, 0.35 MB once decoded.
- By day, the wall is green in these pictures and grey-blue in the app (`docs/design/3d/`, chess in play). The two are never side by side on a screen, but one of them should move: green keeps the text and the brass warm, grey-blue is what the engine draws today. The night garden is drawn here first: the 3D direction has none.
- The boxes of the six coming games were drawn from their texts and code, before their final look.
