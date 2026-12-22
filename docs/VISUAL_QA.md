# Visual QA

Films one round of every game, measures how it plays, and gives a grid to the person or the vision model that looks at the pictures.
It reports and never judges by itself: only a round that cannot be opened, a console error or a request to another origin fails the job.

## Where to find it

Each run of the CI workflow has an artifact `visual-qa`. Unzip it and open `index.html`: a table of the measures, then the pictures of each
game with the status text and the actions played under them. The table is also in the summary of the run. `visual-qa.json` holds the same data.

| Run | Games |
| --- | --- |
| Pull request, push to `main` | the changed games and a fixed set of three (`FIXED` in `e2e/selection.ts`), plus one with a 3D view when `src/gl/`, `src/gl3d/` or `e2e/` changes |
| Every day at 07:23 UTC | all |
| On demand: Actions, CI, *Run workflow* | all, or the ids given |

A change of the core, the renderer or the shell can break any game, but only plays the fixed set: the summary says so. Start a run on demand
on that branch before merging it. On `main`, a new push cancels the run of the previous one; the daily run covers what was cancelled.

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
The script has 30 seconds here, and plays the view being filmed even when it chooses the other one. For the keyboard, the same file can export `byKeyboard`, a `PlayFullRound`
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

Hidden, touching, cut and tiny texts belong to the [ergonomics checker](ERGONOMICS.md), which runs on the same games in the same jobs. The sheet shows its
defects, what it did not cover and its picture with each game; the section of a 3D view only has what it saw in the first inputs of that view.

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

The aim is ten minutes for two hundred games. The games are dealt out to at most 20 parallel jobs, the limit of a GitHub Free account, with
two games at a time in each job.

| Part | Time | Source |
| --- | --- | --- |
| Installation, build, browser | about 50 s | measured, run 51179885993 |
| Game check, touch and keyboard, per game | 23 s; 36 s on a slow runner | measured, runs 51179885993 and 51181087084 |
| Visual QA, per game | 38 s; 55 s on a slow runner, 68 s when no end is reached | estimated from the steps, not measured yet |
| First and last job | about 60 s together | estimated |

Two hundred games in 20 jobs are ten games per job: 50 + 10 x (23 + 38) / 2 + 60 seconds, **about 7 minutes**; about 9.5 minutes on slow runners. A game with a 3D view
counts twice, and its 3D part was never measured: at the same pace, 200 games of which 40 have one take about 8 minutes, 11 on slow runners.
The jobs share these games evenly. Two conditions:
the 20 jobs start together, so no other workflow of the account is running, and nothing else is added to these jobs. The measures come from a catalogue of
about ten games: the time to load a page with two hundred is unknown. The summary of each run gives the
same projection from its own durations: trust it rather than this table. Past two hundred games, lower the time per game or the number of
daily games; more jobs need a paid plan.
