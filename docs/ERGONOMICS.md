# Ergonomics checker

It finds, in what a game really draws, the defects that a person sees at once and a rules test never does: an icon over a label,
a label against the edge of its button, a cursor frame that hides a number. A new game is covered without any change.

The debugger wraps `GLRenderer.frame` when it is loaded, passes every call on unchanged and keeps a copy. The checker
(`src/ergo/check.ts`) then works on the list of calls of one frame, with the metrics of the fonts of the browser.

## Use it

Add `?debug=ergo` before the `#`: `http://localhost:5173/?debug=ergo#/jeu/serpent`.

- Blue boxes: the drawn texts. Red boxes: defects, with their reason. Amber boxes: entries for a person to review.
- Grey grid: 44 CSS px, the smallest touch target. A checkbox in the panel hides it.
- The panel, top left, lists the defects and copies the report as JSON.

`?debug=ergo-data` records without showing anything; `stpErgo.report()` in the console gives the report of the last frame.
Without the parameter, the code is not even downloaded: the service worker does not store it either (`src/pwa/plugin.ts`).
So it needs a connection, and the site at its current version. When it cannot load, the console says so and the app starts without it;
after a deployment, close every tab of the site, or accept the update on the catalogue, then open the address again.

## Count the pictures of a game

`?debug=images`, before the `#` too, shows a small counter at the foot of the screen, made to be photographed: pictures per second, the longest frame of the last five
seconds, the level, then the size of the canvas and its pixels for one of the page, and that of the scene when it has fewer pixels. It counts the frames that the game draws: a round that waits draws none.

## Measure the pace on a device

`?mesure`, before the `#`: `https://games.sent-tech.ca/?mesure#/jeu/flipper`. It works for every game, in 3D and in 2D, and no page links to it.

A small line at the foot of the screen shows the pictures of the last second, the step of the drawing and the longest gap of the last ten seconds. At the end of a round, or when the line is
touched, one card tells the round, to be photographed or copied: the graphics card, the screen, the choices, the step and its changes, the pace, the gaps and what was running during the three
longest ones, the work of the page, and what the measure itself costs. Nothing is kept and nothing is sent.

- A gap goes from one picture to the next. A pause and a hidden page are not gaps. The wait between the last button that was pressed and the first picture of a round is one, called the opening.
- A picture that is the same as the one before counts as well: the browser keeps it on the screen. When the context of the canvas is lost nothing is drawn, and the card says so.
- `page` is the time when the page was at work in a gap. The rest is the graphics card, or the device. A cause that is named was running then: it is not proved to be the reason.
- "Rules and the rest" is what a turn of the loop does beside the drawing, for each step of the rules.
- The code is `src/ergo/meter.ts` (the page) and `src/ergo/pace.ts` (the numbers), in the file of the debugger: nobody downloads it without the word.

## Rules

Lengths are judged at 360 x 640, whatever the screen, so one frame always gets one verdict.

| Kind | Reported when |
| --- | --- |
| `covered` | a later shape or another text covers at least 3 px² of the text |
| `crossing` | the text goes over the edge of the shape or outline that holds it |
| `overlap` | the text is drawn over another shape than the one that holds it, such as an icon |
| `padding` | there are less than 4 px between the ink of the text and that edge, inner side of the outline |
| `outside` | the edge of the view cuts the text |
| `small` | the font size is under 12 px |
| `contrast` | under 4.5:1, or 3:1 from 24 px, or from 18.66 px in bold, on any ground under at least 10 % of the text |
| `duplicate` | the title, the score or a sentence of the status is already shown by the shell |
| `cut` | a container of the page hides a part of a text, such as a title that is too long |
| `target` | a button, link or choice of the page is under 44 px on its shorter side |
| `shrink` | the board keeps 55 % of its surface or less at the end of a round: a little over half, so that a board cut by half is always caught |
| `offscreen` (to review) | the text is entirely outside of the view: a lost label, or the scenery of a scrolling world |
| `shape-contrast` (to review) | most of the contour of a shape of 8 to 120 px is under 3:1 against its ground |
| `canvas-target` (to review) | the squares of a board, or a box that holds a label, are under 44 px: a person knows which ones are to be touched |

`small`, `covered` and `duplicate` also apply to the texts of the page around the canvas: `duplicate` there means that the end panel repeats the status.
When the end of a round is not reached, the state `end, computed` puts the usual end panel in the page, with a message of one line, and measures the board again: the panel lies over the board, which must keep its size.

## Known defects

A game lists its accepted defects in its own directory, by check, with a few words: `{ "known": { "canvas-target": "the squares are 36 px wide" } }` in
`src/games/<id>/checks.json`. The first ones come from the reports of the CI runs 51182217416, 51186868947 and 51189046492 (2D views only) and the film of the last one, and for
`canvas-target` from a computation with the size of each board. They stay in every
report, marked `known`; anything else is `new`, and also a warning of the run. The report names the listed checks that a run did not see: remove the
line when the defect is repaired. The list works by game and by check, so another defect of the same kind in the same game is shown as known too.

## In CI

`npm run ergonomics`, after `npm run build`, plays the games of the run (`E2E_GAMES`, or some views with `E2E_ERGONOMICS=echecs:3D`, see [VISUAL_QA.md](VISUAL_QA.md)) at 360 x 640 with reduced motion, in light and dark: start, after inputs, with
the keyboard cursor, pause, each choice of each option, end. A game with two views is checked whole in each of them. The end comes from `play.e2e.ts` when the game has one, otherwise from
generic inputs for some seconds. Each view has 150 seconds in all. The column "Not covered" names each state that could not be checked.

The table is in the summary of each job and the full list, for all the jobs, in the `ergonomics` artifact. The contact sheet of the `visual-qa`
artifact shows the defects of each game and one picture with its boxes, which is also `<id>-phone-ergonomics.png` (`<id>-3D-phone-ergonomics.png` for a view) in the `browser-check` artifacts.

It only reports for now. `BLOCKING` in `e2e/ergonomics.spec.ts` makes a new defect, or a state not covered, fail the build. Known ones and entries to review
never do. The tests of the tool itself always count.

## Limits

- It judges boxes, not the pixels of the letters: a shape in the empty corner of a box counts as a contact.
- The shape that holds a text is the topmost filled one under its centre that is large enough. A number drawn on a decoration,
  such as a flower, is reported although it can be intended.
- A panel drawn over a text and its surroundings is taken as intended. A shape that hides a badge entirely is therefore not found.
- The meaning of a shape is unknown: a grid, a shadow or a disabled button also shows up in `shape-contrast`.
- `duplicate` compares words. It does not see that "Fruits : 3" repeats "Score : 3".
- It sees the frames that the script reaches, not every position of a game.
- It does not see the 3D scene, only what is drawn over it: neither the size of a square nor a text in it.
- Without a grid or a label, something to touch on the canvas is not measured: compare it with the grid of 44 px.
- Around the canvas, it checks the page of the game and the round, not the catalogue nor the tutorial.
- `PHONE_STAGE` in `src/ergo/check.ts` copies the room that the shell leaves to the canvas. A browser test fails when they differ.

A unit test can call `inspect` on the calls of `createRecordingRenderer`, with the metrics of `src/ergo/approximate.ts`. Sizes, contrasts and
duplicates are then exact, but not positions: node has no fonts. That is why no unit test judges the games.
