# Card patiences

The engine of the family is in `src/patience/`. Two games use it: `pyramide-de-treize`, by pairs, and `quatre-cases-libres`, with columns, cells and families. Solitaire came before it and keeps its own rules and its own table, with the suits, the figures and the letters of `figures.ts` and `letters.ts`.

## What the engine does

| Part | File |
| --- | --- |
| Cards, positions and moves as short texts, legal moves | `cards.ts`, `rules.ts` |
| Search of a way to the end: the proof of each deal, and the hint | `search.ts` |
| Round, touch, drag, keys, undo, hint, end by itself, kept round | `game.ts` |
| Places of the piles, upright and flat | `table.ts` |
| Cards and marks in both views | `face.ts`, `view.ts`, `face3d.ts`, `view3d.ts` |
| Words that every patience shares | `texts.ts` |
| Tests that every patience passes, and the measures of a deal | `testing/` |
| The scripted round in the browser, by the hints | `play.ts` |

## A new game

1. `rules.ts`: `deal`, `takes`, `accepts`, `isWon`, and what the search needs, `estimate` and `key`. No DOM and no GL.
2. `index.ts`: the place of each pile, with a `mark` that says what it is for while it is empty, and the seeds of three levels. The way from each seed to the next is written in base 36. `testing/measure.ts` gives the numbers of a deal.
3. `view.ts` and `view3d.ts`: the place around the cards. `look` has the colours of the cloth, of its lines and of the back of the cards, with `ground2d`; `setting` has the light,
   what never moves (`still`) and what moves a little (`moving`). Each patience has a place of its own, and one thing that lives there.
4. `texts.ts`, `box.ts`, `look.ts`, `checks.json`, and `play.e2e.ts` with `hintedRound`.
5. `index.test.ts` with `checkPatience`, then the name of the game in `src/shell/gameWords.test.ts`, `src/shell/reading3d.test.ts` and `e2e/hands.unit.ts`.

## Rules of the family

- Seven columns at the most. On every phone each one is 44 CSS px wide in both views: `planOf` and `fill` move the columns apart for it. Eight columns would have 40 px at 320 px.
- A covered card shows its rank and its suit, 12 CSS px at the least. `column` can say which cards follow each other: past that limit, only the inside of a run is pressed together.
- A pile of a family is `home`: its cards stay, and the next pile may cover a part of it.
- Every deal has a proof of its end. Somebody who plays without a thought wins one round in three at the most.
- When no way is left, the game says so and shows how to stop. Undo goes back to the start.
- A round that is left can be resumed: it is kept as its deal and its moves, so undo still goes back to the start.
  A point ends its text: without it, or with a move that cannot be read, the round goes on a little earlier and says so. A deal that cannot be read gives a new one, kept at once, and says so once.
- In the catalogue, a patience has its own box and its own place. Its categories say what one thinks of there: the pyramid is with the cards and the sums, not on the shelf of Solitaire's other category.
