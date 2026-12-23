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
