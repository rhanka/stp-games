# The ladder of chess

The computer of Échecs has ten rungs, in `STRENGTHS` of `src/games/echecs/search.ts`. A rung is four numbers: how many moves ahead it looks, whether it follows an
exchange to its end, how badly it judges each move, and how often it does not look at the reply. The budget is counted in positions, not in time: the
same seed and the same moves always give the same game, on every device, and no rung thinks longer than the strongest level did before.

Rungs 1, 7 and 10 are the levels Facile, Moyen and Difficile of the earlier releases, unchanged. `EARLIER_LEVELS` gives them to an older choice.

## Measured

Each game starts with four moves drawn at random, and each start is played with both colours. A draw counts for half. The margin covers 95 % of the cases.

| Rung | Against | Games | Won | Drawn | Lost | Points |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | 1 | 371 | 243 | 59 | 69 | 73.5 % ± 4.0 |
| 3 | 2 | 371 | 250 | 50 | 71 | 74.1 % ± 4.0 |
| 4 | 3 | 371 | 248 | 43 | 80 | 72.6 % ± 4.2 |
| 5 | 4 | 371 | 218 | 77 | 76 | 69.1 % ± 4.1 |
| 6 | 5 | 370 | 265 | 41 | 64 | 77.2 % ± 3.9 |
| 7 | 6 | 370 | 260 | 34 | 76 | 74.9 % ± 4.1 |
| 8 | 7 | 157 | 114 | 14 | 29 | 77.1 % ± 6.1 |
| 9 | 8 | 155 | 113 | 14 | 28 | 77.4 % ± 6.1 |
| 10 | 9 | 147 | 100 | 16 | 31 | 73.5 % ± 6.6 |

Before, Moyen won 200 games out of 200 against Facile, and Difficile 196 against Moyen.

The steps are nearly equal, and a little higher than the 60 to 70 % first aimed at: the distance between the old Facile and the old Difficile is too great for nine
smaller steps. Thirteen rungs would give about 69 %; ten rungs at 70 % would need to leave out one end.

These figures compare the computer with itself. They say nothing of a rating, nor of the strength of a person.

## Measure again

After any change of the search, one pair at a time:

```sh
LADDER="10 9" SECONDS=50 FROM=0 nice -n 15 npx vitest run --reporter=verbose src/games/echecs/ladder.test.ts
```

`FROM` is the number of the first game: give the next one to go on. The first seeds are 1000 for the starts and 5000 for the rungs. Without `LADDER`, the test plays 60 games
between each pair of the lower half, with fixed seeds, in a few seconds. Rungs 6 to 10 are too slow for that: the suite only checks that their first answers on four positions
have not changed, and their strength is measured by hand.
