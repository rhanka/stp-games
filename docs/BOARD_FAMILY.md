# The family of board games

Games for two on squares, holes and points share one engine, `src/boards/`. A game of the family is a description: its board, its pieces, its rules and
its texts. Everything else is common: the round, the computer and its three levels, two players on one device, the hint, taking moves back, the tutorial, both
views, touch and keyboard, both languages. The first one is Le moulin. Échecs, Grand damier, Reversi and Aligne 4 are older and keep their own code.

## Files

| File | Holds |
| --- | --- |
| `types.ts` | what a game says of itself: `BoardGame`, `Position`, `Step`, `End` |
| `search.ts` | the computer: alpha-beta, stopped and resumed, the same game for the same seed |
| `game.ts` | one round, for every game |
| `view.ts`, `view3d.ts` | both views: plates, buttons, marks, slab, camera |
| `pieces.ts` | the disc of wood and the stone, and how the two sides are told apart |
| `texts.ts` | the common sentences and the names of the options |
| `module.ts` | makes the `GameModule` |
| `testing.ts` | rounds between two levels, and what is wrong in a set of rules |

It is built on the shared layer of board games, `src/gl3d/board/` ([CORE_API.md](CORE_API.md#board-games-in-3d)): camera, playback of the pieces, marks, sounds, table.

## A new game

In `src/games/<id>/`: `rules.ts`, `texts.ts`, `view.ts`, `view3d.ts`, `family.ts` (exports `board`), `index.ts` (three lines), `box.ts`, `look.ts`. `src/games/moulin/` is the example.

- **Moves are numbers**, and a `Position` changes in place: `play`, `undo`. The likely moves come first in `moves()`: the search is then faster. With too many of them, `likely()`
  gives the few that are worth a look. `opening()` is what the computer knows by heart.
- **`steps(move)`** says what the player touches, in order: `place`, `lift`, `land`, `take`, `swap`. The common round does the rest: it shows where to go, moves the
  pieces, and takes back. What the rules change beyond these gestures is found by comparing the boards. No move may be the beginning of another.
- **Side 0 starts** and has the dark pieces. The colour is never alone: a point on the dark ones, a diamond on the light ones.
- **`value()`** stays far below `WIN`. With `key()`, a position met twice is looked at once.
- **Levels**: `depth` and `nodes` give the strength, `slip` is the chance of a move at random and `spread` lets moves of nearly the same value be played. Easy must lose to
  `enfant`, a guess of a child of six: it sees what its move does at once, and overlooks one thing in four. Then measure:
  `MATCH=<id> ROUNDS=60 npx vitest run --reporter=verbose src/boards/levels.test.ts`.
- **Starting and going on**: the player and the computer start in turn, by `progress`; a round that is left goes on by `saves`, the text that `replay` reads. Both are common. A text that cannot be read to its end
  starts the round anew, or at its last move that can be read, and says so until the first gesture.
- **Small cells**: `guides` draws a line through the place of the piece in hand, for a finger hides it.
- **A place of its own**: `ground` draws what is around the board in both views, and is told how long ago a piece was taken. Without it, the board is on the table of the living room.
- **Tests**: `src/boards/*.test.ts` run on every game of the family. The game tests its own rules. `play.e2e.ts` gives `roundOfTwo` the moves of a short round;
  `SHORT=<id> npx vitest run --reporter=verbose src/boards/short.test.ts` finds one.
- **A screen held flat** costs nothing more: [WIDE_SCREENS.md](WIDE_SCREENS.md#the-family-of-board-games).

## Levels, measured

Share won by the first of the two, a draw for one half. Each starts half of the rounds. A round is counted in moves of both sides.

| Game | child / easy | child / medium | medium / easy | hard / medium | Middle round | Side that starts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Le moulin | 62 | 26 | 89 | 100 | 53 | 65 |

"Middle round" and "Side that starts", the share of the side that starts, are those of the hard level against itself, over 40 rounds. The others come from 40, 100, 200 and 10 rounds.
In Le moulin the easy level overlooks half of what it sees and nothing of the answer; the medium one sees the answer, so it closes the lines of the other side, and overlooks
three things in ten; the hard one looks up to 14 moves ahead and overlooks nothing. The step from medium to hard is wide. The child is a guess, not a child who was observed.
