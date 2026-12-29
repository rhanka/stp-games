# Wide screens

A tablet held flat has a stage of 16:9 or 4:3. The logical box of nearly every game is shaped like an upright phone, about 360 x 528, and is
placed whole on the stage: on a flat screen it is a band in the middle, with a third of the picture. This page holds the measures, and what is done about it.

## Measures

Share of the stage given to the box of the game, in percent, on a tablet held flat, at version 0.2.4 (`6105610`). The stage is what the bar and
the margins of the page leave. 2D and 3D have the same box, so the same share. The box holds the texts and the buttons that the game draws: what is really
played is smaller still.

| Game | 1280 x 800 | 1280 x 720 | 1024 x 768 |
| --- | ---: | ---: | ---: |
| `a-sa-place` | 38.8 | 34.4 | 46.5 |
| `aligne-4` | 48.9 | 43.4 | 58.6 |
| `asteroides` | 38.9 | 34.5 | 46.6 |
| `bond-par-bond` | 38.8 | 34.4 | 46.5 |
| `briques` | 32.1 | 28.5 | 38.5 |
| `bulles` | 38.9 | 34.5 | 46.6 |
| `cascade` | 40.4 | 35.9 | 48.5 |
| `dames` | 44.3 | 39.4 | 53.2 |
| `demineur` | 38.8 | 34.5 | 46.5 |
| `dix-par-boite` | 38.8 | 34.4 | 46.5 |
| `echecs` | 43.7 | 38.8 | 52.4 |
| `ecris-et-hop` | 38.8 | 34.4 | 46.5 |
| `envahisseurs` | 38.8 | 34.4 | 46.5 |
| `flipper` | 29.8 | 26.0 | 35.5 |
| `jardin-des-nombres` | 39.5 | 35.1 | 47.4 |
| `labyrinthe` | 38.0 | 33.8 | 45.6 |
| `mahjong` | 38.8 | 34.4 | 46.5 |
| `mot-mystere` | 39.5 | 35.1 | 47.4 |
| `paires` | 42.4 | 37.7 | 50.9 |
| `petit-saut` | 38.0 | 33.8 | 45.6 |
| `reversi` | 44.6 | 39.6 | 53.5 |
| `serpent` | 32.1 | 28.5 | 38.5 |
| `solitaire` | 42.2 | 37.5 | 50.7 |
| `sudoku` | 38.9 | 34.6 | 46.7 |
| `verger` | 38.0 | 33.8 | 45.6 |

Upright, at 800 x 1280, the same boxes take from 75 to 95 % of the stage: nothing has to change there.

## Measure again

```
npx vite build --outDir /tmp/before
WIDE_NAME=before WIDE_DIST=/tmp/before npx playwright test -c playwright.wide.config.ts --workers=1 -g ' (serpent|verger)'
```

`e2e/wide/wide.qa.ts` plays each game in each view for a moment, takes its picture at the three flat sizes and at 800 x 1280, and writes the
boxes of the stage and of the game beside them, in `.h2a/shots/wide/<WIDE_NAME>/`. It has its own port, 4187. `-g 'cost:serpent'` times
the frames instead, in `e2e/wide/cost.qa.ts`. Take short series: each picture is drawn in software.

## A box that is the stage

`meta.wide = { height }` in a game asks for the whole stage of a screen that is at least 6:5 wide. The box is then `height` logical units high, and
as wide as the stage makes it: 540 high, it is 874 wide at 1280 x 800, 974 at 1280 x 720 and 726 at 1024 x 768. Upright, nothing changes: the box is `meta.view`.

1. `placeWide` in `src/shell/placeBoard.ts` lays out the stage. In a round the bar lies over the two upper corners: the pause, the
   button of the voice beside it, the capsule under it, then the message at the left; the help and the buttons of the view at the right. The stage gains the 60 px of the bar. In a lesson the
   bar stays above, with its sentence.
2. The game is told with `fit(shape)`, before its first picture, at each change, and after each new round. `shape.over` says how far
   down the pieces of the page go in the two corners, in logical units: no button of the game goes there. A finger is given in the same box.
3. `field()` gives the outline of what is played, which the test of the floor measures. It is not the scenery, nor the buttons.
4. `meta.wide.paper` asks for a message narrower than 240 px, for a table that needs the room beside it: it is then that wide on a phone, 16.5 % of the stage on a
   tablet, with letters of 13 px and up to three lines. Measure the longest sentences of both languages. `meta.wide.lesson` says how much of the height a lesson uses: on a phone its
   box is no higher, so that all is larger, and its sentence is beside the name of the game. Without them, nothing changes. The two patiences of `src/patience` ask for both, and Solitaire, which has no lesson, for the first.
5. A drawing made for the upright box, such as a page of choices, can stay as it is in the middle of the wide one: `Framed` in
   `src/gl/framed.ts` draws it larger, in its own units, and carries its bands on to both edges.

A flat picture that covers the whole screen has at most 1.1 million pixels (`flatRatio`), as a scene already had (`pixelRatioFor`):
a scene already covered the whole screen, behind its box.

### The floor

`src/shell/wide.test.ts` computes the share of every game of the catalogue, in each view, at the three flat sizes. A game has at least 45 % on each of them.
The games that wait for their turn are in a list with the share they have today: they may not lose any, the line goes away with their `meta.wide`, and no
line is ever added. The same test draws each wide game within the budget, 40 draw calls and 60,000 triangles, then checks that the upright picture
is the same, call for call, after a time held flat.

### Fair play

A game must be the same on both sides of a table: same seed, same rows, same chances, whoever holds a phone or a tablet.

- `rules.ts` and `update` never know the shape. The seeds and the results already saved keep their meaning, with no new version of them.
- **In time**: what comes is seen as soon as on an upright phone. The number of rows, lines or waves ahead is that of the upright picture, from a nearer camera.
- **At the sides**: what is out of the upright picture is hidden by the scenery, a bank, a hedge or a wall. The wider part shows a place, never a warning.
- Each game says its own way in this page, and holds it with a test.

## Upright screens

Held upright, a phone gives a game less width than its box was drawn for and more height: the box is placed whole, scaled up, and
everything around it is lost — buttons of about 85 CSS px, the thing played on a quarter of the screen, empty bands above and below.
A game may instead declare that it takes the real shape of the upright stage, as `meta.wide` does for a flat screen.

1. `meta.upright = { width, height }` in a game asks for the usable stage below the bar of the page, on a screen that is not held flat.
   `placeUpright` in `src/shell/placeBoard.ts` lays it out: the box fills the whole width at `width` logical units, the message
   keeps its band of 58 px above it, and the height in units follows from what is left, down to the foot of the stage. The stage
   is already inside the margins and safe areas of the page, so the box respects them. In a lesson there is no message under the
   bar, and the box has the whole stage. The canvas covers the screen in 2D as in 3D, as with a wide box.
   `height` is the least logical height of the box: on a stage that leaves it less, the game keeps `meta.view` as before, and
   no upright shape is told to it (`uprightFor` in `placeBoard.ts` says so, for the page and for the tests alike). Choose it from
   the smallest screen that must take the upright stage: it must not pass what that stage leaves under the message band and the
   row of the view buttons, divided by its pixels per unit. On an iPad held upright (768 x 1024, a stage of 744 x 940 px with the
   bar of the page, about 393 units once the browser bars are taken off) at 360 units wide (`pixels` ≈ 2.07), the stage leaves
   about 400 units: `height: 360` takes the upright stage there, with buttons of 52 px, where 440 would give the game `meta.view`
   scaled up (about 1.78 px per unit, buttons over 160 px). On a phone of 320 x 568 the stage leaves about 455 units at its
   pixels, so 360 takes it there too. Go through `uprightFor` in tests, not `placeUpright`, at such a size: it is the only one
   that applies the least height.
2. The game is told with `fit(shape)`, before its first picture, at each change, and after each new round, exactly as for
   `meta.wide`. Turning the phone flat and back tells it the other shapes in turn; the round itself is untouched, since the shape
   is a matter of drawing and of touch. `shape.upright` is true and `shape.pixels` is the CSS pixels of one unit on this screen:
   a button whose height in units is its target in CSS pixels divided by `pixels` is that high everywhere. The buttons of a view
   are one row at the foot of the stage, never a column in the corner of an upright stage: their height is taken off the box,
   `shape.over.right` is 0, and nothing of the page lies over the field. A game with a panel, or played with two thumbs
   (`fingers: 2`), must not declare `meta.upright`: the shell never gives it there, and the test of the catalogue refuses it.
3. `field()` gives the real outline of what is played, as for a wide box: not the scenery, nor the buttons, and not a padded
   rectangle — the field that holds the play, tight to the board and its frame in 2D and to the sculpture with its panels
   in 3D. 3D scenery (table, carpet, sky) is not the field, but a 3D game must fill its box edge to edge all the same
   (point 4 below). The rule is either or: the outline takes the full width less 8 px on each side, or at least 60 % of the
   stage height — a square board cannot reach 60 % of a tall phone, being limited by the width. The empty bands over and
   under the field — between it and the plans and the buttons around it — are judged only when neither holds, and are then
   10 % of the stage height at most each. `src/shell/upright.test.ts` holds this rule for every game that declares
   `meta.upright`, in each view.
   Without the declaration, nothing changes: the game is never told a shape (a wide game, upright, is told `meta.view`), and
   the same test compares the real placement of the page (`placeGame` in `placeBoard.ts`, which `GameCanvas` lays out
   through) with `placeBoard`, `placeForHands` and `placeForPanel` called directly, for the whole catalogue, and draws
   each other game as a fresh one that was told nothing.
   The browser check (`expectBoardFits` in `e2e/driver.ts`, which computes the expected shape from `meta` and the stage
   and requires `data-shape` to agree, instead of trusting `data-shape` alone), the two-hands rounds (`e2e/hands.ts`,
   whose `chance` counts the row of the view buttons when the game has a view, as `open` does), the shared tutorial
   check (`checkTutorial` in `src/core/testing.ts`), the ergonomics debugger (`phoneScale` in `src/ergo/check.ts`, told
   the shape really given by `data-shape` on the stage) and the simulated full rounds (`e2e/simulate.ts`, which passes
   the row of the view buttons when the game has a view) all compare with that shape when `meta.upright` is set.
4. A 3D scene fills the whole screen, edge to edge, behind the plans and the buttons, as on the upright box: the camera area is
   the whole box, never the field, and only the framing follows the field — the eye is fitted (distance, and target so the
   field's middle is the picture's middle) so that what must be seen stays inside the field rectangle. The renderer then carries
   a whole scene on to the edges of the canvas. Touches are read through the same camera area (`project`, `pick`), so a finger
   lands where the scene is seen. A camera area cut down to the field would clip the table, the carpet and the sky at a hard
   rectangle instead.

5. For the authors of the board and grid families: `src/boards` (`placeOf` in `view.ts`) and `src/grids` (`layoutFor` in
   `layout.ts`) return their fixed upright layout unless `shape.wide` — told an upright shape (`wide: false`, with the
   width and height of the stage) they draw that fixed layout in the wrong box. Before a game of those families declares
   `meta.upright`, its layout must take an upright branch of its own from the shape (width, height and `pixels`, as the
   upright branch of `makeLayout` in `vu-d-en-haut` does: sizes in CSS pixels turned into units with `pixels`), and its
   own test must hold the measures above at upright sizes. Declaring `meta.upright` without that branch gives it the
   fixed layout, stretched to a box it was not drawn for.

### The rule, upright

- What is played takes either the full width less 8 px on each side, or at least 60 % of the stage height, on a phone of
  360 x 740 and more. The full width is met within 2 % of the stage width (about 7 px on a phone): the cells are rounded to
  whole units, and a 3D scene keeps a small margin when it is turned. The buttons take at most 20 %.
- A button is 48 to 56 CSS px high, never under 44. The field is the thing one looks at first.
- `field()` is the real outline of what is played, not a padded rectangle: the board with its frame in 2D, the sculpture
  with its panels in 3D. The empty bands over and under the field count only when neither arm of the rule holds, and are
  then 10 % of the stage height at most each.
- The buttons of the page are one row at the foot, their height taken off the box (`over.right` is 0). A game with a panel,
  or played with two thumbs, does not take the upright stage.
- `meta.upright.height` is the least logical height of the box; under it, the game keeps `meta.view` as before.
- On a screen too small for all of it, the 44 px floor wins: everything stays reachable, and the field gives way first.

### Vu d’en haut

Shares of the stage height, for the real outline — the board with its frame in 2D, the sculpture with its panels in 3D,
not the rectangle of the field that holds them (a square board cannot reach 60 % of a tall phone: at 412 x 892 it is
limited by the width, 370 px of 388 px across, less 8 px a side):

| Share of the stage height | 360 x 740 | 412 x 892 |
| --- | ---: | ---: |
| The board in 2D, before | 47.5 % | 44.6 % |
| The board in 2D, now | 48.4 % | 45.8 % |
| The sculpture in 3D, before | 42.3 % | 39.8 % |
| The sculpture in 3D, now | 47.4 % | 45.0 % |
| The buttons at the foot, before | 26.5 % | 24.8 % |
| The buttons at the foot, now | 7.9 % | 6.4 % |
| The buttons at the foot in Hard mode | 17.0 % | 13.9 % |

At 768 x 1024 (a tablet held upright, through `uprightFor` at its least height of 360) the height arm holds instead:
the board is 70.8 % and the sculpture 66.5 % of the stage height. At 320 x 568 the board and the sculpture keep
95.3 % and 93.3 % of the stage width, with buttons of 52 px (44 px at the least on a shorter stage).

- **3D**: the scene fills the screen edge to edge, behind the plans and the buttons: the camera area is the whole box, and the
  eye is fitted on what must be seen — plinth, both screens, tallest stack — inside the middle of the field, as large as the
  field allows. No part of the sculpture is under a button. The three plans and the count stand just above the field,
  readable, without covering it. Touches use the same camera area, so they land where the scene is seen.
- **Buttons**: one row at the foot, in the thumb's reach: Place / Remove as one switch, Undo, Hint, then Clear, smaller and
  apart, all on one line at 52 CSS px, their words at 12 CSS px or more at every size. Each half of the switch is at least
  44 CSS px wide on its own (Poser 45 px, Retirer 62 px at 320 x 568; the switch keeps 110 px at 360 and more), and Undo
  is 88 CSS px wide at 360 and more (71 px at 320), so its word fits with room; at 320 x 568 the margins and gaps alone shrink (6 and 4 px) to keep
  every word whole. The chosen half of the switch carries its word with at least 4 CSS px to spare inside its pill
  (the pill inset is half a unit; the words are fitted inside it). The titles of the three plans and their counts are
  12 CSS px or more at 360 x 740: the plans grow until their cells can hold them. The layer row under the field is reserved only when the layer buttons are shown — in 2D in Hard mode,
  and in 3D once the keyboard is used: by touch in 3D Hard there is no empty band, and the field takes the row instead.
- **2D**: the board is centred in the same field, as large as the width allows (its frame takes the width of the field),
  with the same buttons. On a short stage the plans, then the button height down to its 44 px floor, then the pads give
  way before the field does: on a stage of 336 x 344, and in a split screen, a 2D cell in CSS pixels is never smaller
  than on the old box scaled to that stage — and in the page those stages are under the least height of 360 logical
  units, so the old box is kept there exactly.
- **Field**: `field()` is the real outline of what is played: the board with its frame in 2D (8 units on each side, as
  drawn, centred in what is left and as large as the width allows, less 8 px a side), and in 3D the sculpture with its
  panels as the eye frames it (plinth, both screens, tallest stack), fitted to 99 % of the field width — not the
  padded rectangle of the field, and not the table, carpet or sky around it. The empty bands over and under the field
  are the gaps to the plans and to the buttons, 10 % of the stage height at most each where neither arm of the rule holds.
- **Fair play**: nothing moves by itself, and nothing comes. A round kept on the old box opens as it was; turning the phone
  flat and back keeps the round, and keeps the eye the player chose in 3D.

## Recipe for a board game

What the cube has taught, for a square of the catalogue. `src/games/cube/layout.ts` and its `wide.test.ts` are the example.

1. `meta.wide = { height: VIEW.height }`: the units stay those of the upright box. One function gives every place from the shape; the upright branch is not touched.
2. Board first: all the height, in the middle, less the narrowest column that holds a word and a button, about 105 units on a tablet. A square board then has 55 % of a 16:9 stage.
3. Left column, from two thirds of `over.left` down: what is said. Right column, from the foot up: what is touched. The clock or the score goes over the buttons.
4. Set `written` and draw every message in the column, that of the keys too: the message of the page is 240 px wide, and lies over the board as soon as a column is narrower.
5. A phone on its side has `over.left` above 35 % of the height: there 44 px are 78 units, and letters are larger too.
6. Letters: the largest size whose lines hold in the column, for the longest sentence of both languages. Wrap a title, never squeeze it.
7. `field()` is the board, or all the place that its pieces take when they move. No button and no panel inside: test it with the outline itself.
8. A tutorial needs `target3d`, in 2D too: its rectangles are those of the upright box.
9. Before the change, copy the game aside and compare its upright calls with the new ones, through a time held flat.

## Games

### Poudre d’escampette

The scene, and the snow in the view from above, have the whole screen. The snow where one can ski takes 45 % of it or more in each view: `field()` is its outline, up to 34 m on each side of the line of the run.

- **Fair play**: the angle from top to bottom is the same upright and flat but for what the width needs; the haze hides the slope at the same distance. The rules never know the shape.
- **The station**: the card and the button are at the right, the skier stands at the left of them. The box is 340 high, about the pixels of a phone held flat:
  there the button is 50 px and the notes are 12. A tablet has more pixels for a unit, so its signs are smaller in units (`layoutOf` in `hud.ts`).

### Petit Saut

| Share of the stage, in percent | 1280 x 800 | 1280 x 720 | 1024 x 768 |
| --- | ---: | ---: | ---: |
| Before, the whole box with its buttons | 38.0 | 33.8 | 45.6 |
| Now in 3D, the path alone | 61.4 | 55.1 | 62.0 |
| Now in 2D, the path alone | 53.0 | 47.5 | 63.8 |

- **3D**: the scene fills the screen. `wideSight` in `sight.ts` chooses the lowest camera, so the nearest one, that shows as many rows ahead as upright, 14.2, with
  two rows behind the hero and room for the buttons at the sides. A column under the hero is 84 px wide at 1280 x 800, for 51 before.
- **2D**: the path has the full height with its nine columns, and the land goes on at both sides.
- **Buttons**: two at each side, under the thumbs: left and back, forward and right. A tap anywhere else goes ahead, as before. The choice of the hero and the counter are under
  the buttons of the page.
- **The camp** keeps its layout, larger, and its scenery goes to the edges.
- **Fair play**: the rows ahead are those of the upright picture, and the mist lies on the same rows. Carts and logs come out of openings in the bank, 5.05 m from the
  middle of the path. An upright phone shows 4.68 m of the row of the hero, and up to 0.36 m more on the side where it stands.
  The full screen of the lively pace is nearer, 3.34 m, but follows the hero from side to side: beside the last column it shows more than the calm pace, and the fastest cart is seen
  0.6 s before it arrives, or more, from every column. `full.test.ts` holds it.
  In 2D the land begins right at the last column, where the upright picture ends. `wide.test.ts` in the game holds both, and plays the same round upright and flat, step by step.
- **Slow devices**: the scenery at the sides follows the level of quality, and the path never does. All of it at `high`, one thing out of two at `medium`, only what stands
  along the path at `low` and `plain`: about 44,000, 34,000 and 29,000 triangles in the garden, for 26,000 before. A row that has been seen keeps its scenery when the level goes
  down during a round. The scene then has fewer pixels, under texts that keep all of theirs: `ScaledRenderer`, [3D_GAMES.md](3D_GAMES.md).

Pixels shaded for each pixel of the canvas at 1280 x 800, counted in the garden by `fillOf`: opaque shapes, translucent ones, and the backdrop. The last column is multiplied by the
share of the pixels that the scene has at the first step of the level. `cost.test.ts` in the game holds it for all the worlds.

| Level | Upright box, before | Wide box, first version | Wide box now | With the pixels of the step |
| --- | ---: | ---: | ---: | ---: |
| high | 1.97 | 3.70 | 2.74 | 1.42 |
| medium | 1.97 | 3.59 | 2.61 | 1.35 |
| low | 1.97 | 3.56 | 2.56 | 1.33 |
| plain | 1.97 | 3.56 | 2.56 | 0.77 |

The ground was drawn first, then the land and the things over it. Each row is now drawn from its top down, which gives the same picture.

Milliseconds of a frame at 1280 x 800, in a browser that draws without a graphics card, on a busy computer. The levels stay where they are asked for, the versions take turns in the same
browser, with the same seed, and each number is the tenth percentile of 70 frames.

| Level | Upright box, before | Wide box, first version | 0.8 of the pixels, 0.62 at `plain` | The same, canvas with one sample |
| --- | ---: | ---: | ---: | ---: |
| high | 122.5 | 195.8 | 142.3 | 144.9 |
| medium | 120.4 | 183.2 | 135.6 | 122.2 |
| low | 98.1 | 132.0 | 98.9 | 90.9 |
| plain | 15.4 | 21.8 | 22.4 | 16.6 |

So the canvas has one sample since then, and the steps have fewer pixels than in this table: 0.72, then 0.55 at `plain`. The times of these last steps are `unverified`, and so are
those of a tablet with a graphics card.

### Pinball

It keeps its upright box, and its line in the list of `wide.test.ts`: that test measures the box, and its 2D view is a tall table that takes 26 % of a screen of 16:9, whatever
the camera is. In 3D it already had the whole screen, and there it has a camera of its own, low behind the flippers: the table takes 45.6 % of 1280 x 800, 40.9 % of 1280 x 720 and
47.4 % of 1024 x 768, where it took 31.5, 28.3 and 37.8 %. `src/games/flipper/room.test.ts` holds these shares; section 3.2 of `docs/PINBALL.md` says how it was chosen.

### Escape games

| Share of the stage, in percent | 1280 x 800 | 1280 x 720 | 1024 x 768 |
| --- | ---: | ---: | ---: |
| The part of the picture where things are touched | 52.2 | 58.2 | 51.0 |

- **The picture fills the screen**: `frameIn` in `src/narrative/picture.ts` makes it as large as it can be with all that is touched in sight, and the drawing goes on up to
  the edges. The field is `SAFE`, where every step lies; `Framed` keeps the units of the drawings.
- **At the sides**: the place and the clock under the pause, the things, the notebook and the help in the corner at the lower right, the text at the lower left.
- **Fair play**: a player alone, and nothing to see at the edges that the text does not say.

### Patiences

La pyramide de treize, by `src/patience/table.ts`. The table has all the height, in the middle, and its columns go apart by a quarter at the most. The buttons stand at the lower corners. The place of the game goes on up to the edges.

- **Phone on its side**: buttons have 44 px and words 12 px from 568 x 320 on, whatever the scale. Where the buttons of the view take the whole height at the right, the hint stands over the
  undo button, at the left. The button that ends a round takes the place of the hint. `src/patience/testing/family.ts` holds it for each game, in a round and in a lesson.
- **Fair play**: nothing moves by itself but the cat, and nothing comes.

### Solitaire

`planOf` in `src/games/solitaire/layout.ts`: the table has all the height, 396 units, with the buttons at the lower corners. It has its own engine, and asks for the narrow message of the patiences.

- **3D**: the scene fills the screen, without the arc under the tray, which has no room there. The tray is longer than in 2D, and a long column is pressed a little more.
- **Phone on its side**: each column has 44 px. Where the screen is 360 px high or less (568x320, 640x360, 740x360), the hint stands over the undo button; from 375 px it has its own corner. The rule keeps 7 px of margin on each side. There, the last column stops above the button of the view. The hidden cards are
  pressed first, and each shown card keeps its rank and its suit whole: of the longest columns, six hidden cards and a run of twelve or of thirteen, only the foot of the last card goes under that button.
  A run in hand opens again.
- The button that ends a round takes the place of the hint, for the keys too. Upright, it stays between the two others.
- `wide.test.ts` in the game holds the places at seven sizes, and wins a round in each view while the screen turns.
- **Fair play**: nothing moves by itself, and nothing comes.

### Logic grids

Le code des coquillages, Les bassins, Les toits en vue, Tableau caché and Un chat par jardin, by `src/grids/layout.ts`. The grid has all the height, in the middle, with the brushes at its left and the buttons at its right.

- **Phone on its side**: the buttons of the view take the whole height at the right, 100 px wide. So all that is touched is at the left, in three or four rows under the capsule, and the grid
  stands between the two. Buttons have 44 px and letters 12 px from 568 x 320 on; `src/grids/family.ts` holds it for each game, in a round and in a lesson, with each number of brushes that it has.
- **More than two brushes**: three in a row, up to seven. The seventh stands beside the hint, and the arrow that takes a move back is then without its word.
- **Fair play**: nothing moves by itself, and nothing comes.

### Quart de tour

| Share of the stage, in percent | 1280 x 800 | 1280 x 720 | 1024 x 768 |
| --- | ---: | ---: | ---: |
| Upright box, with its buttons and texts | 39.5 | 35.1 | 47.4 |
| Now in 3D, the place of the cube while it turns | 50.8 | 45.5 | 46.7 |
| In 3D, the cube at rest alone | 33.0 | 29.6 | 30.3 |
| Now in 2D, around the six faces laid open | 46.6 | 47.2 | 46.1 |

- **3D**: `field` is the outline of all that the layers go through when they turn. A solid seen from a corner does not fill a square: at rest, with all the height of 1280 x 720, it
  could not have 45 %. The camera leaves room for these turns up to the edge of the stage, and nothing is ever drawn there.
- **2D**: `field` goes around the cross of the six faces. The four hollows count, because a finger that slides there turns the whole cube. A tile is 72 px wide at 1280 x 800, for 38 in the
  upright box. The buttons are in the hollow under the back face, and the front face is as near the middle of the screen as they allow.
- **Columns**: the message and the small drawing of the six faces at the left; the clock, then the buttons or the twelve turns at the right. With the twelve turns, the three buttons
  go under the message. The flat view keeps the clock at the left, over the message.
- **Phone on its side**: the same columns, with larger keys and letters. With the twelve turns, the button of the help is over them, and the letters of the longest help are small, 9 to 11 px.
- **Fair play**: nothing moves by itself, and nothing comes. The small drawing shows the faces that a phone shows by turning the whole cube, which is not counted as a turn.

### Labyrinthe de lucioles

| Share of the stage, in percent | 1280 x 800 | 1280 x 720 | 1024 x 768 |
| --- | ---: | ---: | ---: |
| Before, the whole box with its buttons | 38.0 | 33.8 | 45.6 |
| Now in 3D, the garden alone, at "Facile" | 53.9 | 51.8 | 51.3 |
| Now in 2D, the garden alone, at "Facile" | 53.1 | 47.7 | 64.0 |

- **One column at the left**: the pieces of the page, the wave and the lives, then the four arrows in a cross under one thumb. On a phone held flat the lives are at the right.
  A swipe anywhere still turns.
- **The garden** has all the height of the rest. In 3D, `gardenCamera` takes the height of the eye, from 42 to 62 degrees, that shows it the largest. In 2D a cell is up to 1.2 times
  as wide as high, as it looks in 3D.
- **Fair play**: the whole garden is seen on every screen, so nobody sees more. `wide.test.ts` in the game plays the same round upright and turned, step by step, and
  keeps the garden clear of the page, of the arrows and of the lives, on three tablets and a phone.

## The family of board games

Every game of `src/boards/` ([BOARD_FAMILY.md](BOARD_FAMILY.md)) has the wide box without a line of its own: `placeOf` in `view.ts` says where everything is.

- **2D**: the board has the full height. **3D**: the eye is as high as on a phone, and the board goes from the top of the stage to the arc under it.
- **At the left**, under the message of the page: the two plates, then "Annuler" and "Indice", one above the other. **At the right**, the buttons of the page.
- **A phone held flat**: the buttons keep 44 px and the letters 12 px from 568 x 320 on; each plate then has one line, since the capsule of the page has the names.
  The capsule, the message and the paper are no wider than what the board leaves at its left, `--g-aside` in theme/round.css: `src/boards/flat.test.ts`.
- What is measured is the board with its frame, from the first seat.

Seven of them take the upright stage (`meta.upright = { width: 360, height: 504 }`, the shared branch in `stagePlace` in
`src/boards/view.ts`): pris-en-sandwich, la-percee, le-roi-s-echappe, renard, moulin, mare and le-morpion-gigogne; the others keep the box above.
The board takes the width less 4 px a side (its frame is inside the outline), centred between the plates and the buttons; the plates (name and pieces left) are
84 px high at most and split over and under the board when the height leaves a wide band empty on each side, side by side over it
otherwise. In 3D the table and its surroundings fill the box edge to edge and the eye frames the board at the full width, centred
in the scene; the line of help stands under the board. On a tall box (412 x 892, 360 x 740) the width is full, so the height comes
from the angle: the eye is steep there, 72 degrees with near-parallel lines (convergence 0.99, keeping the player's turn). Buttons
are one row at the foot, 52 px, never larger. Under the least height of 504 units the old box is kept exactly, and the wide box
is untouched: at 320 x 568 and 768 x 1024 the upright stage gave the board less height than the old box, so those screens keep it.
`src/boards/upright.test.ts` holds the measures and the touches at 412 x 892, 360 x 740, 320 x 568 and 768 x 1024, and a sweep of
twenty usual sizes against the old box: no size loses more than one point of height in either view, the two tall phones keep
their gain, at least 47 % of the height in 2D there, and no band between the plates, the field and the buttons over 10 % of the
stage height where the stage is taken.

Shares of the stage height, board with its frame in 2D and sculpture in 3D — old box, first upright stage, now: at 412 x 892,
47.5 %, 46.0 %, 47.0 % in 2D and 37.1 %, 35.5 %, 44.5 % in 3D, 97.9 % wide in both views now, with no band of the stage left outside
the box. At 360 x 740: 50.7 %, 48.2 %, 50.0 % in 2D and 39.5 %, 37.6 %, 47.3 % in 3D, 97.6 % wide in both. At 320 x 568 the old
box is kept: 60.5 %, 58.4 %, 60.5 % in 2D and 47.2 %, 45.3 %, 47.2 % in 3D, 98.9 % and 100 % wide now. At 768 x 1024 the old box
is kept too: 73.1 %, 64.6 %, 73.1 % in 2D and 57.1 %, 59.8 %, 57.1 % in 3D, 92.4 % and 93.4 % wide now. The largest band between
the plates, the board and the buttons on the upright stage is at most 9.2 % of the stage height (in 3D at 360 x 740, under the board to
the buttons, where the table and the arc show); in 2D it is at most 6.4 % (the table or the ground of the game shows there).

### Écho

The stones keep their clockwise order in two rows. On a wide screen the buttons move to the right and the pool starts below the capsule. Both views use the same positions for the stone signs and for touches. The beat clock and the length of the call stay the same at every width.

### Pluie de touches

The highway uses the middle 59% of a flat stage. The tune, progress and feedback are to its left, below the shell controls. The strike line and keys stay at the foot of the stage. Both orientations show the same 2.15 seconds before each note reaches the strike line.

### Cordes d’ambre

The six guitar strings use the same 59%-wide highway and the same 2.15-second approach in either orientation. The sustain tail ends at the same time at both sizes, and only its visible length changes with the height of the track.
