# Visual QA

Films one round of every game, measures how it plays, and gives a grid to the person or the vision model that looks at the pictures.
It reports and never judges by itself. Only a page wider than its screen, a console error or a request to another origin fails the job. A film that is slow,
cut or impossible to start never does: the sheet counts such films first, and says for each one what is not covered. A round that cannot be
opened fails the game check, which plays the same games before, in the same job.

## Where to find it

Each run of the CI workflow has an artifact `visual-qa`. Unzip it and open `index.html`: a table of the measures, then the pictures of each
game with the status text and the actions played under them. The table is also in the summary of the run. `visual-qa.json` holds the same data.

| Run | Games |
| --- | --- |
| Pull request, push to `main` | the changed games and a fixed set of three (`FIXED` in `e2e/selection.ts`) |
| The same, when shared files change | also a game with a 3D view, and twelve others drawn with the commit |
| Every day at 07:23 UTC | all |
| On demand: Actions, CI, *Run workflow* | all, or the ids given |

Shared files are everything in `src/` outside of the games (core, renderers, shell), `e2e/`, `index.html`, the packages and the configurations. They can break any
game. The sample of twelve is even, always the same for one commit, and another one for the next: the summary of the job `plan` names the commit. It
sees a defect that touches one game in five with a probability of 93 %, and one game in ten with 72 %. Rarer ones are left to the daily run, or to a run on
demand on the branch, which is worth its time for a deep change. On `main`, a new push cancels the run of the previous one; the daily run covers what was cancelled.

On your computer, after `npm run build` and `npx playwright install chromium`: `E2E_GAMES=serpent npm run visual`, then `npm run sheet`
(Node 22.18 or later; run `npm run ergonomics` before it to have its report), and open `e2e-output/sheet/index.html`.

## The pictures

States: catalogue card, game page, start, after the first action that shows, middle, pause, end.

| Screen | Size (CSS px) | Input | Colours |
| --- | --- | --- | --- |
| Phone | 390 x 844 | touch only | light and dark |
| Desktop | 1280 x 800 | keyboard only | light and dark |
| Smallest supported | 360 x 640 | touch only | light |

A game with the option `vue` is filmed twice, in 2D and in 3D, on the three screens: the sheet has a row and a section for each view, such as
*Petit Saut, 3D*. A `view3d.ts` in the directory of the game is what announces the 3D view; a unit test compares it with the option.

The player knows nothing of the game: it taps, swipes or presses keys in a fixed order, and the seed comes from the name of the test. Time is
real, so a game that moves by itself can differ a little between two runs. To end the round, the script `src/games/<id>/play.e2e.ts` is used when it
exists; otherwise the player sweeps the canvas for at most ten seconds.
A script ends its round in 60 seconds at most: the film stops it after 70, with its start. It plays the view being filmed even when it chooses the other one. For the keyboard, the same file can export `byKeyboard`, a `PlayFullRound`
that uses `page.keyboard`. A game with a goal, such as a puzzle, needs both scripts to have its end filmed.

The red square under each picture is 44 CSS px at the scale of the picture.

## The measures

| Measure | How | Limits | Pointed at when |
| --- | --- | --- | --- |
| Visible reaction | six taps or keys, one by one; from the event to the end of the first frame where the canvas, the status or the score changes | one frame at best; the time to reach the screen is not included | slowest over 300 ms |
| Inputs without effect | the same six inputs, nothing within 600 ms | blind taps can land on places that are rightly inert. When the game moves by itself, an input without clear effect is `unknown` | over half |
| Play area | canvas over screen, during a round | empty room inside the canvas counts as play area | under 40 % on the phone |
| Smallest target | shorter side of the buttons, links and choices of the shell, in every state | targets drawn in the canvas are not covered: use the red square | under 44 px |
| Frames per second, longest frame | two seconds of play | the runner draws in software: compare games of one run, never with a real phone | under half of the median of the run, 2D and 3D together, or a frame over 250 ms |
| Round finished by touch, by keyboard | end panel reached by the script or the blind player | `not verified` means not reached, not impossible | not reached |

Hidden, touching, cut and tiny texts, targets, repeated texts and a board that shrinks at the end belong to the [ergonomics checker](ERGONOMICS.md), which runs on the same games in the same jobs. The sheet shows its
defects, new or known, what it did not cover and its picture, for each view of each game.

## Review grid

Look at the pictures in order, phone first, before reading the measures. Answer each question with a level and one sentence that names the
picture (screen, state, colour). Answer `unknown` when a picture is missing: do not guess.

| | Question | Look at | Not good when |
| --- | --- | --- | --- |
| 1 | Is the goal understood in five seconds? | `start` alone, then `page` | you cannot say in one sentence what to do and what wins |
| 2 | Is it clear what can be touched? | `start`, `first action` | a piece or a button looks like decoration, or the opposite; the selected thing does not stand out; the keyboard cursor cannot be seen |
| 3 | Is anything hidden, cut or too small? | every state, the smallest screen above all | a shape covers a text or a piece; a text is cut; something to touch is smaller than the red square; dark hides something |
| 4 | Is the end clear? | `end` | you cannot tell that it is over, with what result, or what to do next; the final position is hidden |
| 5 | Does it look finished? | `card`, `middle`, both colours | uneven margins or alignment, a large empty area, colours that clash, a placeholder, a style unlike the other games |

### Severity

| Level | Meaning | Merge |
| --- | --- | --- |
| **S1 blocking** | The game cannot be played or understood by someone: no goal, a needed control hidden or cut, a state that cannot be left, a round that cannot be finished by touch or by keyboard, information given by colour only | blocked |
| **S2 major** | Playable, with an error or a hesitation that most players will meet: target under 44 px, text that is hard to read, unclear selection, end without result, an input that seems ignored | blocked, unless the owner accepts it in the pull request with an issue to fix it |
| **S3 minor** | Seen, but it does not hinder play: alignment, spacing, a clumsy label | not blocked; listed in the pull request |
| **S4 idea** | A possible improvement | not blocked |

A measure alone blocks nothing. A pointed measure must be confirmed on the pictures or on a device, then gets a level. `Not verified` for the end of a
round blocks a new game until a script or a person has finished one, by touch and by keyboard.

Answer format, one line per finding: `game | question 1-5 | level | screen/state/colour | sentence`. A game without a finding gets `game | none`.
Review each view as a game: `petit-saut 3D | …`.

## Duration

The games are split between parallel jobs by what their tests cost, with two tests at a time in each job. `e2e/cost.ts` holds the costs and the limits.
A unit test computes the sums below from them, and fails when this page does not show the same ones or when a job could go past a limit.

| Seconds of tests | Usual | Slowest seen, used for the sums |
| --- | --- | --- |
| Game check, per view: phone, desktop | 18 + 11 | 28 + 19 |
| The same for a 3D view, on top | | 18 + 6 |
| Full round, for a game with a script | 8 | 14 |
| Ergonomics checker, per view | 45 | 60 |
| Film, per view: phone, desktop, smallest | 45 + 25 + 17 | 60 + 41 + 22 |
| Longer film on the phone, for a game with a script | | 30, estimated |
| Installation, build, browser | 25 | 50 |
| First and last job | 25 | 60, estimated for a large sheet |

Measured in the CI runs 51192043675 (all 13 games: check), 51182217416, 51186868947 (ten games: check and ergonomics), 51186119215 (four games: check and film) and 51179885993 (installation).
Only five views have been filmed so far, one of them in 3D. A slow runner takes 1.6 times as long (36 s against 23, runs 51181087084 and 51179885993).

A step lasts at most half of the sum of its tests, plus half of the longest one. For five games with one view, the largest job of a full run,
check, ergonomics and film take 131.5 + 180 + 337.5 = 649 s.

| Run | Games | Jobs | Tests of the longest job | On a slow runner | Whole run |
| --- | --- | --- | --- | --- | --- |
| Pull request, one game | 4 | 2 | 304 s | 486 s | 6.9 min |
| Pull request, shared files | 16 | 6 | 419 s | 670 s | 8.8 min |
| Every game, one view each | 200 | 40 | 649 s | 1038 s | 24.3 min |
| Every game, 40 of them with a 3D view, 67 with a script | 200 | 60 | 607 s | 971 s | 33.4 min |

The whole run is given at the slowest costs seen, on usual runners, when nothing else uses the 20 jobs that a GitHub Free account runs at once; the others wait.
At the usual costs, 200 games with one view take about 17 minutes.

**A run of every game does not hold in ten minutes at two hundred games**: 200 games are 200 x 160 / 2 = 16000 s of work, or 13 minutes for 20 jobs without any
installation. A pull request does, on a usual runner. Without the films, the full run would take about 9 minutes; a paid plan, with more jobs at once, is the other way.

Each part of a job has its own limit, in minutes: installation, game check, ergonomics, film and upload have 3 + 10 + 10 + 15 + 2 = 40 minutes, which is the limit of the job.
The jobs are small enough for each step to end before its limit on a slow runner. If one is slower still, the report steps give up by themselves:
a game has 150 s in each of them, and no film starts in the last three and a half minutes of its step. What is left out is reported as not covered.

The release workflow runs `npm run e2e` on the unpacked archive in one job of 15 minutes, without `E2E_GAMES`. It plays everything while that fits in 12 minutes
at the slowest costs. A larger catalogue is played by touch first, then in its other views, then by keyboard: what is left out is listed as skipped, on a commit
that CI has already checked. The 13 games of today took 4.9 minutes (run 51192043675).

The last job, `browser`, is the status that `main` requires. It always runs, and fails unless `plan`, every job of `play` and `contact-sheet` succeeded.
A new game changes the matrix that `plan` computes, never the workflow; `e2e/workflow.unit.ts` checks these rules.

Above `QUICK_SECONDS` per job and 20 jobs, the jobs grow, then wait for each other. GitHub accepts 256 of them, about a thousand games: past that, the job `plan` fails
and says so. The summary of each run compares its slowest job with its plan. The time to load a catalogue of two hundred games is unknown.
