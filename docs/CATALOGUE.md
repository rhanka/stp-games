# Catalogue

The code is in `src/shell/catalogue/`, the look in `src/shell/theme/` (values and pieces in `games.css`, what surrounds them in `scenery.css`, the
painted pictures in `pictures/`): see [the design](design/GAME_THEME.md) and [its pictures](design/PICTURES.md).

| Screen | Code | What it shows |
| --- | --- | --- |
| First page, `#/` | `Hero.tsx`, `Shelf.tsx` | The search, the featured game, the last game played, the shelves |
| Search, `#/recherche` | `SearchView.tsx` | Every game, with the search, the categories, the educational games and the order |
| Box of a game | `GameBox.tsx` | Picture, name, [ages](AGES.md), two pawns when two can play, my stars, educational, to download, and the pin |
| Start of a game, `#/jeu/<id>` | `StartScene.tsx`, `startPlan.ts` | The place of the game, the level, one more choice, "Jouer"; below, the settings, the rules, what the game teaches and my stars |

## Shelves

- "Nouveautés": the eight latest games, by `since` in their `look.ts`, a version and never a date. Each one also stays on its own shelf. The mark "Nouveau" is on its
  box on every shelf and in the search until its first round on the device: `played`, below, says so, and nothing more is kept. It goes a month after
  the day that `on` gives, too.
- With [an age](AGES.md) chosen above the shelves, its games have the first shelf, and come first on the others. Every game keeps its shelves.
- Then the pinned games, then one shelf for each category. Categories with fewer than three games share one.
- A shelf shows 24 games at most, those played or pinned, then the latest ones, in the order of the shelf. Then "Tout voir (48)" opens the search on that category: the first page stays short with hundreds of games.
- The page comes with the cards of the first screen only; the others follow, in boxes that already have their place ([LOADING.md](LOADING.md)).
- The order chosen in the search is also the one inside each shelf.
- By keyboard, the box that has the focus is whole on the screen: a browser leaves it cut as soon as 32 px of it are in sight, so `Shelf.tsx` brings it to the start of its shelf.
- A pinned game also stays on the shelf of its category, and the page follows when the shelf of the pins appears above: nothing moves under
  the finger. The button of the pin measures 44 px, in a corner of 60 px where a touch beside it does nothing.
- Coming back from a game finds the page and each shelf where they were. A game opened from the search leads back to the search.
- A game closed by the [time limits](TIME_LIMITS.md) or by the [educational mode](LEARNING_MODE.md) says so on its box, with the time when it
  opens again. Its page gives the reason, and other games to play.
- On a phone held flat (560 px wide or more, 480 high or less, and 35 em wide or more: with a larger text, a screen too narrow for two columns keeps the page of an upright phone), the featured game has the left, 45 % of the width, with the ages and the first shelf at its right. It leaves the screen with the foot of that shelf, or scrolls with the page when a larger text makes it higher than the screen; the others take
  the whole width. Under 288 px of height, with the bars of the browser, it keeps its name and "Jouer" only. The last game is smaller there, and still above the first shelf. Elsewhere it is above the shelves.
  The browser tests check that every word of its top is whole with a text twice as large, at 568 x 320 and 740 x 360. Four times that size is not supported.
- The featured game is the latest one that has a large picture (`theme/pictures/hero-<id>-light.webp` and `-dark`). When several came in the same version, it is the number
  of the week modulo their number: no server is asked. A closed one is left out. When all of them wait, an open game comes over the picture of its place.
- The colour of a box is in the folder of the game, `look.ts` ([GAME_CONTRACT.md](GAME_CONTRACT.md)). A game that names none gets one of the house, always the same.

## Start of a game

Nothing to declare: `startPlan.ts` reads `meta.options`.

- The level is the option with the values `facile`, `moyen`, `difficile` (or `easy`, `medium`, `hard`), else the first one with three choices, else
  the first one. Three labels of 11 letters at most have a character each. Longer ones, or another number, are slabs,
  on two columns above four.
- A ladder (`rungs: true`) is a level with a number for each rung, five on a line. Its end panel says "Échelon 4 sur 10", without stars, and proposes the
  rung under after a loss.
- A game played in the garden says so in its `look.ts`. Every other one is at the table of the living room.
- The next option with two or three choices is under it. The others, and always the view, are in "Réglages", one touch away, with "Image" for a game in 3D.
- When two people play (the levels wait for the value `ordinateur`), the level keeps its place and says "Chacun son tour". A size of grid that has
  one level only shows none: there is nothing to choose.
- While a game loads, the same scene is on screen, with the progress in place of the choices.
- The place hangs from the foot of the level, whatever else is on the screen: the characters always meet their shadows.
- Every choice is a native radio button. Those of the scene (part, level, row) stay above "Jouer" from 536 CSS px of height: the characters get smaller below 640. On a lower
  and wide one, a phone held flat, the levels are on the right, the parts and the row on the left, and "Réglages" stays
  under them; on a low and narrow one, the page scrolls. So it does on a phone held flat with a large text in the browser: these limits are in rem.
- The texts of this screen are in `startTexts.ts`, in French and in English.

## Languages

The build writes the cards and the pictures drawn by the games once for each language, from the games themselves (`src/shell/build/languages.ts`). The order of the
alphabet follows the titles of the language. A painted box with letters on it has a second picture, `box-<id>-en.webp`: Solitaire (K, Q, A) and Écris, et hop ! (b, oat).

## Pictures

`Cover.tsx` shows the painted box of the game, `src/shell/theme/pictures/box-<id>.webp`, 264 x 330 pixels and 8 kB at most. [The studio](design/PICTURES.md)
makes them. The first 27 games have one, and no other is painted: a new game draws its box itself.

### A box drawn by its game

`cover.box(kit)` puts a few solid things on a ground ([GAME_CONTRACT.md](GAME_CONTRACT.md), "The box of a game"). It runs when the site is built:
`src/shell/build/solids.ts` records shapes, places, colours and prints. The page draws the record in WebGL2 with the light, the soft shadow, the shine and the film of the painted boxes
(`solid.ts`, `solidShaders.ts`, `solidPainter.ts`), so that a shelf shows one class of boxes. Like a painted box, it is the same by day and in the evening. Without `cover.box`, the 2D view of the
game lies on a table as a board: a new game always has a box.

```
SHARP_FROM=<folder with sharp in its node_modules> npm run boxes -- /tmp/sheet.png my-game =cube =serpent
```

draws it without a browser, beside painted ones (`=`), and gives its weight. `softBox.ts` holds the same light as the shaders: change both together. The letters of a print may differ a little there.

The records are kept by shelf, the first of `meta.categories`: `virtual:shelf-<shelf>`, and `virtual:shelf-<shelf>-fr` or `-en` for the boxes that have words. A box near the screen asks for
the file of its shelf, and the first one for the painter, 5 kB. A box of twenty things weighs 0.3 to 0.6 kB compressed, and 1 kB at most: a heavier one stops the build, as a
2D view with many marks can do. A shelf above 13 kB goes on in a second file. They have limits of their own, apart from the painted pictures: [LOADING.md](LOADING.md).

### The 2D view

`cover.ts` creates a seeded round and plays a few inputs, then `src/shell/build/pictures.ts` records the drawing calls of that state in the light theme and in the dark one. It is `kit.view` for
a drawn box, and what a painted box leaves behind when it cannot be loaded. The catalogue replays these calls with the shared renderer (`picture.ts`, `painter.ts`), so it needs no code of any game.

```ts
const module: GameModule = {
  meta: { /* ... */ categories: ['grilles'] },
  create,
  cover: {
    seed: 3,
    options: { mode: 'duo' },
    area: { x: 0, y: 80, size: 360 }, // logical units, inside `meta.view`
    play({ press, tap, wait }) {
      tap(100, 200);
      wait(0.8); // seconds
      press('primary');
    },
  },
};
```

Everything is optional. Without a `cover`, a few generic inputs are played and the largest centred square is shown. If they end the
round or make the game fail, the start of the round is shown instead.
Advice: show the board rather than the score or the buttons, choose an area that reads at 104 CSS px, and keep `play` to a few seconds
of game time. Avoid options where the computer thinks. `src/shell/games.test.ts` checks that the picture is always the same.
A game with both views is always shown in 2D, whatever its default: `cover.ts` sets the option `vue` to `2d`.

The views of the games with a painted box are one file for each language, 67 kB, requested only when a painted box cannot be loaded; the service worker does not store it. A
painted character that cannot be loaded leaves its place to the pawn of `icons.svg`.
One WebGL context, outside the page and without a depth buffer, draws all of them. A picture is drawn when its card is less than half a screen away; a frame starts no
other picture once 8 ms are spent. It is drawn again when the theme changes, except on a box: a box keeps the deep colours of the evening, tinted with its own. Its box has a fixed size and a quiet background, which stays if WebGL2 is missing.

### True to the game

- A drawing is not a file of the repository. Each build runs the games again, so a picture cannot be older than its game.
- `src/shell/build/catalogue.test.ts` compares, for each game and both themes, what the picture draws with what the game draws: also for a game
  that has a painted box, so that the box can be taken away at any time.
- The colours are those of the theme file, read by `src/shell/build/theme.ts`: a picture follows light and dark. An unknown notation
  stops the build.
- One known difference: `measureText` gives estimated widths during the build, so a game that fits a text to a width can choose a slightly
  different size in its picture. The text itself is drawn with the font of the device.

The recorded calls need no painter, are smaller than an image, and are sharp on every screen.

## Categories

`src/core/categories.ts` holds the list. A game declares `meta.categories`; "À deux" comes from `meta.players` and is never declared.
A category with fewer than three games shares its shelf with the other small ones, unless it says `alone`: the escape games come first, on a shelf of their own.
The thinking games are in three parts: `grilles` (grids to fill, words to find), `plateaux` (boards and their pieces) and `pousser` (things to push, slide or turn).
A game says its part. The search keeps "Réflexion" too, with the three parts and the games that say `reflexion` beside another category: on the first page, these are
on the shelf of that other one. A test fails when a game is behind "Tout voir" on one of its shelves: it is time for a new part.
A game without any category is labelled "Autres", on its card, in the search and when the list is sorted by category. Otherwise it
appears under each of its categories.

`existingGames.ts` holds the categories, the educational tags, the energy and the pictures of the games written before these fields. New games do not go there, and what a
game declares wins over that file. After a change of the layout of one of these games, check its picture there too.

## Educational games

A game that teaches while playing declares `meta.educational: true`, with one sentence of reason in a comment. A game without the tag
is not educational. The tag is shown with an icon and a word on the card and on the page of the game, "Jeux éducatifs", on the first page and in the search, keeps only
these games, and the search finds them by the word. What the tag changes for the player is in [LEARNING_MODE.md](LEARNING_MODE.md).

## Energy

`meta.energy` says how lively a game is, for the [time limits](TIME_LIMITS.md) of the parents. It is not shown in the catalogue. Declare it, with
one sentence of reason in a comment.

## Offline

Nothing to add for the catalogue: the cards are in its script, the drawings and the painted pictures in their files, and the service worker stores all of them, for both lights. Which games are kept, and
how a large one is removed, is in [LOADING.md](LOADING.md).

## Pins, sort and search

- In the search, pinned games come first, whatever the sort, and are not repeated below. Their order changes with two buttons per game, in a list opened
  by "Changer l’ordre": the same gesture by touch, mouse, keyboard and screen reader. There is no drag and drop.
- The search ignores accents, case and punctuation. Every word must be found in the title, summary, learning or categories.
  The search and the filter are never stored.
- The sort "Mes notes" puts the games with the most stars of the player first, then the games not rated, by name. The stars come from
  the [ratings](RATINGS.md), which the catalogue only reads.

## What is kept on the device

One `localStorage` entry, `stp-games.catalogue`: `{ version: 1, pinned, sort, played }`. `played` holds the start of the last round of each
game, no score. A damaged field falls back to its default, and an entry of another version is ignored. Without storage, choices last for the
visit. "Effacer mes choix", at the end of the catalogue, removes the entry. The [ratings](RATINGS.md) have an entry of
their own, which it leaves, and so does the choice of [2D or 3D](GAME_CONTRACT.md) of each game. The [band of games](AGES.md) chosen above the shelves has its own too, `stp-games.age`, which "Effacer mes choix" removes.
