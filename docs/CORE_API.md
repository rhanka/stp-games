# Core API for game lanes

Complements [GAME_CONTRACT.md](GAME_CONTRACT.md). A game may import from `src/core/` and `src/gl/`, never from another game.

| Need | Import |
| --- | --- |
| Contract types | `../../core/contract` |
| `randomInt`, `shuffled` on top of `ctx.random` | `../../core/random` |
| `Color`, `Theme`, `Renderer` | `../../gl/types` |
| `withAlpha`, `mix` | `../../gl/color` |
| `signal`, `computed` | `@preact/signals` |
| Test helpers (test files only) | `../../core/testing` |

## Input

- Arrows and the physical W, A, S, D keys (Z, Q, S, D on AZERTY) send the four directions. Enter and Space send `primary`.
  Backspace, X and the right mouse button send `secondary`. Key auto-repeat is filtered out.
- Escape and P belong to the shell (pause).
- One pointer at a time. `move` is also sent for a hovering mouse, without a `down` before it.
- A swipe is reported after its `pointer` `up`. A game that uses both taps and swipes acts on
  `up`, never on `down`, and compares the two positions to leave swipes out.
- Positions can fall outside the view when the pointer leaves it during a drag.
- Before a pause, a hidden page or the end of the visit, the game receives `up` for each held action and `cancel` for the
  current pointer, at its last position. A key still held after the pause counts again only once pressed again.
- There is no `secondary` on a touch screen: draw a button of at least 44 CSS px when the game needs one.
  At 360 px wide, one logical unit is about `336 / view.width` CSS px, less when the height is the limit.

## Loop

- `update` stops while the game is paused and as soon as `outcome` is not null. The state that ended the round is
  drawn once, then again only on a resize or a theme change. Set `outcome` after the last animation, not before it.
- The status area has a constant height: three lines at 360 px, two from 640 px. Keep `status` under 100 characters.
- Options arrive complete: a missing or unknown choice is replaced by its default.
- An option can carry `when: { option: 'mode', value: 'ordinateur' }`: the game page shows it only while the option `mode`
  has the value `ordinateur`. The game still receives a value for a hidden option and ignores it. The other option must
  exist and have no `when` itself.
- When WebGL2 is missing or its context is lost, the shell pauses the round and says why. A game has nothing to do.
- `text` uses one flat colour, so colour emoji show as silhouettes: draw shapes instead.
- `r.reducedMotion` tells `render` to draw the end state of an animation.

## Help and tutorial

The shell shows every help text, above the canvas and at a constant height. Do not draw small help texts in the canvas.

- `hint`, optional in `GameInstance`, is the help of the moment: "Touche une tuile voisine.", or `''` for none. It appears under the
  status and is not announced, so `status` must be enough by itself. At most 60 characters, and 100 together with the status.
- `tutorial`, optional in `GameMeta`, is a list of three to six steps, as data. The shell plays them in the real game behind
  "Comment jouer". Without it, the shell shows `rules`. `src/games/aligne-4/tutorial.ts` is an example.

| Field of a step | Use |
| --- | --- |
| `text` | One French sentence, 60 characters at most |
| `keys` | The same gesture with the keyboard, same limits, shown on wide screens only |
| `start` | New game: `options`, `seed` (1 by default) and `prepared`. Without it, the current game goes on |
| `target` | Rectangle outlined over the canvas, in logical units |
| `action` | Completes the step when the game reports it. Without it, the player reads and presses "Suivant" |

The game receives two optional members in its context, only during a tutorial:

- `ctx.prepared` is the position to start from, as a string in a format chosen by the game. Prefer a list of moves replayed by
  `rules.ts`: the position is then always legal.
- `ctx.did?.('align')` names what the player has just achieved. Call it once the effect is visible, from the code that applies the
  rule and not from the one that reads the input, and never for a move of the computer. Names are free; unknown ones are ignored.

The next step comes 0.9 s after the action. "Suivant" is always available, "Refaire" sets the latest scene again, and
"Fermer" or Escape leaves. The tutorial has its own session without a `SessionPolicy`; a round paused behind it does not move.

Checklist for a game:

- [ ] Three to six steps, one idea and one gesture each, the goal of the game included.
- [ ] Each sentence names what to touch: the outline is not read by a screen reader.
- [ ] Each step also works when the previous ones were skipped; otherwise it has its own `start`.
- [ ] No step waits for a move of the computer or for luck: choose `options`, `seed` or `prepared`.
- [ ] One tap on the centre of `target`, or one swipe from it, completes each step that has an `action`.
- [ ] A test of the game completes the steps with the keyboard.
- [ ] Help texts drawn in the canvas moved to `hint` or to the tutorial.

`src/shell/games.test.ts` runs `checkTutorial` on every declared tutorial: lengths, targets, options, and each action in the real
game. It does not check the keyboard or the wording.

## Tests

`src/shell/games.test.ts` checks every game against the contract: metadata, each option, no `Math.random`, a stable `render`.

```ts
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import module from './index';

const game = module.create(createTestContext({ seed: 3, meta: module.meta, options: { mode: 'duo' } }));
press(game, 'primary');
tap(game, 40, 100);
advance(game, 1.5); // seconds
const r = createRecordingRenderer(module.meta.view);
game.render(r);
r.texts(); // strings drawn
r.calls;   // every drawing call
```

## Browser check

On each pull request, `e2e/games.spec.ts` plays every game of the built site in Chromium, by touch at 360 x 640 and by keyboard
on desktop: generic inputs, pause, resume, exit, light and dark. A game needs nothing for that. CI keeps the screenshots, and
the longest main-thread task of each test is in the summary of the run.

A game can add `src/games/<id>/play.e2e.ts`, which plays a full round to its end. It default-exports a `PlayFullRound`, described in
`e2e/play.ts`; `src/games/aligne-4/play.e2e.ts` is an example. Rounds are seeded at random, so the script reads the status or
picks moves that work for any seed.
