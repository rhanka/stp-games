# Wide screens

A tablet held flat has a stage of 16:9 or 4:3. The logical box of nearly every game is shaped like an upright phone, about 360 x 528, and is
placed whole on the stage: on a flat screen it is a band in the middle, with a third of the picture. This page holds the measures, and what is done about it.

## Measures

Share of the stage given to the box of the game, in percent, on a tablet held flat, at version 0.24.4 (`6105610`). The stage is what the bar and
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
| `course` | 38.9 | 34.5 | 46.6 |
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
   capsule under it, then the message at the left; the help and the buttons of the view at the right. The stage gains the 60 px of the bar. In a lesson the
   bar stays above, with its sentence.
2. The game is told with `fit(shape)`, before its first picture, at each change, and after each new round. `shape.over` says how far
   down the pieces of the page go in the two corners, in logical units: no button of the game goes there. A finger is given in the same box.
3. `field()` gives the outline of what is played, which the test of the floor measures. It is not the scenery, nor the buttons.
4. A drawing made for the upright box, such as a page of choices, can stay as it is in the middle of the wide one: `Framed` in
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

## Games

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
  In 2D the land begins right at the last column, where the upright picture ends. `wide.test.ts` in the game holds both, and plays the same round upright and flat, step by step.
- **Slow devices**: the scenery at the sides follows the level of quality, and the path never does. All of it at `high`, one thing out of two at `medium`, only what stands
  along the path at `low` and `plain`: about 44,000, 34,000 and 29,000 triangles in the garden, for 26,000 before.

Milliseconds of a frame at 1280 x 800, in a browser that draws without a graphics card, on a busy computer. Before and after in turn, four times each; each time is the
tenth percentile of 50 frames, and the table gives the middle one. Two times of the former version in 3D, above 90 ms, are left out.

| | Before | Now |
| --- | ---: | ---: |
| 2D | 17.8 | 19.6 |
| 3D, all levels | 18.4 | 24.5 |

The canvas has as many pixels as before in 3D, 1327 x 829, but the two empty bands cost nothing and the land does. The levels take triangles away, and that does not show in
these times: the pixels are what costs there. On a tablet with a graphics card the times are unknown.
