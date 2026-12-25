# Petit Saut: is the lively pace fair?

Measured on 25 December, on the rules of commit `7f0cfa35`, by robots that play the real rules (`requestHop`, `stepWorld`). No child has been measured. The lively
pace is the default one. **Result: it stays as it is.**

## The robots

| | Delay of a press | Keys at random | Sees ahead |
| --- | --- | --- | --- |
| Slow | 300 to 600 ms | one in five | one second |
| Used to the game | 200 to 350 ms | one in twenty | one second |

Both hop only when it is safe at the shortest, the middle and the longest of their delays. Each plays 40 courses of 100 rows a world and a pace. After a fall it
starts again from the ground that it has left. At one place, the fall and that of one more try count, not the others: a robot that is caught falls again and again.
After eight falls it is put on the next ground.

## Falls in 100 rows

The middle of 40 courses, and in brackets the row of the first fall, in the middle too.

| World | Used, calm | Used, lively | Slow, calm | Slow, lively |
| --- | --- | --- | --- | --- |
| Garden | 5 (37) | 6 (30) | 7 (21) | 10 (21) |
| Desert | 2 (56) | 3 (47) | 5 (38) | 8 (27) |
| Roofs | 2 (67) | 4 (47) | 5 (44) | 11 (29) |

Where the robot that is used to the game falls at the lively pace: 120 courses, the three worlds together.

| | Rows 0-19 | 20-39 | 40-59 | 60-79 | 80-99 | Lively | Calm |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Road | 0 | 18 | 79 | 66 | 97 | 260 | 192 |
| Fast road | 1 | 7 | 15 | 23 | 23 | 69 | 0 |
| River, no log there | 16 | 13 | 30 | 32 | 12 | 103 | 71 |
| River, carried off the side | 0 | 0 | 13 | 26 | 10 | 49 | 30 |
| Obstacle | 20 | 13 | 20 | 26 | 19 | 98 | 70 |
| Sun of the desert | 0 | 3 | 0 | 4 | 1 | 8 | 0 |
| All | 37 | 54 | 157 | 177 | 162 | 587 | 363 |

A fast road is one whose traffic is back in the same position after six seconds or less, before the pace of the chapter; only the lively pace has them.

## The places where a robot stays caught

The robot that is used to the game fell eight times from the same ground 89 times at the lively pace and 47 times at the calm one, in 120 courses each. Each place
was played again ten times by a robot that sees three seconds ahead: it goes by in about three tries out of four at the lively pace, and in nine out of ten at the
calm one.

The 14 places that it finds the hardest, all of them at the lively pace and nearly all of them several roads in a row, were then searched for a way that still
works when every press comes 67 ms too early or too late. **There is one at each of the 14.** Out of 48 moments, half a second apart, the way is open at 6 to 48.
The longest wait for it is 8 seconds.

| Tightest places | Lanes | Moments open | Longest wait |
| --- | --- | --- | --- |
| Desert, seed 314, row 79 | 5 | 6 of 48 | 8 s |
| Desert, seed 336, row 94 | 5 | 11 of 48 | 5 s |
| Desert, seed 303, row 73 | 4 | 13 of 48 | 4.5 s |
| Roofs, seed 325, row 89 | 2 | 14 of 48 | 7 s |
| Garden, seed 333, row 46 | 3 | 16 of 48 | 4 s |

## What this does not say

- A robot is no child. It does not get tired, and it does not learn a place either.
- 67 ms is a small margin. Whether these places are still open with a wider one has not been measured: the search at 133 ms left no time to land, and says nothing.
- Three worlds out of seven have been measured, up to row 100.
- The robots know nothing of the words, the sounds or the pictures: only the rules.
