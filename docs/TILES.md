# Games of tiles

The engine of the family "Sliding, pushing and tipping": levels one after the other on a small board of tiles, no clock, no chance. It is in `src/tiles/`; the
games that use it are `caisses-au-quai`, `sur-la-glace`, `bloc-qui-roule` and `dernier-pion`. A game gives its rules, its levels, its texts and its two views. The engine does the rest.

## What the engine does

| Part | File |
| --- | --- |
| Board and position as short texts, search of the shortest answer, proof that there is none | `rules.ts` |
| Measures of a level: length, false ways, choices, forced moves, what a player by chance wins | `measure.ts` |
| Making and choosing the levels, never in the page | `make.ts`, `scripts/levels.mjs` |
| Round, undo, hint, stars, map, level of the day, keyboard, saved game | `game.ts`, `store.ts` |
| Boxes held upright and flat, tiles on the screen in 2D and 3D | `layout.ts`, `eye.ts` |
| The place around the board in 3D: light of the day and of the night, things that move away from a larger board, fewer of them on a slow phone | `around.ts` |
| Small numbers for the views: `hash`, `ease`, how far a flat view goes beyond its box | `numbers.ts` |
| Head, buttons, arrow of the hint, end of a level, map | `ui.ts`, `texts.ts` |
| Tests played on every game of the list `GAMES` | `tiles.test.ts` |
| The scripted round of a game: its first three levels, by the hints | `fullRound.ts` |

## Rules of play, the same everywhere

- A round is three levels. The path has four chapters of fifteen. A level opens when one of the three before it is done: nobody stays behind one level.
- A move is what costs the player something: a push, a roll, a slide. Walking is free.
- Three stars for the shortest answer, two for 1.4 times as much and one move more, one for any answer. Two at the most after a hint.
- Undo goes back as far as the start. No level is ever lost for good: when the search proves that the position has no answer, the game says so and shows Undo.
- The first tap on Hint shows the move, the second one plays it. The answer is worked out from the position as it is, 60 positions at each step of the clock, so that the picture of a slow tablet does not stop.
- After each move, the status says how many there are; a hint says its way and where it begins; where the keys choose a tile, the status says what is on it
  (`nameOf`). The scene shows all but the hint already: `written` keeps them for the screen readers.
- The level of the day is the same for everybody. Its list turns after sixty days, with the boards turned another way.
- Each stage of three levels gives a small thing on the map, drawn by the game (`reward`).

## A new game

1. `rules.ts`: a function from a board to `Rules`. A position is a text of a few letters. Give `key` when two positions are worth the same, and `isLost` when a
   quick test is sure. A position count above 7,000 is too much: the hint would take more than two seconds.
2. `make.ts`: `makers`, from the easiest to the hardest, and `taught`, the first ten boards, made by hand, one idea each.
   `parts`, when a chapter is about one kind of tile: how many levels, from which share of the hardness to which one, and which boards.
3. `npm run levels -- <id> 300 8` makes a pool in `.h2a/levels/` (300 seconds, 8 workers); `npm run levels -- <id> write` chooses the levels in it. Boards are made
   here and nowhere else: none is copied from a known set.
4. `texts.ts`, `view3d.ts` and `view2d.ts` (`draw3d`, `ground2d`, `draw2d`; `e2e/` finds the 3D view by the name of its file), `box.ts` (its function goes in `cover.box`; the build leaves the file out of the page), then `index.ts` with `createTileGame` and an exported `rulesOf`.
5. `play.e2e.ts` with `playByHints`, `checks.json`, and the name of the game in `GAMES` of `tiles.test.ts`.
6. One line in each shared list: music and band (`look.ts` of the game), size (`docs/LOADING.md`).

A view must draw a position between two others (`from`, `to`, `t`) without any memory of its own, stay still under reduced motion, and show what is done by a
shape as well as by a colour.

Where one thing is chosen among others, as a peg, the game sets `cursor`: the arrow keys go from tile to tile, `swipe` receives the tile where the finger began,
and `follow` says which thing stays chosen after a move. A move may have several steps; only the first one is counted then.

The place is a list of things in a file of the game (`harbour.ts`, `village.ts`, `allotment.ts`, `tea.ts`), the nearest or most telling first: a slow phone draws only the
first ones, and nothing that only decorates moves there. `drawDot` is a ball of few triangles, for what is small.

In 2D, `ground2d` draws the same place seen from above. `meta.around` gives it the whole screen of an upright phone, where a 2D canvas is otherwise as large as
the box. The smaller the phone, the less it shows above and below the box, and the pieces of the page lie over it. What must be seen on every phone stands beside the head, in the two upper corners of the box. On a flat screen `roomsOf` gives the free places at the sides of
the board. A crate or a barrel of the place stays more than one square away from the board: `tiles.test.ts` holds it in 2D.

`reading.test.ts` measures what a player must tell apart in the light of the place, by day and in the evening; a new game gives its pairs there, and its name in
`ROOMS` of `src/shell/reading3d.test.ts`.

## Shape of a board

A phone held flat has few pixels for the 540 units of a wide box: `layoutOf` is then `low`, with larger buttons and letters (44 and 12 CSS px), and the board beside
the capsule of the page.

Held flat, the board takes at least 45 % of the stage in each view ([WIDE_SCREENS.md](WIDE_SCREENS.md)): the choice of the levels turns the boards that are wider
than high, and leaves out those whose width is less than 0.845 of the height, edge included. The tests check every level of the path on three screens.
