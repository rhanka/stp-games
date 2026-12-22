# 3D views of the existing games

One brief per game, each for one developer agent. The look, the materials, the motion limits and the engine lots A to G are in
[3D_DIRECTION.md](3D_DIRECTION.md); read it first. Written on 22 December 2026 against `main` at `88a03bf`.

Sizes are CSS px at 336 x 494, the canvas of a phone of 360 x 640. (r) means read on a picture of the scene made with these very numbers.

| Order | Game | First view | Needs | Better with | Size of the work |
| --- | --- | --- | --- | --- | --- |
| 1 | [Briques](#1-briques) | 3D | A | B, C, F | about 450 lines |
| 2 | [Cards: shared kit](#2-cards), then Solitaire and Paires | 3D | A, D | B, C, F | 450 + 350 + 300 lines |

## Common to every game

**Files.** `view3d.ts` draws the scene and holds its moving parts, `view3d.test.ts` tests it. `index.ts` gets the option `vue` (choices `2d`
and `3d`, default `3d`), a `render3d` only for `3d`, and a `render` that draws either the 2D game or the texts and buttons over the scene.
Nothing else moves: `rules.ts` keeps its numbers, and the 2D view stays as it is.

**What happened.** The scene needs to know *when* a thing happens. Until `ctx.emit` exists, the function of the rules that advances the
round takes one more optional argument, `tell: (event) => void`, and calls it with the names of
[interactions.json](ontology/interactions.json) (branch `design/engine-principles`). Without it, the rules do exactly what they do today.

**Time.** The view advances its poses in `update(dt)`, never while drawing. Motions are visual: they never delay the rules, except where a brief
says so. A pause freezes them.

**Texts.** A 3D view adds no sentence. If a brief needs one, it gives it in French and in English.

**Tests for every 3D view**, in Node with `createRecordingRenderer3D`:

1. *Same story.* The same seed and the same gestures give the same `status`, `score` and `outcome`, step by step, in 2D and in 3D. Gestures
   are written as places of the board; a helper turns a place into a screen position with the camera of the view.
2. *Seen is picked.* For every target: project its centre and four inner points at its real height, press there, and check what was taken.
3. *First glance.* The far edge of the play area is narrower than the near edge by the ratio of the brief, and the front face of what one
   acts on is 3 CSS px high or more.
4. *Reduced motion.* Straight after an event, everything is drawn at its end; no spark, trail or ghost.
5. *Budget.* The fullest position of the game stays under the triangles of the brief, and 60 draw calls.
6. `render` never calls `clear` in 3D; light and dark themes both draw.

## 1. Briques

**What it becomes:** a garden bed in a wooden frame, seen from a chair. A mown lawn whose stripes run away from the player, enamel blocks that
stand on it, a steel ball that rolls, a paddle, six flowers at the near end. The principles say 2D for this game, because one judges an
angle. The owner asks for more, and the angle survives: walls, stripes and paths converge together, so a rebound still reads against its
wall, and the tilt changes an angle by 4° at most. 2D stays one tap away.

### Scene

`meta.view3d = { width: 336, height: 494 }`: the field then uses the whole width of a phone, not 278 px. One metre is 20 logical units of the
rules. Only two functions convert: `sceneX = (x) => (x - 180) / 20` and `sceneZ = (y) => (y - 350) / 20`.

**Camera:** pitch 60°, `fov` 40°, yaw 0, distance 41.07 m, target (0, 0, 0.11), fixed. The paddle is then at y = 420, 0.955 px per logical
unit, and the back rail starts at y = 51 (r).

| Part | Shape, in metres | Colour, gloss |
| --- | --- | --- |
| Lawn | box from y = 56 to y = 600 of the rules, top at height 0 | ground, hue `pieces[4]` |
| Stripes | every second eighth of the width, 0.004 thick | pattern of the ground |
| Rails | boxes 0.7 wide, top at 1.3, radius 0.18; their inner faces are exactly at x = 16, x = 344 and y = 64 | wood |
| One-hit brick | `w / 20` x 0.62 x `h / 20`, radius 0.15 | `mix(piece, raised, 0.2)`, 0.4; two discs of radius 0.12, one near, one far, as on a domino |
| Two-hit brick | the same, 1.0 high | piece, 0.4; two bars of 0.95 x 0.05 x 0.13 across |
| Ball | sphere of radius 0.4, centre at 0.4, with a paler band 0.08 wide so that rolling shows | `text`, or `inverse` in the dark theme, 0.9 |
| Paddle | `paddleWidth / 20` x 0.64 x 0.7, radius 0.3; two ends 0.4 long, a little thicker | `accent`, 0.4; ends `mix(accent, raised, 0.6)` |
| Aim, in `ready` | a flat bar and a V lying on the lawn, along `launchAngle`, 1.7 long | `accent` |
| Flowers | three on each side in front of the lawn, 0.7 high, tipped by 30° towards the player: six discs around one | `pieces` 7, 1, 6 and 0, 2, 5; heart `pieces[5]` |

A far brick shows 21 x 13 px of top and 6 px of front, a near one 24 x 17 and 5; two-hit bricks show 8 to 10 px of front (r). In 2D a
brick has 22.6 x 18.5. The paddle has 73 px, against 59.

**Over the scene**, drawn by `render` at its own places: score left at (12, 18), 17 px; balls right at y = 18; name of the level centred at
y = 41, 13 px; message box { 34, 250, 268, 84 }; launch button { 58, 440, 220, 48 }, below the paddle.

### Motion

`stepGame(state, dt, tell)` reports, with the place and the velocity of the ball *before* the rebound:

```ts
type BrickEvent =
  | { type: 'hit'; what: 'rail' | 'paddle'; x: number; y: number; vx: number; vy: number }
  | { type: 'changed'; brick: number; x: number; y: number; vx: number; vy: number } // two-hit brick, first hit
  | { type: 'removed'; what: 'broken'; brick: number; x: number; y: number; vx: number; vy: number }
  | { type: 'noted'; what: 'launched' | 'ball-lost' | 'cleared' | 'next-level' };
```

| Trigger | What is seen | Duration |
| --- | --- | --- |
| Start, `next-level` | Bricks fall from 4 m, far rows first, 28 ms between rows and 8 between columns, one rebound of 8 % | 700 ms at most; `launched` ends it |
| Every step in `playing` | The ball rolls: `roll += speed * dt / 0.4` around the axis across its path. Three paler ghosts behind it, as in 2D | continuous |
| `hit` rail | 4 sparks at the contact, colour of the wood | 450 ms |
| `hit` paddle | The paddle sinks by 0.12 and comes back; 4 sparks | 120 ms |
| Paddle moving | It leans by 4° at most towards its movement | follows the speed, 80 ms |
| `changed` | The top layer breaks off: height 1.0 to 0.62, marks change; the brick rocks by 3° away from the ball, 30 % brighter for 150 ms; 4 sparks | 160 ms |
| `removed` | A ghost of the brick jumps by 0.6 the way the ball was going, tips by 70° and shrinks to nothing; 10 sparks | 220 ms |
| `ball-lost` | The ball goes on over the end of the lawn and drops among the flowers; its slot empties; a new ball grows on the paddle | 180 ms |
| `cleared` | The flower of this level opens, from a bud to full size; 24 petals fly from the last brick; nudge of the camera | 500 ms, inside the 1.3 s of the rules |
| `won-pending` | The six flowers hop one after the other, 90 ms apart | 280 ms each, inside 1.4 s |

One flower opens per level: the scene itself tells the progress.

### What does not change

Rules, speeds, scores, 1.3, 1.4 and 0.9 s pauses, keyboard, launch on release anywhere, three balls. **The paddle stays under the finger:** with
yaw 0, `x` on the screen gives the place of the paddle by one straight line, computed once from two projected points of the paddle row. The
height of the finger is ignored: picking the ground under it would be wrong, since the field converges.

### Traps

- Do not draw `state.particles`: they live in the 2D plane. The view has its own sparks.
- A ghost must never look like a brick to hit: it is smaller at once and gone after 220 ms, at most 12 at a time.
- No brick higher than 1.0: behind it, the ball then keeps more than half of its disc in sight.
- Two dots side by side look like eyes (r): place them on the diagonal.
- Petals and dots are cylinders of 60 triangles, not spheres of 196.
- The ball keeps a soft disc under it even with cast shadows: that is how its place is read.

### Tests

The six common ones, and: for fingers from x = 30 to 306 px, 20 steps later the middle of the paddle is projected within 1.5 px of the finger,
unless a rail stops it; in each level, one box per living brick, at the place of the rules; during 60 s of automatic play, the ball never
enters a living brick by more than 0.05 m; budget 15,000 triangles before shadows.

## 2. Cards

### 2.1 Shared kit, `src/gl3d/cards/`

A game may not import another game, so the cards live beside the board layer. The kit knows no rule and no suit.

```ts
/** Where a card is seen, in metres and radians. x, y, z is its centre; the order is spin, tilt, then turn. */
export interface CardPose {
  x: number; y: number; z: number;
  turn: number; // around its long side: 0 face up, PI face down
  tilt: number; // positive: the far edge is higher
  spin: number; // on the table
  bend: number; // height of the middle above the two short edges
}
export interface CardSize { width: number; depth: number; thickness: number; radius: number }

export function drawCard(r3: Renderer3D, pictures: Pictures, front: number, back: number, pose: CardPose, size: CardSize): void;
export function drawPile(r3, pictures, top: number, count: number, x: number, z: number, size): number; // returns the height of its top
export function drawFrame(r3, x: number, z: number, y: number, size, grow: number, color): void;        // four thin bars around a card

export function carry(from: CardPose, to: CardPose, t: number, out: CardPose): void; // t from 0 to 1
export function turnOver(from: CardPose, to: CardPose, t: number, out: CardPose): void;
export function fanTilt(step: number, thickness: number): number;

export interface CardTable {
  readonly camera: CameraRig;
  /** Logical units of the 2D layout to metres. */
  place(x: number, y: number, out: MutableVec3): void;
  /** What the finger points at, in logical units of the 2D layout, on the plane at `height` metres. */
  at(x: number, y: number, height: number, out: { x: number; y: number }): boolean;
}
export function paperTheme(theme: Theme): Theme;
```

**A card** is `r3.sheet` of lot D: a slab with round corners and a picture on each face, about 130 triangles, with 8 rows along its length so
that it can bend.

| | Width x depth | Thickness | Radius |
| --- | --- | --- | --- |
| Playing card | 1 x 1.375 | 0.025 | 0.14 |
| Picture card | from the layout of the game, 1 m = 70 units | 0.06 | 0.13 |

**Paper stays paper in the dark theme.** `paperTheme` returns the light theme as it is. In the dark theme: `raised` is
`mix(inverse, background, 0.1)`, `text` is `textInverse`, `error` is `mix(error, textInverse, 0.35)`, `borderStrong` is
`mix(inverse, background, 0.45)`, and each of `pieces` moves by 0.3 towards `textInverse`. Black reads at 14:1 and red at 5:1 (computed).
`createPictures` takes it as an option, so the drawing functions of the 2D views paint the pictures without a change.

**A fan is a roof.** Cards of a column do not pile up: each one leans on the one before. One angle for the whole column,
`fanTilt(step) = min(0.14, asin(thickness / step))`, with the smallest step of that column in metres; the centre is at
`depth / 2 * sin(tilt) + thickness / 2`. The top of a card is then never higher than 0.22 m, and each one shows its edge.

**A pile** is made of slabs three cards thick, moved by up to 0.012 m from a fixed table of offsets, never at random. Height: count x thickness.

**Motion.** `out = 1 - (1 - t)³`, `inOut` = cubic ease in and out.

| Motion | Pose at `t` | Duration |
| --- | --- | --- |
| carry | ground position, spin and tilt: `out`; height: straight line plus `arc * 4t(1 - t)`, `arc` = 0.35, or 0.8 beyond 1.5 m so that it passes over the piles; bend `0.05 * sin(PI t)` | 300 ms |
| turn over | `turn`: `inOut`; height: at least `width / 2 * abs(sin(turn)) + 0.05`, so that no edge goes through the table; bend `0.04 * sin(turn)` for a playing card, 0 for a picture card | 280 ms |
| turn while travelling | both at once | 300 ms |
| deal | carry with `arc` 0.3 and a spin that goes from -0.35 to 0; 22 ms between two cards | 300 ms each |
| lift | height 0 to 0.7 with `out`; tilt 0.12 | 90 ms |
| in the hand | spin and tilt lean by up to 0.2 against the speed of the finger, back in 120 ms | follows |
| refused | spin of plus and minus 3°, twice, without leaving the table | 350 ms |

**Traps of the kit**

- The covering card has no visible far edge under this light: without the line drawn around each face, white cards of a run melt together (r).
- No gloss on faces: the ink washes out. 0.1 on the backs, so that light runs over a card that turns.
- The renderer never receives the face of a hidden card: draw the back on both sides until the turn starts. Otherwise a tilted card, or
  the recorded scene, gives the answer away.
- No shower of bouncing cards at the end: that picture belongs to a well-known product.

**Tests of the kit:** both motions start and end exactly on their poses; at every sixtieth of a second, no corner is below the table; `at(place(p))`
gives `p` back within 0.5 unit all over the table; `paperTheme` keeps 4.5:1 for text and red; one card has 140 triangles at most.

### 2.2 Solitaire

**What it becomes:** cards on felt, between two wooden rails. The stock has a height that goes down, columns are roofs, a held run floats with its
shadow under it.

**Table.** 1 m = 48 units: `x3 = (x - 180) / 48`, `z3 = (y - 260) / 48`. The canvas keeps its 360 x 520 units and `layout.ts` is not touched: every
position of the 2D view is a position on the felt. **Camera:** pitch 72°, `fov` 18°, distance 35.55, target (0, 0, -0.173).

| | 2D | 3D, far row | 3D, near end |
| --- | --- | --- | --- |
| Card | 44.8 x 61.6 | 41.5 x 52.2 | 44.5 x 60.2 |
| Column with its gap | 47.6 | 44.1 | 47.3 |
| Visible strip of a covered card, at its smallest | 21.5 | 19.4 | 20.5 |

Felt: ground with hue `pieces[4]`, no pattern under the cards, one thin lighter line 6 units inside the edge, which converges. Rails of wood at
y = -14 and y = 474. Slots: flat rectangles 0.006 high, darker than the felt, with the suit painted in.

**Pictures**, 128 x 176 pixels each, in one texture of 2048 x 2048: 52 faces (`part: 'full'`), 52 for the fan of three (`part: 'side'`) and one
back, all painted by `drawFace` and `drawBack` of `cards.ts` with `frame: null`. The number of cards left in the stock stays drawn by `render`,
over the top of the pile, with `project`.

**The view is a pure function** of the `Scene` that `render` already builds: `drawScene3D(r3, scene)` beside `drawScene(r, scene)`. No new state.
A flight gives `t`, its start and its end; `turnOver` applies when the side changes.

| Trigger, already in the code | What is seen | Duration |
| --- | --- | --- |
| Start | Deal from the top of the stock, row after row; the last card of each column turns over as it lands | 22 ms apart, 300 ms each |
| Tap on the stock | The card slides off the pile, turns over in the air and lands on the waste; with three, 50 ms apart | 300 ms |
| Stock made again | The whole waste turns over as one block | 320 ms |
| Tap or drop on a column | The run is carried, its cards 20 ms behind one another | 300 ms |
| Hidden card uncovered | It turns over in place once the run has left | 280 ms |
| To a foundation | Carried, lands at the height of the pile | 300 ms |
| Finger moves 10 units | The run rises to 0.7 m and leans with the movement | 90 ms |
| Released elsewhere | Carried back | 300 ms |
| No place for it | Refused | 350 ms, as today |
| Undo | The same carry, backwards | 300 ms |
| Won | The four kings rise one after another to 0.8 m, stand up towards the player by 60°, and lie down again | 180 ms apart, 500 each, inside the 1.3 s of today |

In 3D, `FLIGHT` is 0.3 instead of 0.22: a turn is not readable in less. Flights never block the input, so this changes nothing else, except that
the end panel waits 0.08 s more.

**Marks.** A frame (`drawFrame`) lies on its card, 0.012 above it, in the colours and widths of today: covering cards hide the rest
of it. Cards about to move also rise by 0.08. Empty places keep their outline on the felt. An aimed column gets its light band on the felt.

**Input.** One line changes: except for the three buttons, `x` and `y` go through `table.at(x, y, 0.1, place)` before `sourceAt`, `isStock` and
`movePointer`. One plane at 0.1 m is right within 2 units for the columns and 4 for a full foundation (computed). Clamp the result to `y >= 0`,
because the top of a full stock is seen higher than its slot. The held run is drawn so that the point of the card taken by the finger stays under it:
pick on the plane at the height of the run.

**Does not change:** rules, layout, statuses, hints, search, automatic finish, keyboard, buttons and their places.

**Tests:** the scenarios of `index.test.ts` run in both views through one helper, `touch(x, y)`, that takes a place of the layout. On 200 positions of
seeded play, the projected middle of every visible strip takes that very card. Budget: 9,000 triangles before shadows.

### 2.3 Paires

**What it becomes:** thick picture cards on a table. The card really turns over, and its shadow turns with it.

**Table.** `meta.view3d = { width: 336, height: 494 }`, and the layout of the rules on a longer table: `layoutBoard(count, 336, 556)`. 1 m = 70 units:
`x3 = (x - 168) / 70`, `z3 = (y - 320) / 70`. **Camera:** pitch 68°, `fov` 26°, distance 16.35, target (0, 0, -0.33). Ground with hue `pieces[0]`,
one wooden rail at y = 66.

| Cards | 2D | 3D, far row | 3D, near row |
| --- | --- | --- | --- |
| 12 | 80 x 104 | 85 x 85 | 96 x 107 |
| 16 | 59 x 76 | 62 x 71 | 70 x 90 |
| 24 | 59 x 64 | 62 x 54 | 70 x 70 |

**Pictures:** one per face of the deck and one back, painted by `drawFace` of `art.ts` and the name below it. The name takes 17 units on a card 70
wide: 13 px in the far row. **Marks** are never drawn on the card, where they would cut the word (r): a flat mat under the card, 4 units wider on
each side, `success` for a found pair and `info` for the cards being compared; a small green coin with its tick on the corner of a found
card; a frame around the mat, with its four diamonds, for the cursor.

| Trigger | What is seen | Duration |
| --- | --- | --- |
| Start | Cards are dealt from a pile at the near edge, face down; any touch ends it and counts | 28 ms apart, 300 each |
| Finger down on a hidden card, or Enter | It turns over in place, 0.12 higher than its half width needs, and lands flat | 280 ms |
| Second card, a pair | Once it has landed, both hop by 0.35; mats and coins grow | 280 ms |
| Second card, not a pair | It lies there with its mat. After the 2.5 s of the rules, both turn back, 60 ms apart | 280 ms |
| Next player | The pill of the player changes, as today. The camera does not move | |
| Last pair | Every card hops, 40 ms apart, along the diagonals | 280 each |

`FINISH_VISIBLE_SECONDS` goes from 0.3 to 1.4 in **both** views, so that the last pair is seen; it is the only number of the rules that
changes. The next card can be touched while others still move: rules first.

**Input:** `indexAt` receives `table.at(x, y, 0.06, place)`; the header is drawn over the scene and takes no touch. The status line inside
the canvas is not drawn in 3D: the shell already shows it.

**Tests:** hidden faces never reach the recorded scene, at any time, for 50 seeds; a card touched during the deal turns over;
budget 5,000 triangles before shadows.
