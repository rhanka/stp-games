# Visual QA

Films one round of every game, measures how it plays, and gives a grid to the person or the vision model that looks at the pictures.
It reports and never judges by itself. Only a page wider than its screen, a console error, a request to another origin or a page that loads itself again fails the job. A film that is slow,
cut or impossible to start never does: the sheet counts such films first, and says for each one what is not covered. A round that cannot be
opened fails the game check, which plays the same games in the same run.

## Where to find it

Each run of the CI workflow has an artifact `visual-qa`. Unzip it and open `index.html`: a table of the measures, then the pictures of each
game with the status text and the actions played under them. The table is also in the summary of the run. `visual-qa.json` holds the same data.

| Run | Games |
| --- | --- |
| Pull request | by the files that it changes, see below |
| Push to `main` | none when the pull request that it merges was green on the same tree: the run only names it ([RELEASE.md](RELEASE.md#what-a-proof-is)); all, whole, without such a proof |
| Every day at 07:23 UTC | all, whole |
| On demand: Actions, CI, *Run workflow* | all, or the ids given, whole |

A game is played **whole**, or by the **short check**.

- Whole (`e2e/games.spec.ts`): phone and desktop, each view, and a full round when the game has a script, `play.e2e.ts`. Ten games have none today: briques, cascade, dames, demineur, echo, jardin-des-nombres, la-corde-a-sauter, reversi, serpent and
  solitaire. No browser test wins or loses a round of those; their rules have unit tests.
  Pluie de touches and Cordes d’ambre play a complete tune and check the finished-round panel and note count. Cordes d’ambre also holds sustained notes through the simulated frames.
- Short check (`e2e/short.spec.ts`): each view opens, is drawn, answers to a gesture and writes no error. The same round is played twice on the phone, from the same seed and with the same frames (`e2e/twins.ts`): the canvas must show something else
  with gestures than without, so neither a movement of the game alone nor a change of the status passes for an answer, and it must still be drawn. It is looked at after one tap, or after one tap and one swipe, never after two taps, and no further than the first picture that differs: a second tap can let go what the first one has chosen, and a gesture can undo its opposite. Then the board has its place and its proportions on a phone and on a tablet, and on the tablet
  some small parts of the canvas are looked at: one of them must be drawn. The pictures in 3D have the level *Fluide*, and in the games
  that follow steps (`src/gl3d/fluidMeter.ts`) the last step, without lights: the clock that would find a slow device is held. Their lights are seen when they are played whole.
  A story of `src/narrative/` (`e2e/kinds.ts`) has its own check: its first scene is drawn, with its picture and its texts in their places on a phone and on a tablet, then a touch on the first thing to do brings other words or a sheet.

Both also start a round of the game in each language on the smallest screen, and measure its words (`e2e/words.spec.ts`).

In a pull request:

| Changed file | Played whole | Short check |
| --- | --- | --- |
| In `src/games/<id>/` | this game, and any other one that uses the file | all the others |
| Shared by some games, such as `src/gl3d/board/` | the games that use it | all the others |
| Behind every game: the shell, the input, the sound, `public/`, the build of the page with `vite.config.ts`, the driver of the tests, the configurations of Playwright | four games, `REPRESENTATIVES` in `e2e/selection.ts` | all the others |
| Only for the tests run once, such as `e2e/voice.spec.ts`, or in `UNSEEN`, the short list of `e2e/graph.ts`: types, helpers of the unit tests, licences, measures taken by hand | | |
| What chooses or proves (`e2e/plan.ts`, `e2e/proof.ts` and what they import), `scripts/`, a dependency, `tsconfig.json`, a workflow, and any other file that the graph does not reach | all | |
| Removed | as before its removal: the games that used it | all the others |
| `docs/`, a `.md` at the root, a unit test, unless something in the browser reads it; the version of the project alone | | |

The films and the [ergonomics checker](ERGONOMICS.md) take over half of the time of a game, and only report. In a pull request they are made for the games whose own files change and, when a shared file changes, for the games of `REPRESENTATIVES` that
use it. A run of every game makes them all. The check, the checker and the films of a game, and its two views, can be in different jobs: `play (…)` checks games, `short (…)` gives the short check and `look (…)` only reports.

One witness, `WITNESS`, is played whole in every case. Separate `once (…)` jobs run the tests of the shell itself: catalogue, loading, sound, ratings, educational mode.
Who uses a file is read from the imports (`e2e/graph.ts`), never from a list: a new game or a new file needs no edit. An import of types alone does not count, since nothing is left of it in the browser. `e2e/graph.unit.ts` compares
the graph with the imports that the bundler follows, and with the files that the build reads to make up the cards of each language. The uses before the change and after it count together (`e2e/changes.ts`). The summary of the job `plan` gives the reason of each choice.

What is proved where:

| Step | Types, unit tests, build | Games in the browser |
| --- | --- | --- |
| Pull request, required to merge | types, build and shared unit tests: all; unit tests of the games: those that the change reaches | by the table above |
| CI on `main`, after the merge | with a proof, none again; without it, all | the same. A run that has started is not cancelled; of the pushes that wait behind it, GitHub keeps the last one |
| CI on `main`, every day and on demand | all | all, whole |
| Release | by the run of its pull request for the same tree, when it ran the unit tests of every game that changed since the last published version; or all, by itself | by that run, what the table above asks for since the last published version; without such a proof, all, whole; always one game from the archive ([RELEASE.md](RELEASE.md)) |

The unit tests of a game are those of its directory, with its cases in `e2e/hands-*.unit.ts` and `e2e/plays.unit.ts`. They run when a file that they use changes, through any import (`e2e/units.ts`), and for every game when the change is in what goes
through all of them, a dependency, a configuration, what chooses or a file that the graph does not reach. `TEST_GAMES=serpent npm run check` does the same on a computer.
In CI and in a release that needs its own checks, five jobs `units (…)` share the unit tests by file. The sequencer in `e2e/unit-sequencer.ts` balances them using observed file times, and gives new files a default cost of 3 s. The hand tests are divided by game between two files so they can run in separate parts. The job `check` makes the types and the build. Together these jobs are `npm run check`.

A proof too long for every run waits for `process.env.WHOLE`, in a test file of its game that can end in eight minutes on a runner: `gh workflow run ci.yml --ref <branch> -f games=<ids> -f whole=true` finds these files, runs them in eight jobs at most (`e2e/whole.ts`) and says the time of each. With more than eight files, those of one job share its 510 s: a job runs three at once on a usual runner of four cores, so 24 files can each take that time, and with more some must be shorter.
A file that does not end, does not run or runs no test is red, and so is the run when one of the games asked for has no such file. Nothing else starts these jobs, and the status `browser` does not say how they ended: look at the run.

So two kinds of defects are seen by the daily run of `main` alone, or by one on demand, and no more before the release: one that a game causes in another without any import, and one that a file behind every game causes
late in the round of a game that only had the short check. Look at that run: when a game is red, its summary begins with its name and its failed tests (`e2e/red-reporter.ts`), and an annotation gives them too.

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
A script ends its round in 60 seconds at most: the film stops it after 70, with its start. A script that is stopped ends before the page closes (`endLeft` in `e2e/driver.ts`). It plays the view being filmed even when it chooses the other one. For the keyboard, the same file can export `byKeyboard`, a `PlayFullRound`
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

Hidden, touching, cut and tiny texts, targets, repeated texts and a board that shrinks at the end belong to the [ergonomics checker](ERGONOMICS.md), which runs on the same games in the same run. The sheet shows its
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

The games are split between parallel jobs by what their tests cost, with two tests at a time in each job. A job plays for three minutes at most, or for one game or film alone, as long as there are no more than 40. `e2e/cost.ts` holds the costs and the limits.
A unit test computes the sums below from them, and fails when this page does not show the same ones or when a job could go past a limit.

| Seconds of tests | Usual | Slowest seen, used for the sums |
| --- | --- | --- |
| Game check, per view: phone, desktop | 18 + 11 | 31 + 19 |
| The same for a 3D view, on top | | 19 + 9 |
| Short check, per view: flat, 3D | | 22, 30: an estimate, on the same scale as the game check |
| Full round, for a game with a script | 8 to 16 | 20 |
| Longer full round | | `round` in `src/games/<id>/checks.json` |
| Ergonomics checker, per view | 55 | 80, and 5 more in 3D |
| Film, per view: phone, desktop, smallest | 41 + 25 + 18 | 60 + 50 + 25 |
| Longer film on the two touch screens, for a game with a script | | 30 |
| Tests needed once: catalogue, first tap, loading, sound, voice, ratings, educational mode, debugger, languages of the pages, a board that turns | | 302 and 235, the computed times of the two jobs |
| Also for each game, whole or by the short check: the first words of a round, per language, on the smallest screen | | 5 |
| Places of a story, per language, in a job apart from its check: each place, the full bag, its second file | 26 | 45, 15, 25: the last one is an estimate |
| Installation, build, browser | 25 | 50 |
| First and last job | 25 | 60, estimated for a large sheet |

Measured in the CI runs 51196232278 (every step, 16 games), 51198079241, 51199920886, 51203003122 and 51203292249 (game check of 16 games in one job).
The tests needed once use per-test means from runs 52099016710 and 52126590411. In run 52126590411 the short check took 41 s in 2D and 28 s in 3D for each test, on the slower runners of today, and the first words 4 to 8 s.
The game check above was measured on faster runners: the values of both are to be measured again together, never one alone.
The places of the stories: run 51646226483. `E2E_GAMES=bac-endormi` leaves them out, and `E2E_GAMES=bac-endormi,bac-endormi:fr,bac-endormi:en` has them.
A slow runner takes 1.6 times as long (36 s against 23, runs 51181087084 and 51179885993). A film and an ergonomics checker stop by themselves after 150 s, so they count for 160 s at most there.

A game whose full round is longer than usual says so in its own directory, in `checks.json`: `{ "round": { "seconds": 35, "from": "estimate: the rules" } }`. `from` says where the
number comes from; replace an estimate after the first run. A round longer than that gives a warning in the run, and no failure. Its film stops the script after 70 s and its ergonomics checker stops after 150 s, and the sums count both in full: past them, both report the end as not
covered. A game whose 3D view keeps a still picture on a slow device (`FluidRenderer`, [3D_GAMES.md](3D_GAMES.md)) says `"kept": { "seconds": 60, "from": "…" }` in the same file: its pixels are then read at every step, in two tests of that length.
A script that raises its time limit without saying how long it is counts for 200 s.
The tests needed once have their own jobs in CI and in a release without a proof. Each spec stays in one job. A new `e2e/*.spec.ts` joins them without any edit, and counts for 30 s until its times are in `ONCE`. The witness, Sudoku, runs its game check in a game job.

A step lasts at most half of the sum of its tests, plus half of the longest one. For five games with one view, the largest job of a full run,
check, ergonomics and film take 165.5 + 240 + 367.5 = 773 s.

The times below are computed from the costs above, not measured:

| Run | Games | Jobs | Tests of the longest job | On a slow runner | Whole run |
| --- | --- | --- | --- | --- | --- |
| Pull request, one game | 2 | 4 | 302 s | 483 s | 6.9 min |
| Pull request, one game with a 3D view and a script | 2 | 7 | 302 s | 483 s | 6.9 min |
| Every game, one view each | 20 | 26 | 302 s | 483 s | 6.9 min |
| Every game, one view each | 200 | 40 | 831 s | 1330 s | 15.7 min |
| Every game, 40 of them with a 3D view, 67 with a script | 200 | 78 | 592 s | 947 s | 22.4 min |

This page has no figure that changes with each game. These commands print the present ones, jobs, games and seconds; they need Node 22.18 or later, and no installation (the Node of some Linux distributions is built without the reading of TypeScript):

```sh
node e2e/plan.ts                        # every game
GAMES=serpent,sudoku node e2e/plan.ts   # a pull request on serpent, with the witness
STEPS=check node e2e/plan.ts            # a release without a proof
BASE=v0.24.5 node e2e/plan.ts           # what changed since that version
```

**A change of one game** includes the changed game, the whole check of the witness, the short checks of the other games and the separate shell jobs. The examples in the table count the whole checks, reports and shell jobs. The jobs for the other games' short checks also run in parallel, subject to the same 40-job limit. The merge puts nothing online: a [release](RELEASE.md) does.
The jobs wait longer when other runs use the places of the account: a run of every game can take all of them.

Not worth a cache or a shared build, from the logs of runs 51208258655 and 51366549659: the build takes 2 s, `npm ci` 3 s with the cache of npm, the download of the browser 3 s. The rest was apt: 10 to 30 s in
general, but 17 minutes for 22 MB in run 51325255527 and 8 minutes in run 51366549659. It only brought fonts that no page needs and a minor update of Pango: the image of the runner has all the libraries. So `scripts/chromium.sh` downloads
the browser alone, twice at most, one minute each, starts it, and asks apt only if it does not start.

The whole-run estimates use the costs in the table and 40 free places, `PARALLEL` in `e2e/cost.ts`. `AT_ONCE` lets 40 jobs go at the same time since 2 January 2027: with the 12 places of 28 December, a run of 78 browser jobs waited more than an hour. The daily run keeps 3. An account that runs 20 at once needs about twice as long for the largest runs.

**A run of every game holds in 40 jobs at 70 games** like those of version 0.2.92, where two in three have a long round. At 140 games it fits in two groups of up to 40 jobs, including the shell jobs.
`max-parallel` in both workflows caps the number running at once. The films fill the game jobs first, three long ones in each. At a hundred games, the model gives about 27 minutes for CI and 7 minutes for the release check without a proof.
The daily run and a change that every game depends on are such runs; a change of one game plays it whole and the others by the short check, in 40 jobs at most. So does a change of common code, up to a hundred games. `cost.unit.ts` fails before a third half is needed: `e2e/proof.ts` reads 100 jobs of a run, no more.

**A run of every game does not hold in ten minutes at two hundred games**: 200 games are 200 x 170 / 2 = 17000 s of work, or 7 minutes for 40 jobs without any
installation. A pull request without a long round does, on a usual runner. Without the films, the full run would take about 10 minutes; a paid plan, with more jobs at once, is the other way.

Each part of a job has its own limit, in minutes: installation, game check, ergonomics, film and upload have 3 + 10 + 10 + 15 + 2 = 40 minutes, which is the limit of the job.
The jobs are small enough for each step to end before its limit on a slow runner. If one is slower still, the report steps give up by themselves:
a game has 150 s in each of them, and no film starts in the last three and a half minutes of its step. What is left out is reported as not covered.

The release workflow runs `npm run e2e` on the unpacked archive. Its games are shared in the same way (`STEPS=check node e2e/plan.ts`), between jobs of
3 + 10 + 2 = 15 minutes: every game is played, by touch, by keyboard and in each view, and nothing is signed unless every job succeeded.
They are skipped when a run of CI already played the same tree. `npm run e2e:archive` then plays two short tests on the archive.

The last job, `browser`, is the status that `main` requires. It always runs, and fails unless `plan`, every job of `play` and `contact-sheet` succeeded, or were skipped after a merge for the run that `proof` names.
A new game changes the matrix that `plan` computes, never the workflow; `e2e/workflow.unit.ts` checks these rules.

Above `QUICK_SECONDS` per job and 40 jobs, the jobs grow, then wait for each other. GitHub accepts 256 of them, about eight hundred games: past that, the job `plan` fails
and says so. The summary of each run compares its slowest job with its plan. The time to load a catalogue of two hundred games is unknown.

## WebKit on Linux

Every other check plays in Chromium. `.github/workflows/webkit.yml` plays a part of the site in the WebKit of Playwright, at the sizes of an iPhone and of an iPad:
the first page, the bands of games, five games started and played for some seconds, the sound after a touch, a round taken up again, an update and three games
without a connection. It is started by hand from the page of the workflow, never by a push; no merge and no release waits for it. With the choice « every game »,
it opens each game once instead, plays it for three seconds, and keeps pictures of the red ones only. Its pictures, and one text for each device with
what it measured, are in its artifact. The same look then runs in Chromium: what fails there too is no fault of WebKit.

**This WebKit is not Safari on an iPhone.** It is the same family of engine, built for Linux, on a runner without a graphics card. It says nothing of:

- the pace, the heat and the memory of a real iPhone, nor of its graphics card;
- the sound of iOS: its silent switch, a call, the speaker, the voices;
- the addition to the home screen, the bars of Safari, the notch, the gestures from the sides of the screen;
- what iOS deletes from a device after some days without a visit.

A game that passes here still has to be tried on a real iPhone before the site says that it works on one.
