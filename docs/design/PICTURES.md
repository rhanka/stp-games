# Pictures of the game theme

52 files in `pictures/`, all original, drawn by a small program (`pictures/studio/`). WebP, at twice their size on the page, except `shade-*`. They show the two places of the 3D direction: the
table of the living room and the garden, by day (`-light`) and in the evening (`-dark`).

## 1. Who draws what

| Picture | Drawn by | Reason |
| --- | --- | --- |
| A game in play: scene, pieces, light, sparks | the 3D engine | it moves. Targets: `pictures/reference/echecs-*.webp`, `solitaire-*.webp`, and the pictures of `design/3d-games` |
| Behind pause, end and tutorial | the 3D engine: its last frame, darkened by the sheet | nothing to load, and the final position stays in sight |
| The moment of a win (`reference/end-echecs-*.webp`) | the 3D engine: the camera goes down to the fallen king | the game is there already |
| Boxes, featured games, shelf, places of the start screen, level characters, stars | files | they are needed before any game is loaded, on a phone that shows ten of them at once |
| Icons, small pawns, ticks | `theme/icons.svg` | they take the colour of their button |
| A game that has no painted box yet | its own drawing, as today, on the colour of its box | a new game never waits for a picture |

## 2. Files

Sizes in CSS pixels on a phone of 360. Weights in kB (1 kB = 1,000 bytes), real size: WebP does not compress further.

| Files | Size | One | All, for one light |
| --- | --- | --- | --- |
| `box-<game>`: the 16 games of today; 6 to come: `bulles`, `envahisseurs`, `labyrinthe`, `verger`, `bond-par-bond`, `asteroides` | 132 x 165 | 3.8 to 8.0 | 87.9 and 42.5 |
| `hero-echecs`, `hero-petit-saut` | 360 x 400 | 15.1 to 26.4 | 42.5 |
| `shelf` | 360 x 100 | 1.9 | 1.9 |
| `place-table`, `place-garden` | 360 x 840 | 8.7 to 17.9 | 25.2 by day, 28.4 in the evening |
| `shade-table-men`, `shade-table-pawns`, `shade-garden-pawns`: the shadows of the characters | 360 x 840 | 3.9 to 6.0 | 12.5, 14.3 |
| `level-men-1` to `3` (pawn, knight, king), `level-pawns-1` to `3` (the family) | 120 x 153 to 254 | 5.9 to 9.9 | 44.5, 46.8 |
| `star-full`, `star-empty` | 108 x 108 | 3.4, 4.4 | 7.8 |

One light, 22 games: 265 kB by day, 271 in the evening. Both: 398. The start of a game loads one place, one shade and three characters: 34 to 48 kB.

## 3. Nothing of this in the core

The core stays under 130 kB: page, scripts, sheet, icons, fonts. Every file above stays out, behind a dynamic import, as `virtual:pictures` today. The colours of the sheet are there at once, and the
size of each picture is known, so nothing jumps.

| When | What | kB |
| --- | --- | --- |
| Right after the first display | the featured game, the shelf, the boxes in sight (`loading="lazy"`) | about 55 |
| Then, by the service worker | the other files of the light in use | 265 to 271 in all |
| When the light changes, or with a connection and nothing else to load | the files of the other light | about 130 |

Today the catalogue downloads 25 kB of drawings and 162 kB of games. If 265 is too much, leave out in this order: the boxes of coming games (43), the second featured game (16), the garden (21): 185 remain.
Limits, checked by the studio for each file and to add to `src/pwa/packs.ts` as a line of its own (`pictures`, 280 kB for one light): box 8, featured game 28, place 18, character 10, star 4.5.

## 4. How they are placed

- **Everything is decoration**: `alt=""`, or a background. The names are in the text.
- `src/shell/theme/pictures.ts` lists the addresses by name and light; Preact sets the variables. An address from the same origin is allowed by the security policy.
- *Box*: `<img width="132" height="165">` in `g-box`; the band of the title covers its foot. *Featured game*: `--g-picture` on `g-hero`. Only a game with a `hero` file is featured. *Shelf*: `--g-board` on `g-niche`.
- *Start*: the class `g-place` goes on the element of the choice (`g-level` or `g-slabs`, or an empty `div` for a game without a choice), with `--g-picture` for the place and `--g-shade` for the shadows, only with the
  three characters. The sheet makes the place as wide as the scene and hangs it from the foot of the choice: characters and shadows meet from 320 to 430 wide, whatever the height. It has 160 more above a screen
  of 640, for tall phones. A character is one third of the scene wide, and its file ends at the foot of its stand.
- *Characters*: `men` for Échecs. `pawns` for every other game with three levels: small, medium, large with a crown, so the size says the level without a word. Two players: all three in full light.
- *Garden* for Petit Saut, Serpent, Tout Roule, Le jardin des nombres, Le mot mystère, Labyrinthe de lucioles, La cueillette and Bond par bond. *Table* for the others. A game with a place of its own (a harbour, a lagoon, space)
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

Plain Node, no graphics card; the whole set takes about three minutes on eight threads. `sharp` writes the files and is not a dependency of the app. Caprasimo and Gabarito (`fonts/`) must be installed for the
letters and the numbers on the pieces. `box-flipper` is not from the studio: it is the game itself, the ball aboard the ship, cut and made smaller.
A new game: one entry in `covers-more.mjs`: a shape for each thing, a colour for each material, a camera. The subject stays in the upper two thirds, away from the band.

## 7. Not verified

- The files were looked at one by one and put together by a program, never in a browser or on a phone.
- Weight on a slow line and memory of 22 decoded boxes on an old phone: unknown. Each box is 264 x 330 pixels, 0.35 MB once decoded.
- The day light of the chess table is mine: the 3D direction has a picture of the evening only. The night garden too.
- The boxes of the six coming games were drawn from their texts and code, before their final look.
