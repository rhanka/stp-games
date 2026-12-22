# Core API for game lanes

Complements [GAME_CONTRACT.md](GAME_CONTRACT.md). A game may import from `src/core/`, `src/gl/` and `src/gl3d/`, never from another game.

| Need | Import |
| --- | --- |
| Contract types | `../../core/contract` |
| `randomInt`, `shuffled` on top of `ctx.random` | `../../core/random` |
| `Color`, `Theme`, `Renderer` | `../../gl/types` |
| `withAlpha`, `mix` | `../../gl/color` |
| `signal`, `computed` | `@preact/signals` |
| Test helpers (test files only) | `../../core/testing` |
| `Renderer3D`, `Camera`, `SceneLook`, `MutableVec3` | `../../gl3d/types` |
| `createIsometricCamera`, `createPerspectiveCamera`, `approach` | `../../gl3d/camera` |
| `pickGround`, `pickCell`, `project` | `../../gl3d/picking` |
| `createRecordingRenderer3D` (test files only) | `../../gl3d/testing` |

## Input

- Arrows and the physical W, A, S, D keys (Z, Q, S, D on AZERTY) send the four directions. Enter and Space send `primary`.
  Backspace, X and the right mouse button send `secondary`. Key auto-repeat is filtered out.
- Escape and P belong to the shell (pause).
- One pointer at a time. `move` is also sent for a hovering mouse, without a `down` before it.
- A swipe is reported after its `pointer` `up`. A game that uses both taps and swipes acts on
  `up`, never on `down`, and compares the two positions to leave swipes out.
- The core consumes the touch moves that start on the canvas, so that the first tap after a fast swipe reaches its button.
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

## 3D scene

A game with a `render3d` is drawn in 3D. The shell calls `render3d(r3)`, then `render(r)` over the scene, on the same canvas:
`render` draws only texts and buttons, and must not call `clear`. `src/games/petit-saut/view3d.ts` is a full example.

```ts
const camera = createIsometricCamera(meta.view, { show: { width: 8, height: 1, depth: 8 } });
const LOOK: SceneLook = { fog: { near: 60, far: 120 } };

render3d(r3) {
  r3.begin(camera, LOOK);                                          // always first
  r3.box(0, -0.1, 0, 8, 0.2, 8, r3.theme.surface, 0.05);           // centre, size, colour, corner radius
  r3.shadow(1.5, 0, 0.5, 0.9, 0.9);                                // lies on the surface at height y
  r3.push();
  r3.translate(1.5, 0.3, 0.5);
  r3.rotateY(angle);
  r3.cone(0, 0, 0, 0.3, 0.6, r3.theme.pieces[0]);
  r3.pop();
},
input(event) {
  if (event.type === 'pointer' && event.phase === 'up') {
    const cell = pickCell(camera, event.x, event.y, { columns: 8, rows: 8 }); // row * columns + column, or -1
  }
}
```

- Units are metres, right-handed, y up, forward along -z, as in WebXR. Angles are in radians, counterclockwise.
  `x`, `y`, `z` is the centre of a shape. Cylinders and cones stand along y: turn a group to lay them down.
- Shapes: `box` (rounded with a radius), `cylinder`, `cone`, `sphere`, and `shadow`, a soft blob. There is no shadow map.
  Call order does not matter. An alpha below 1 is translucent and unsorted: keep it for a highlight or a ghost piece.
- Triangles per shape: box 12, rounded box 108, cylinder 60, cone 30, sphere 196. Use plain boxes for small details.
- One light: a horizontal surface keeps the exact colour of the theme, the faces turned away are darker.
- `createIsometricCamera` keeps a box in view at any angle: made for boards. `createPerspectiveCamera` takes a distance: made
  for a character. Create the camera with the game, not in `render3d`, because picking needs it too. Both accept an `area` of the view,
  which leaves room for buttons.
- Moving a camera: `follow(x, y, z, dt)` in `update` glides, `moveTo` jumps, `turnTo(yaw, pitch)` turns around the target.
  When `r3.reducedMotion` is true, call `moveTo` with the goal in `render3d`: a camera is part of the view, not of the rules.
- `project` gives the logical position of a point of the scene, to write a label over it in `render`. Nothing hides a 2D label.
- Budget: under 200 draw calls and 50,000 triangles. A scene uses at most 11 draw calls whatever its size, so count triangles
  and skip what is out of sight. The layer allocates nothing per frame; mix the colours of a game once per theme, not per frame.
- A lost context is handled as in 2D. A `Camera` is a list of eyes, so a headset could later give two of them.
- A game with both views names the option `vue`, with the choices `2d` and `3d` labelled 2D and 3D, and puts its scene in
  `view3d.ts`: the browser check then plays both, and the visual QA films both.

```ts
import { createRecordingRenderer3D } from '../../gl3d/testing';

const r3 = createRecordingRenderer3D(meta.view).record(game); // throws on a non-finite number or an open group
r3.shapes('sphere'); // position, size, colour in the world
r3.stats();          // { drawCalls, triangles, instances }
```

## Browser check

On each pull request, `e2e/games.spec.ts` plays the changed games and a small fixed set in Chromium, by touch at 360 x 640 and by keyboard
on desktop: generic inputs, pause, resume, exit, light and dark. A change of shared files adds a sample of the other games. Every game is played once a day. A game needs nothing for that. CI keeps the screenshots, and
the longest main-thread task of each test is in the summary of the run. A game with a `view3d.ts` is also played in 3D.

The same job reports texts that are hidden, cramped, too small, too pale or already shown by the shell. To see them over your game, add
`?debug=ergo` to the address, before the `#`: see [ERGONOMICS.md](ERGONOMICS.md).

A game can add `src/games/<id>/play.e2e.ts`, which plays a full round to its end. It default-exports a `PlayFullRound`, described in
`e2e/play.ts`; `src/games/aligne-4/play.e2e.ts` is an example. The seed of a test comes from its name, so a run always gets the same
rounds; `E2E_SEED=<number>` tries others. A script ends its round in 60 seconds at most. The script still reads the status or picks moves that work for any seed. Time is real:
a slow runner gives fewer inputs to a moving game.

The same run films a round of each game and measures how it plays: see [VISUAL_QA.md](VISUAL_QA.md). Export `byKeyboard` from `play.e2e.ts`, next to the
default export, to show that a round can also be finished with the keyboard.
