# Card patiences

The engine of the family is in `src/patience/`. Three games use it: `pyramide-de-treize`, by pairs, `quatre-cases-libres`, with columns, cells and families, and `les-collines`, by rows of neighbours. Solitaire came before it and keeps its own rules and its own table, with the suits, the figures and the letters of `figures.ts` and `letters.ts`.

## What the engine does

| Part | File |
| --- | --- |
| Cards, positions and moves as short texts, legal moves | `cards.ts`, `rules.ts` |
| Search of a way to the end: the proof of each deal, and the hint | `search.ts` |
| Round, touch, drag, keys, undo, hint, end by itself, kept round | `game.ts` |
| Places of the piles, upright and flat | `table.ts` |
| Cards and marks in both views | `face.ts`, `view.ts`, `face3d.ts`, `view3d.ts` |
| The look for grown-ups: names of its colours, faces, cards, table | `salon.ts`, `realFaces.ts`, `realCards3d.ts`, `lampe.ts` |
| Words that every patience shares | `texts.ts` |
| Tests that every patience passes, and the measures of a deal | `testing/` |
| The scripted round in the browser, by the hints | `play.ts` |

## A new game

1. `rules.ts`: `deal`, `takes`, `accepts`, `isWon`, and what the search needs, `estimate` and `key`. No DOM and no GL.
2. `index.ts`: the place of each pile, with a `mark` that says what it is for while it is empty, and the seeds of three levels. The way from each seed to the next is written in base 36. `testing/measure.ts` gives the numbers of a deal.
3. `view.ts` and `view3d.ts`: the place around the cards. `look` has the colours of the cloth, of its lines and of the back of the cards, with `ground2d`; `setting` has the light,
   what never moves (`still`), what moves a little (`moving`) and what is written over the scene (`over`, in every look). Each patience has a place of its own, and one thing that lives there.
4. `texts.ts`, `box.ts`, `look.ts`, `checks.json`, and `play.e2e.ts` with `hintedRound`.
5. `index.test.ts` with `checkPatience`, then the name of the game in `src/shell/gameWords.test.ts`, `src/shell/reading3d.test.ts` and `e2e/hands.unit.ts`.

## The look for grown-ups

"Baize and lamp" is one table for all: linen cards on green baize, under a lamp. It is proposed first at 15 and over. A game asks for it in two steps.

1. `parts/lampe.ts`: `lampeOf(id)`: what each place shows on the cloth while it is empty comes from the places of the game. A second word names the place that is a slab of slate, in a game whose places show their marks. The build puts the look in a file apart, loaded only for this choice, and shared by the games that have it.
2. `decor` in `index.ts`: the name of the first look. `real` in the texts, for a sentence that names a thing of the first table. The test gives the look to `checkPatience`, which plays and measures it as the first one.

The places, the touches and the rules are those of the game. The cards are 70 units long in place of 66, thinner, and they have marks of their own: one line of brass around the cards that are meant, two white lines around a place that can take them.

## Rules of the family

- Seven columns at the most. On every phone each one is 44 CSS px wide in both views: `planOf` and `fill` move the columns apart for it. Eight columns would have 40 px at 320 px.
- A covered card shows its rank and its suit, on 12 CSS px at the least, with one exception. `column` can say which cards follow each other: when a column is too long, the cards inside a run
  are pressed together, for the first and the last one tell them. They may then have less than 12 px, down to 9 px in 2D and 6 px in 3D on a phone of 568 x 320, for the longest column of `quatre-cases-libres`, 20 cards.
  The first and the last card of a run, and every card out of a run, keep their 12 px. A rank is never cut: its signs get smaller with the strip, and under 12 px only the edge of the card is drawn.
  The card inside a run that is next to its first one shows least, some 2 px in 3D: the arrows go up and down a run card after card, and reach each of them.
- A pile of a family is `home`: its cards stay. A card that is home is whole over the empty places; the card of the next family may cover its right edge, and it then shows its rank and one large suit at the left.
  A touch on it says which card it is, and nothing shakes.
- Every deal has a proof of its end. Somebody who plays without a thought wins one round in three at the most.
- With `rows`, cards played one after the other are heard as notes that go up, and the drawing reads how many there are in `scene.row`. The end of a row makes no sound of its own.
- When no way is left, the game says so and shows how to stop. Undo goes back to the start.
- A round that is left can be resumed: it is kept as its deal and its moves, so undo still goes back to the start.
  A point ends its text: without it, or with a move that cannot be read, the round goes on a little earlier and says so. A deal that cannot be read gives a new one, kept at once, and says so once.
- In the catalogue, a patience has its own box and its own place. Its categories say what one thinks of there: the pyramid is with the cards and the sums, not on the shelf of Solitaire's other category.
