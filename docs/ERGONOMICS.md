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
| `offscreen` (to review) | the text is entirely outside of the view: a lost label, or the scenery of a scrolling world |
| `shape-contrast` (to review) | most of the contour of a shape of 8 to 120 px is under 3:1 against its ground |

## In CI

`npm run ergonomics`, after `npm run build`, plays the games of the run (`E2E_GAMES`, see [VISUAL_QA.md](VISUAL_QA.md)) at 360 x 640 with reduced motion, in light and dark: start, after inputs, with
the keyboard cursor, pause, each choice of each option, end. The end comes from `play.e2e.ts` when the game has one, otherwise from
generic inputs for some seconds. A game has 150 seconds in all. The column "Not covered" names each state that could not be checked.

The table is in the summary of each job and the full list, for all the jobs, in the `ergonomics` artifact. The contact sheet of the `visual-qa`
artifact shows the defects of each game and one picture with its boxes, which is also `<id>-phone-ergonomics.png` in the `browser-check` artifacts.

It only reports for now. `BLOCKING` in `e2e/ergonomics.spec.ts` makes a defect, or a state not covered, fail the build. Entries to review
never do. The tests of the tool itself always count.

## Limits

- It judges boxes, not the pixels of the letters: a shape in the empty corner of a box counts as a contact.
- The shape that holds a text is the topmost filled one under its centre that is large enough. A number drawn on a decoration,
  such as a flower, is reported although it can be intended.
- A panel drawn over a text and its surroundings is taken as intended. A shape that hides a badge entirely is therefore not found.
- The meaning of a shape is unknown: a grid, a shadow or a disabled button also shows up in `shape-contrast`.
- `duplicate` compares words. It does not see that "Fruits : 3" repeats "Score : 3".
- It sees the frames that the script reaches, not every position of a game.
- It checks neither the size of touch targets, which only the grid shows, nor the HTML of the shell.
- `PHONE_STAGE` in `src/ergo/check.ts` copies the room that the shell leaves to the canvas. A browser test fails when they differ.

A unit test can call `inspect` on the calls of `createRecordingRenderer`, with the metrics of `src/ergo/approximate.ts`. Sizes, contrasts and
duplicates are then exact, but not positions: node has no fonts. That is why no unit test judges the games.
