# 3D views of the existing games

One brief per game, each for one developer agent. The look, the camera, the materials, the limits of motion and the engine lots 1 to 9 are in
[3D_DIRECTION.md](3D_DIRECTION.md); read it first. Second version, 22 December 2026: every camera is seated and strong, and every game says why it reads as 3D at
first sight.

Sizes are CSS px on a phone of 360 x 640. (r) means read on a picture of the scene made with these very numbers; (computed) means computed again from the text by a
script.

| Order | Game | State | Needs | Better with | Size of the work |
| --- | --- | --- | --- | --- | --- |
| 1 | [Briques](#1-briques) | in 3D on `main` | 1 to 4 for its second pass | 7, 9 | 150 lines |
| 2 | [Cards: shared kit, Solitaire, Paires](#2-cards) | brief complete | 1 to 4, and 8 which this lane builds | 7, 9 | 550 + 400 + 300 lines |
| 3 to 9 | Aligne 4, Dames and Reversi, Serpent, Cascade, Démineur, Sudoku, Jardin des nombres | being rewritten for the new camera | | | |

## Common to every game

**Files.** `view3d.ts` draws the scene and holds its moving parts, `view3d.test.ts` tests it. `index.ts` gets the option `vue` (choices `2d` and `3d`, default `3d`),
a `render3d`, and a `render` that draws either the 2D game or the texts and buttons over the scene. Rules keep their numbers, and the 2D view stays as it is.

**What happened.** The scene needs to know *when* a thing happens. Until `ctx.emit` exists, the function of the rules that advances the round takes one more optional
argument, `tell: (event) => void`, and calls it with the names of [interactions.json](ontology/interactions.json) (branch `design/engine-principles`). Without it,
the rules do exactly what they do today. Briques does it already.

**Time.** The view advances its poses in `update(dt)`, never while drawing. Motions are visual: they never delay the rules, except where a brief says so. A pause
freezes them.

**Whole screen.** Once lot 4 is in, the scene covers the screen and the brief fits its camera to `r3.free`; before that, `free` is the whole view. `render` puts its
texts and buttons inside `free` too.

**Texts.** A 3D view adds no sentence. If a brief needs one, it gives it in French and in English.

**Tutorial.** A `target` of a tutorial step is a rectangle of the 2D view. In 3D the thing is seen elsewhere: the game gives `target3d(target)`, asked at each frame
while the step shows, or null while 2D is shown. A test checks that it holds the projected centre of the thing, and that a finger on its middle completes the step.

**Tests for every 3D view**, in Node with `createRecordingRenderer3D`:

1. *First glance.* `measureDepth` on the first frame at rest, with the ratio of the brief.
2. *Same story.* The same seed and the same gestures give the same `status`, `score` and `outcome`, step by step, in 2D and in 3D. Gestures are written as places of
   the board; a helper turns a place into a position on the screen with the camera of the view.
3. *Seen is picked.* For every target: project its centre and four inner points at its real height, press there, and check what was taken.
4. *Reduced motion.* Straight after an event, everything is drawn at its end; no spark, trail or ghost.
5. *Budget.* The fullest position of the game stays under the triangles and draw calls of the brief.
6. `render` never calls `clear` in 3D; light and dark themes both draw.

**Pictures.** "Image", in the settings of a game in 3D and in the sheet of the pause, has three choices, kept on the device for this game alone (`stp-games.image.<game>`), and called "Pictures", Auto, Beautiful and Smooth in English:
Auto measures the device, Belle stays on `high`, Fluide stays on `low` or under it. `?debug=images` in the address counts what is really drawn:
[ERGONOMICS.md](ERGONOMICS.md).

### A game that needs 60 pictures per second

A game of fast action gives `scene: FluidRenderer` (`src/gl3d/fluid.ts`) instead of `SceneRenderer`. It comes with the game, not with the 3D part, so the others do
not carry it. On a good device it draws exactly what `SceneRenderer` draws. Under `high`:

| Step | Level | Canvas, each side | What the picture loses |
| --- | --- | --- | --- |
| 0 | high | 1 | nothing |
| 1 | medium | 1 | half the comparisons of a shadow; what is `under` stands still and leaves no shadow |
| 2 | medium | 0.8 | sharpness |
| 3 | low | 0.8 | shadows of what moves, fewer sides and small things; the scenery keeps its light and its shadows |
| 4 | low | 0.62 | sharpness |
| 5 | plain | 0.62 | the lights |

- **The still picture.** The models shown by `still` outside any group are drawn once, with their depth, in a picture a little larger than the canvas. A frame lays it
  down, then draws the rest over it. The camera may push, zoom and move by a few hundredths: the picture is moved with it. Any other move of the eye draws it again in one
  frame: such a camera wants `SceneRenderer`. The picture has four samples for each pixel, and `blitFramebuffer` resolves both its colour and its depth: OpenGL ES 3.0.6,
  section 4.3.3, allows it for the same format and the same rectangle. The first picture, then the first one in bands, are looked at once for each size of the canvas: when they are
  empty, the device draws everything at each frame. The page never waits for that answer (a buffer, a fence, and the answer read in a later frame): the wait was the longest
  stop of a round. The first picture is shown meanwhile, so a device that refuses it can show a few empty frames, once in each round; the first one in bands waits for its answer. The depth is put back by 0.0006 at most, 3 cm here, so that a shadow stays over the floor: a ball behind a rail stays there.
- **What the game does.** `r.keeps` says that the picture is there: the pinball then shows at low the scenery on both sides. `look.whole`, `look.stage` and one eye on the whole view, or nothing is kept. `r.under(state, draw)` for what stays where it is without being a
  model: veils, halos of the sun, a floor. It is drawn again when `state` changes, and must not count on moving.
- **A light that changes** (`look.mood`, the fog, a lamp by more than 12%, `state`, and `look.shadows` at medium) draws the picture again in 8 bands, one for each frame, copied together after the last one, then
  the new one takes the place of the old one in 10 frames, or at once for a player who asks for less motion. A lamp that flickers by more than that keeps the device busy for nothing.
- **The choice** (`src/gl3d/fluidMeter.ts`). Four frames to warm up, a look at eight, or at three that are very long, then at thirty, without their two longest: an average above 1.14 turns of the
  screen, 19 ms at 60 Hz, goes at once to the first step that should hold, never to 30 pictures per second on a screen that shows more. The pace of a slower screen (50 Hz, or 30
  when the device saves its battery) is learnt while nothing is drawn: on the first page of the game, and after a round. When it changes during a round, the step can go down.
  The step is kept for each game (`stp-games.3d-quality.<game>`), and a first visit starts at 0, or at the level that
  the games without steps have found on this device (`stp-games.3d-quality`), read and never written here. After a fluid round of one second or more, the next one tries half of the way up;
  once a try has failed, only the step above, more and more seldom.
- **Never in the middle of an action.** A new level builds models and shaders, which stops the picture for a moment. `r.settled` is false until the step is known: the game shows
  itself at once, and lets nothing go meanwhile, for two seconds at the most, or four frames when they are longer still. `r.busy = true`, written in each frame that has something on its way, keeps the step; one that has to go
  down waits for a frame without it, and a better one is only tried at the start of a round. The pinball does both (`src/games/flipper/start.test.ts`): a launch asked too early leaves as
  soon as it can. A game that writes neither is changed at once, as before.
- **Things that glide.** `between(ahead)` of a game comes before each frame with the seconds since the last update: draw a ball between its last two places, and a thing under
  the hand a little ahead of it.

### The same for a camera that goes forward

Such a scene has nothing to keep in a picture, and the game often writes over it. It gives `scene: ScaledRenderer` (`src/gl3d/scaled.ts`): **Petit Saut**. The canvas has the
pixels of the best level at every step, so texts and buttons stay sharp and nothing on the page changes its size. The scene alone is drawn beside the canvas, with four samples
for each pixel, then laid on the canvas under the 2D shapes; under the first step, this picture is smaller. The canvas has one sample for each pixel (`beside`): four of them, for a picture
that is smooth already, cost 6 ms without a graphics card. The 2D shapes have smooth edges of their own, and `poly` gets a hair around it there. A device that refuses the picture draws
on the canvas.

| Step | Level | Scene, each side | What the picture loses |
| --- | --- | --- | --- |
| 0 | high | 1 | nothing |
| 1 | high | 0.72 | sharpness of the scene |
| 2 | medium | 0.72 | half the comparisons of a shadow |
| 3 | low | 0.72 | the shadows of the maps |
| 4 | low | 0.6 | sharpness of the scene |
| 5 | plain | 0.55 | the lights |

- The share is that of the 1.1 million pixels that a canvas can have, not of the level: a phone, whose screen is small, has 1.2 pixels for one of the page at step 3, for 1.25 before.
- The choice is that of the pinball, `FluidMeter`, with this list of steps. `most` on a step says which frame is still good enough there: 40 ms at step 4, so that a phone
  that shows 25 pictures per second keeps its lights.
- `src/gl3d/stepped.ts` holds what both renderers do with a step, `src/gl3d/offscreen.ts` the pictures beside the canvas.
- A game that draws less at a lower level keeps what is already seen, and draws less of what comes: `dressed` in the view of Petit Saut.
- Order matters where a scene is one batch of boxes: near things first, and what hides before what is hidden. `fillOf` in `src/gl3d/testFill.ts` counts the pixels.

## 1. Briques

**On `main`** since the merge of `briques-3d`, built from the first version of this brief: the source is now `src/games/briques/view3d.ts`. Its camera stays: 60° and
`fov` 40° give a far edge at 0.75 of the near one, fronts of 5 to 10 CSS px, and a bed that takes the whole width.

**Second pass**, once lots 1 to 4 are in. Nothing changes in the rules, the places, the events or the touch.

| Part | Now | Second pass |
| --- | --- | --- |
| Rails; lawn; soil | plain colours | `varnish` `6b3f28`; `grass` `83a04c` and `779648` in turn, for the stripes; `earth` |
| Bricks; their marks | rounded boxes | `enamel`, bevel 0.06; marks sunk by 0.02 instead of raised |
| Ball | sphere with a band | `steel`: it mirrors the sky and the bricks tint nothing; the band stays, it shows that the ball rolls |
| Paddle | boxes | `enamel`, ends in `brass`; a glow of 0.3 for 120 ms when it is hit |
| Flowers | cylinders | petals are thin plates of `leaf`, bent up by 25°; stems are tubes |
| Broken brick, garden cleared | cubes | `spark` of lot 9; a lamp of 0.6 for 150 ms at the last brick |
| Around the frame | one plain colour | place `garden`, mood `golden`: a path of slabs on the near side, bushes and a watering can behind the far rail, sky above |
| Soft discs under things | drawn | gone with the real shadows; the ball keeps its own, it is how its place is read |

`free` replaces the fixed `DISTANCE`: `fitPose` on the four corners of the frame, with the same pitch and convergence 0.75.

## 2. Cards

| Solitaire, in the evening | Paires, by day |
| --- | --- |
| ![Cards in seven columns on a green mat, families on a sloping wooden shelf, a thick stock, a run in the air above its shadow, a lit lamp](design/3d/solitaire-evening.jpg) | ![Thick wooden tiles in a tray: two of them float, turned to the eye, with a cat and a fish and their names](design/3d/paires-day.jpg) |

Both pictures use the numbers below, at 360 x 640 CSS px (r). The table, its lamp and its books are those of the chess game: `places/table.ts`, mood `evening` in the
dark theme and `day` in the light one. Paper and wood keep their colours in both themes: the light of the room makes the difference.

**Order of the work, for one lane.** (1) Layouts, poses, motions, picking and their tests: nothing here needs a graphics card, so it starts now. (2) Lot 8, pictures
and sheets, once lots 1 to 3 are in. (3) The two scenes. They need lots 1 to 4; without lot 7 the table is bare, without lot 9 there are no sparks, and nothing else
changes.

### 2.1 Shared kit, `src/gl3d/cards/`

A game may not import another game, so what both share lives beside the board layer. It knows no rule and no suit.

```ts
/** Centre in metres; then, from the outside in: spin around y, tilt around x, turn around its long side. */
export interface CardPose { x: number; y: number; z: number; spin: number; tilt: number; turn: number; bend: number; size: number }
// tilt > 0: far edge higher. turn 0: face up, PI: face down. bend: height of the middle above both short edges. size: 1 at rest.

export interface CardShape { width: number; length: number; thickness: number; radius: number; bevel: number; rows: number }
export const PLAYING_CARD: CardShape = { width: 1, length: 1.375, thickness: 0.035, radius: 0.12, bevel: 0, rows: 7 };   // paper: it bends; 120 triangles
export const TILE: CardShape = { width: 1, length: 1.3, thickness: 0.2, radius: 0.13, bevel: 0.028, rows: 1 };           // wood: it does not; 192 triangles

export function drawCard(r3: Renderer3D, mesh: SheetMesh, pose: CardPose, front: number, back: number, edge: Color, glow?: number): void;
export function drawMark(r3: Renderer3D, mesh: SheetMesh, pose: CardPose, mark: 'legal' | 'aimed' | 'picked' | 'cursor'): void;
export function drawPile(r3: Renderer3D, mesh: SheetMesh, back: number, count: number, x: number, z: number): number;    // height of its top

/** A card at rest whose far edge is at `z`. */
export function lay(out: CardPose, shape: CardShape, x: number, z: number, tilt: number): void;
export function fly(out: CardPose, from: CardPose, to: CardPose, t: number, arc?: number): void;                         // t from 0 to 1
export function page(out: CardPose, from: CardPose, to: CardPose, t: number): void;
export function turnOver(out: CardPose, from: CardPose, to: CardPose, t: number): void;

/** The card seen under a point, the nearest to the eye. `u`, `v`: 0 to 1 from its far left corner. */
export function cardAt(camera: Camera, shape: CardShape, poses: readonly CardPose[], x: number, y: number, out: { index: number; u: number; v: number }): boolean;
```

**Laying.** `y = length / 2 · sin(tilt) + thickness / 2`, `z + length / 2 · cos(tilt)`: the near edge touches the cloth, the far edge is in the air. Cards laid like
that, each one `step` nearer than the last, never cross each other as long as `step · sin(tilt)` is not under the thickness: a column needs no stacking order.

**A mark is a larger card under the card:** same mesh, no picture, same pose, 0.02 lower along its normal.

| Mark | Size | Colour, glow | And |
| --- | --- | --- | --- |
| `legal`: a place that takes the cards | 1.07 | `38b6e8`, 0.2 | |
| `aimed`: the one they go to | 1.11 | `38b6e8`, 0.55 | the light band of the 2D view, on the cloth |
| `picked`: cards about to move | 1.07 | `f2c14e`, 0.4 | they rise by 0.12 |
| `cursor` of the keyboard | two of them: 1.06 and 1.13 | `1d212b`, then `fdf8ec`, 0.4: seen on any cloth | it rises by 0.12 |

**Pile:** slabs of three cards, 0.035 per card, each slab moved by up to 0.017 and turned by up to 1° from a fixed table, edges `e9dfca` and `d8ccb4` in turn, a real
card on top.

**Motions.** `io` is a cubic ease in and out, `out` a cubic ease-out.

| Motion | Pose at `t` | Duration |
| --- | --- | --- |
| `fly` | `io` between both poses; height plus `arc · 4t(1 - t)`, `arc` = 0.35 + 0.12 per metre of way, 1.1 at most; tilt plus 8° and bend plus 0.05, both times `sin(PI t)` | 300 ms |
| `page`: from a pile to the place beside it | `a = PI · io`: turn `PI - a`, x at `(1 - cos a) / 2` of the way, height plus `sin a · (width / 2 + 0.1)`; the left edge goes over the top, as a page | 320 ms |
| `turnOver`, in place or on the way | turn with `io`; height at least `width / 2 · abs(sin turn) + 0.08`, so that no edge goes through the table | 280 ms |
| rise into the hand | `out` | 90 ms |
| landing | on a slope, a card lands 0.06 too high and slides to the lip; paper loses its bend; both with `out` | 120 ms |
| refused | spin of plus and minus 3°, twice, without leaving the table | 350 ms |

A flight starts from the pose drawn at that instant, never from a place of the layout: a card caught in the air goes on from there. The view keeps the last pose of
each card, changes it in `update`, and `render3d` only draws.

**Pictures** (lot 8): one texture for a game, painted once by the 2D renderer for a language, then kept. Cells of 128 pixels for one metre, or 192 when a card is
wider than 140 pixels of the screen; 8 pixels of the colour of the edge around each cell, and three smaller levels at most: without them, neighbours show at the rim.

```ts
// src/gl3d/pictures.ts
export interface Pictures { count: number; width: number; height: number; version: string; paint(r: Renderer, index: number): void } // origin at the top left of a picture
// Renderer3D gains
pictures(set: Pictures): void;                                                       // once a frame, before the first use
picture(index: number, x: number, y: number, z: number, width: number, depth: number): void;                 // lies flat, looks up
/** At the origin of the group. -1: no picture, `edge` on the whole face. */
sheet(mesh: SheetMesh, front: number, back: number, edge: Color, bend?: number, glow?: number): void;
```

**Traps**

- The lamp stands behind the cards: the far edge of a card throws no shadow on the one it covers. Without a line of 0.9 unit around each face, white cards of a run
  melt together (r).
- Paper takes a lot of light: `b81f28`, a normal card red, falls to 3.3:1 under the lamp. The inks below keep 4.7:1 and more, in both moods, lying, on the shelf and
  in the hand (computed).
- No gloss on a face, 0.22 on a back: the light then runs over a card that turns.
- The renderer never receives the face of a hidden card: draw the back on both sides until its turn starts. Otherwise a tilted card, or the recorded scene, gives the
  answer away.

**Tests of the kit:** `fly`, `page` and `turnOver` start and end on their poses; every sixtieth of a second no corner is under the cloth; `cardAt` finds the centre
and four inner points of every card of a column at every step from 0.2 to 0.8; a pile of 24 is 0.84 high; both meshes are closed and keep their number of triangles.

### 2.2 Solitaire

**What it becomes:** a stitched mat on the wooden table, a thick stock, a sloping shelf that shows the families to the eye, columns that come towards the player,
cards that fly.

**Why it reads as 3D at first sight:** the stock is a block, the shelf leans, the deal crosses the table in the air, and far cards are a quarter smaller than near
ones. **Computed**: far edge / near edge 0.74; side of a full stock 21 CSS px; shelf 63 high; the mat takes the whole width.

**Scene.** The cloth is at 0, `z` = 0 is the far edge of the first card of a column, `x` = 0 the middle of the fourth. `X(c) = (c - 3) · 1.0833`.

| Thing | Where, how large | Material, colour |
| --- | --- | --- |
| Mat | x ± 4.12, z from -2.55 to 9.72, corners 0.5, 0.07 thick; a line 0.035 wide, 0.17 inside | `felt` `2f6b4f`; `cloth` `86b295` |
| Embroidery | picture of 5.2 x 3.5 at z = 7.05: a hedgehog between the four suits, in an oval, 20 % of the way to `9fc7ac` | `felt` |
| Shelf | from x = -2.79 to 3.87. Section, from its foot at z = -0.42 backwards, `back,height`: 0,0 0,.29 .09,.29 .1,.13 1.5,.94 1.5,1.07 1.64,1.07 1.64,0 | `varnish` `4a2b1e` |
| On its slope of 30° | cloth; a bar 0.09 wide between the waste and the families; on each empty place the suit in relief, 0.62 high, 0.05 thick | `felt` at 62 %; `varnish`; `brass` |
| Room | lamp at (-3, -6.1); books, 0.92, at (0.4, -5); cup, 0.9, at (3.5, -4.7) | `places/table.ts` |

- **Columns:** `lay(X(c), z, 10°)`, bend -0.02. Steps of 0.8 for a card face up and 0.26 face down, squeezed as in 2D, down to 0.57 and 0.2 for the longest column
  there is, six hidden cards and thirteen others, which ends at 9.4.
- **Shelf:** the card at height `h` of its pile is at `X(c)`, `0.16 + 0.748 sin 30° + h cos 30°`, `-0.52 - 0.748 cos 30° + h sin 30°`, tilt 30°. Waste at column 1
  (three cards: 0.54 apart to the right), families at 3 to 6. Each card adds 0.035.
- **Stock:** `drawPile` at X(0), z = -1.28. Empty: its outline and the round arrow, as a picture on the cloth. The number of cards left is drawn by `render`, on a
  disc over the top of the pile.

**Camera:** pitch 54°, target (0, 0, 3.6), convergence 0.70 on 11.4 m, so `lens` 0.0527. Points to keep in view: (±3.815, 0, 0), (±3.815, 0, 9.4), (±3.815, 1.05,
-1.9). Area: `free` less 6 on each side, 8 on top and 76 at the bottom, where `render` draws the three buttons of today. `anchor` 1.

| CSS px at 360 x 640 | 2D | On the shelf | First row | Near end |
| --- | --- | --- | --- | --- |
| Width of a card | 44.8 | 33 | 34 | 45 |
| Capital of its index | 12 | 12 | 10 | 16 |
| Strip of a covered card; the smallest there can be | 28; 21.5 | | 20; 15 | 32; 22 |

A phone of 360 x 560 gives the same sizes: the room above the mat shrinks first. A wide screen, 640 units high, gives cards of 41 to 55; a free area of 360 x 440
only, 31 to 42.

**Faces for 3D**, `print.ts`, in units of a card of 48 x 66: a larger index, and nothing else in the strip that stays visible.

| | |
| --- | --- |
| Paper; line around it | `fbf5e8`; `b9ad97`, 0.9 wide. Corner 5.2 |
| Rank | bold, capital 17.2 high, left at 4.2, foot at 22.4; "10" squeezed to 88 %, left at 2.6 |
| Suit | 17.5 high, centre (37, 13.6) |
| Large suit | 25 high at (24, 48.5); ace 31 at (24, 46.5) |
| Jack, queen, king | their suit with a face, 23 high at (24, 52.5), cap, flower or crown in `d9a441`: all of it below 38.4, where the next card begins |
| Inks | `901820` and `1d212b` |
| Under two cards of the waste, with three cards | a second set of 52: the suit, 17 high, under the rank at (12.5, 35) |
| Back | border `f3e6cc`, panel `1f4e79` with a fine lattice, a rosette of eight petals in `f3e6cc` and `d9a441` |

**In the code.** `layout.ts` becomes `createLayout(metrics)`: same functions, two sets of numbers, still in units of 1/48 m.

| | `left` | `pitch` | `TABLEAU_BOTTOM` | `UP_STEP` | `DOWN_STEP` | `FAN` | Buttons at |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2D | 3 | 51 | 462 | 30 | 12, 6 | 25 | 468 |
| 3D | 0 | 52 | 533 | 38.4 | 12.5, 9.6 | 26 | `free.y + free.height - 56` |

`table3d.ts` turns a place of the layout into a pose: `z = (y - 82) / 48` for a column, the shelf or the stock for the top row. `index.ts` gets the option `vue`,
reads its layout from a variable, takes `FLIGHT` = 0.3 in 3D, calls `view.advance(dt, scene)` in `update`, and passes touches through two functions of the view:

- `touch(x, y, out)`, when the finger lands. `cardAt` on all cards seen, the stock (a box) and the empty places of the shelf; the point of the thing that was hit
  becomes a point of the *layout*: `x = place.x + 48 u`, `y = place.y + 66 v`. Nothing hit: the point of the cloth under the finger. `isStock`, `sourceAt` and the
  help of 24 units then work as they do today.
- `over(x, y, out)`, for a drag: the point of the plane 0.1 above the cloth, so that the run follows smoothly. To aim, project the centre of its first card and give
  that point of the screen to `touch`, without the run itself.

| Trigger, already in the code | What is seen | Duration |
| --- | --- | --- |
| Start | the camera arrives while cards leave the top of the stock in high arcs (0.5), with a spin from -20° to 0; the last of each column turns over as it lands | 22 ms apart, 300 ms each |
| Finger down on cards | they rise by 0.12 with their mark; the best place lights up | 90 ms |
| Finger moves 10 units | the run rises to 0.95 as one block, tilts by 16° towards the eye, leans by up to 11° against its speed; its shadow stays on the table and says where it would land | 90 ms, then follows |
| Tap or drop on a column | `fly`; the cards of a run 20 ms behind one another | 300 ms |
| Tap on the stock | `page`; with three cards, 50 ms apart; the pile goes down | 320 ms |
| Stock made again | the whole waste turns over as one block and goes back | 320 ms |
| Hidden card uncovered | `turnOver`, once the run has left | 280 ms |
| To a family | `fly`, then it slides to the lip | 300, 120 ms |
| Released elsewhere; undo | `fly` back | 300 ms |
| No place for it | refused | 350 ms |
| « Ranger » | cards leave every 120 ms, as today: two or three are always in the air | 300 ms each |
| Won | the families leave the shelf in four ribbons and open as four fans on the mat, turned to the eye, ace on the left | 22 ms between cards, 40 between families, 420 each |

![On the left, four ribbons of cards fly from the shelf; on the right, four fans lie open on the mat](design/3d/solitaire-win.jpg)

A fan: 13 cards on a circle of radius 1.25 around (±1.88, z), z = 3.6 for the reds and 7.6 for the blacks, from -54° by steps of 9°, the whole leaning by 26°; each
card 0.03 above the last. It is finished 0.8 s after the win, inside the 1.3 s of today: rest and end panel come after. No shower of bouncing cards: that picture
belongs to a well-known product.

**Into 2D and back:** the clock of section 2.4 of the direction. Places go from one layout to the other in a straight line, tilts and heights go to 0, the shelf
sinks into the table, `render` appears at the end. The view is a function of one number from 1 to 0, so both ways are the same code. No turning around the table:
`pitch` and `yaw` stay where they are.

**Does not change:** rules, statuses, hints, search, automatic finish, keyboard, undo, buttons, and the 2D view.

**Reduced motion:** no arrival, no flight, no bend, no lean; cards are at their place on the next frame, the run follows the finger flat at 0.95, a won game shows
its four fans at once.

**Tests:** the scenarios of `index.test.ts` run in both views through one helper, `touchAt(place)`, that projects a place of the layout. On 200 positions of seeded
play, for a free area of 360 x 552, 360 x 440 and 1138 x 552: the middle of every visible strip, of the stock and of each family takes that very source; no index is
less than 9 CSS px high; nothing leaves the area. A hidden face never reaches the recorded scene. The first frame at rest passes `measureDepth`. Budget: 20,000
triangles with the room, 25 draw calls.

### 2.3 Paires

**What it becomes:** thick wooden tiles in a tray. A touched tile rises, turns over in the air and shows its picture and its name to the eye, larger than it was.

**Why it reads as 3D at first sight:** the tiles have a side, the tray has walls, two tiles float over their shadows. **Computed**: far edge / near edge 0.72; side
of a tile 9 to 7 CSS px with 12 tiles, 7 to 5 with 24; the tray takes 96 % of the width.

**Scene.** The cloth is at 0, the origin is the middle of the tray. A cell is 1.12 x 1.46: `x = (col - (cols - 1) / 2) · 1.12`, `z = (row - (rows - 1) / 2) · 1.46`,
plus 0.015 at most and 1° from a fixed table. Same rows and columns as in 2D.

| Thing | Where, how large | Material, colour |
| --- | --- | --- |
| Cloth of the tray | half sizes `hx = 0.56 cols + 0.1`, `hz = 0.73 rows + 0.08` | `felt` `7a3b46` |
| Walls | 0.2 wide, from the table (-0.12) to 0.24, bevel 0.06 | `varnish` `6b3f28` |
| Hidden tile | centre at 0.104, turn PI; edges `e0b57e`, `varnish` with gloss 0.3 | `TILE` |
| Open tile | tilt 30°; size 1.14, 1.22 or 1.34 for 12, 16 or 24; centre at the height `h = 0.24 + 0.325 size`, on the line from the centre of its cell to the eye | |
| Found tile | centre at 0.18, tilt 7°, edges `3fa866`; on its far right corner a green coin, radius 0.17, with its tick | `enamel` `2f8f57`; `fdf8ec` |
| Room | lamp, 0.9, at (-hx - 0.1, -hz - 3.2); books, 0.75, at (0.7, -hz - 2.4) | `places/table.ts` |

"On the line to the eye": with `E = (0, sin 54° / lens, cos 54° / lens)`, the centre is `cell + (E - cell) · h / E.y`. An open tile then covers its own cell and 15 %
of its neighbours, evenly.

**Camera:** pitch 54°, convergence 0.72 on `2 hz + 0.4`. Points: the four corners of the walls, at 0.24, and (0, 0.9, -hz). Area: `free` less 8 on each side, 60 on
top for the header of `render`, 12 at the bottom; `anchor` 0.75.

| CSS px at 360 x 640 | 2D | Far row | Near row | Open tile, the longest word |
| --- | --- | --- | --- | --- |
| 12 tiles | 80 x 104 | 65 x 61 | 82 x 96 | 79 to 99 wide, letters of 17 |
| 16 | 59 x 76 | 51 x 48 | 64 x 75 | 66 to 83, letters of 14 |
| 24 | 59 x 64 | 50 x 46 | 65 x 78 | 70 to 91, letters of 15 |

**Pictures**, 100 x 130 units on `fbf5e8`: for each face of the deck, one with its name (`drawFace` of `art.ts` at (50, 49), unit 57; name in bold `1d212b`, 25 or as
large as 90 units allow, foot at 117) and one without (at (50, 65), unit 66) for found tiles; one back, in the colours of the playing cards, with four small flowers
around the rosette.

| Trigger | What is seen | Duration |
| --- | --- | --- |
| Start | tiles fall into the tray from 1.6, diagonal after diagonal; one rebound of 8 %; any touch puts them all down and counts | 30 ms apart, 260 ms each |
| Finger down on a hidden tile, or Enter | `fly` and `turnOver` together, to the open pose | 320 ms |
| Second tile, a pair | once it is there, both hop by 0.25; their edges turn green; they lie down as found tiles; the coin falls on each; 10 sparks | 200, 120, 300, 120 ms |
| Second tile, not a pair | both stay in the air for the 2.5 s of the rules, then turn back, 60 ms apart | 300 ms |
| Next player | the pill changes, as today. Nothing moves in the scene | |
| Last pair | every tile hops by 0.3 along the diagonals | 40 ms apart, 280 each |

`FINISH_VISIBLE_SECONDS` goes from 0.3 to 1.4 in **both** views, so that the last pair is seen: the only number of the rules that changes. The next tile can be
touched while others still move: rules first.

**Input:** `indexAt` becomes `pickThing` on the tiles as boxes, hidden ones useful. So a touch on the part of an open tile that covers a hidden one takes the hidden
one. The header is drawn over the scene and takes no touch. The status line inside the canvas is not drawn in 3D: the shell already shows it.

**Does not change:** rules, deck, words, turns, scores, keyboard and its cursor.

**Traps:** a tile of the 24 is 46 px high in the far row, seen from the seat: do not raise the camera, the open tile is there to be read. Two open tiles side by side
overlap by 10 %: the last one opened is drawn 0.1 higher.

**Tests:** for 12, 16 and 24, with no tile or any tile open, every hidden tile is picked back at its centre; letters of the 36 French and English names are 12 CSS px
or more; hidden faces never reach the recorded scene, at any time, for 50 seeds; a tile touched during the opening turns over; `measureDepth` on the first frame at
rest. Budget: 15,000 triangles with the room, 20 draw calls.

