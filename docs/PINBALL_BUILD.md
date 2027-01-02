# Storybook pinball: how to build it

Briefs for developer agents. What the game is: [PINBALL.md](PINBALL.md). How it must look: [3D_DIRECTION.md](3D_DIRECTION.md). The reference that runs:
`docs/design/pinball/`.

| Lot | Content | Needs | New code, about |
| --- | --- | --- | --- |
| A | Physics, rules, ten tables, texts, in TypeScript | `main` | 1,300 lines, nearly all ported |
| B | The game in 2D, playable on a phone | A; the second finger of the contract (`fingers`, `draft`: branch `degringolade` until they are on `main`) | 700 lines |
| C | Additions to `src/gl3d` | the premium renderer (branch `premium-render` until it is on `main`) | 550 lines |
| D | The shared view in 3D: cabinet, lamps, ball, motions, camera | A, C | 900 lines, half of them ported from `pictures/kit.mjs` |
| E | Treasure Island | D | 700 lines, two thirds ported |
| F | Twenty Thousand Leagues | D | 700 lines, two thirds ported |
| G | Eighty Days, From the Earth to the Moon | D | 1,100 lines |
| H | The Odyssey, The Thousand and One Nights | D | 1,100 lines |
| I | The Book of Tales, Alice | D | 1,100 lines |
| J | The Nine Worlds, The Jungle Book | D | 1,100 lines |
| K | Measures on real phones, catalogue, opening | B, E | 150 lines |

```
A ─┬─ B ───────────────┐
   └─ D ─┬─ E ─────────┴─ K, then F G H I J add their tables one by one
C ───────┘
```

A and C start together. After D, up to six lanes can work at the same time: each one writes only in its own table files.

**Rules for every lot.** The [game contract](GAME_CONTRACT.md): a game lane writes only in `src/games/flipper/`, the 3D lane only in `src/gl3d/`. Run `npm run check`
through the shared lock before each commit. Read the reference before writing: this page does not repeat what the reference says better. Report a gap instead of
changing a number.

**Files of the game**

| File | Lot | Content |
| --- | --- | --- |
| `physics.ts`, `rules.ts` | A | ports of the reference |
| `tables/types.ts`, `tables/<table>.ts`, `tables/index.ts` | A | the format and the ten tables |
| `tables/ready.ts` | E to J | the tables that players can choose: their values and titles are `tables` in `texts.ts` |
| `balls.test.ts`, `testing/balls/<table>.test.ts` | A, each new table | shared ball rules, then one file per playable table for ramp timing and seeded robot rounds |
| `texts.ts`, `stories/<table>.ts` | A | both languages: what all the stories share, then one file for each story. The build puts each language in a file of its own, for the game and for each part (`src/shell/build/languages.ts`) |
| `testing/robot.ts`, `testing/check.ts`, `testing/trace.json` | A | for tests only, never imported by the game |
| `hands.ts` | B | fingers and keys to flippers, pull and push |
| `index.ts`, `view2d.ts`, `play.e2e.ts` | B | the module, the flat view, the scripted round. The flat view is loaded by `later.ts`, after the game, and kept offline with the app: a round in 3D never waits for it, one in 2D is held, and the shell says so ([CORE_API.md](CORE_API.md)). `place.ts` says where the table lies |
| `view3d.ts`, `cabinet.ts`, `lamps.ts`, `motion.ts`, `kit.ts` | D | the shared view |
| `scenes/<table>.ts`, `scenes/<table>.flat.ts` | E to J | the scene of a table, in 3D and flat |
| `parts/<value>.ts` | E to J | puts together the table, the story and the scenes of one choice: loaded by the shell when the table is chosen ([LOADING.md](LOADING.md)) |

## A. Physics, rules, tables, texts

**Goal.** The same bits as the reference, checked by twelve recorded rounds.

1. Port `physics.mjs`, then `rules.mjs`, function by function. Types for `Table`, `Part`, `Solid`, `Rail`, `Ball`, `Flipper`, `World`, `Sim`, `Round`; no other
   change.
2. **Keep the order of every operation.** `a * b / c` and `a / c * b` do not give the same last bit, and after ten seconds the two balls are elsewhere. No
   `Math.sin`, `Math.hypot`, `Math.pow`, `**`; no `Float32Array`; no sum rewritten as a loop.
3. Copy `replay` of `trace.mjs` into `testing/trace.test.ts`, and `trace.json` beside it: twelve rounds, gesture by gesture, that tell the ten stories and go through
   every kind of part. When a round differs, its marks tell in which ten seconds the way was lost: print the ball at every update on both sides and look at the first
   difference.
4. Copy the tables. A test loads each reference file and compares it with `toEqual`: the reference stays the master, so a designer can change a table and prove it
   with `check.mjs` before the game takes it.
5. Port `texts.mjs`. The numbers in `status` are examples: write functions (`ready(ball, balls)`, `step(name, done, of)`). Keep `checkTexts` as a test.
6. Port `robot.mjs`, and of `check.mjs` what the tests need.

**Tests**, under 8 s in all: the twelve rounds; `checkData` and `checkTexts` for the ten tables; `launch` at classic; two rounds of the `adult` for each table at
classic, which must end, with no ball stopped; for each kind of part, one small world of two or three parts and what must happen; `sim.clear` keeps a target down
while a ball lies on it. The complete validator stays in the reference and runs when a table changes: about three minutes on one core for the ten tables.

**Done when** the twelve rounds are the same and nothing of `testing/` is in the build.

**Traps.** `sim.events` is emptied at each update: read it at once. `round.events` too. A ball on a rail has `rail` set and its `vx`, `vz` mean nothing. `balls` can
hold one ball that is not live until the end of an update.

## B. The game in 2D

**Goal.** A child of six and a fan both enjoy the pirate table on a phone, flat, before any 3D exists.

`meta`: `id: 'flipper'`, `players: 1`, view 360 x 640, `categories: ['adresse']`, `energy: 'lively'`, `fingers: 2`, `draft: true`; options `table`, `niveau`,
`doigts`, and `vue` once lot D is there. `table` offers `READY` only, with the title of the story. The game is not `endless`.

**Hands.** One entry for each finger and each key; a flipper falls when nothing holds it any more.

```ts
interface Hands {
  down(finger: 0 | 1, x: number, y: number): void;
  move(finger: 0 | 1, x: number, y: number): void;
  up(finger: 0 | 1, cancelled: boolean): void;
  key(action: Action, phase: 'down' | 'up'): void;
  update(dt: number): void;                    // the pull of the key grows
  readonly pull: number | null;                // 0 to 1 while the launcher is pulled, for the view
}
```

- `down`: when a ball waits on the launcher and nobody pulls, this finger pulls. Otherwise it holds the flipper of its half, or both with `doigts: 'ensemble'`.
- `move`: the pull is (y - y at the start) / 150, from 0 to 1. A finger that holds a flipper changes sides when it goes 12 px beyond the middle.
- `up`: launches with the pull, or with 0.8 when the finger moved less than 10 px. `cancel` launches nothing and drops the flippers.
- A swipe left, right or up calls `sim.nudge`. It comes after `up`, so the flipper has already answered: nothing waits. The swipe of a finger that pulled is ignored.
- Keys as in 2.2 of the design. `hold(side, true)` goes to the simulation at once; the next `update` moves the flipper.

**Round.** `update(dt)` calls `hands.update`, then `round.update()` exactly once. Then it reads the events: `served` and `saved` change `status`; `goal` and `step`
change `status` and `hint`. When a step is done, `hint` shows its `done` sentence for 3.4 s, then the goal of the next step. `told` starts the final: 30 s of film, everything double; then `over`: 1.6 s later `outcome` is `won` (in the prepared rounds of the lesson `told` still ends the round);
`over`: 0.6 s later it is `lost`. `score` is `round.score`. The seed is `Math.floor(ctx.random() * 2 ** 31)`.

**Flat view.** Section 3.3 of the design; `plan.mjs` draws the same thing in SVG and shows the order: floor, zones, spots, lamps and arrow, holes, targets, bumpers,
walls, flippers, ball, ramps at 35 %, ball on a ramp. The solids of `compile` hold every line and arc: draw from them, so that what is seen is what is hit. Lamps and
arrows: section 7.3, with `arrowAt`, which lot D uses too. `flat.ts` says what a table adds: colours, picture of the floor, things that move. A table without them
gets the plain look, so that it can be played before anybody draws it.

```ts
/** Place and direction of the arrow of a goal: 1.3 units before it, on the line from the flippers. */
export function arrowAt(world: World, goal: string): { x: number; z: number; dx: number; dz: number };
```

**Tutorial**, five steps from `texts.mjs`. `prepared` is `launcher`, `left`, `right`, `goal` or `push`. `left` and `right` put a ball in the lane at (-3.7, 14.6) or
(2.9, 14.6) with a speed of 2, in the calm level, so that it rolls onto the flipper; `goal` puts it at the start of the right flipper with the first goal lit and
`doigts: 'ensemble'`, so that a touch anywhere within 10 updates reaches the chest. A lost ball comes back. Actions
reported with `ctx.did`: `launched`, `left`, `right`, `goal`, `pushed`. The targets are the lane of the launcher, the two halves, the goal.

**Cover.** `seed` 3, table `ile-au-tresor`; launches, waits 2.2 s, holds a flipper up: the ball is among the barrels.

**`play.e2e.ts`.** Presses both halves alternately every 0.35 s and launches when needed, at the quick level: about 40 s over 40 seeds. The calm level gives 110 to
170 s to a player who does not look, too long for a check. It ends by the story told or by balls lost: both are an end.

**Tests.** One finger can play everything; two fingers are independent; a finger that slides changes flippers; a cancelled finger leaves nothing up; the pull follows
the finger; the same seed and the same gestures give the same `status`, `score` and `outcome` twice; each option changes what it says; `outcome` stays once set.

**Done when** the pirate table is played from the launch to the end by touch and by keyboard, and `npm run check`, the ergonomics checker and the film of the visual
QA have nothing new to say.

**Traps.** Do not smooth the flippers: 30 ms of delay are felt. Do not draw the ball where it *was*: interpolate only if the core gives the share of the step, else
draw the last state. Texts: never over the lower third while a ball plays.

## C. Additions to `src/gl3d`

For the 3D lane. Six small pieces, in this order; each is useful to other games. Interfaces: section 8 of the design.

**C1. Still scenery** (250 lines). The heart of the lot: a table has 100,000 triangles that never move.

```ts
/** Draws once, then shows again what does not move. `key` names the state: another key draws it again. At most two are kept. Call it in `render3d`, after `begin`, outside of any group. */
still(key: string, draw: () => void): void;
```

- `draw` runs only when `key` is new. It uses the same calls as a frame, on a second `Scene`. Each instance is then written in place into one vertex buffer: position
  and normal computed on the CPU by the formulas of `INSTANCE` in `shaders.ts`.
- One vertex: position 3 x float32, normal 4 x int8 normalised, colour 4 x uint8 normalised, `own` 4 x half float: 28 bytes. Indices are 32-bit. 100,000 triangles
  are 4 to 5 MB: free the buffer when its key leaves.
- Draw with the program that exists: `row0..2` are the constant attributes of the identity, `size` is (1, 1, 1, 0). One call.
- Maps: while a still scene is shown, `maps.update` gets a draw function with the still buffer only, and `moved` is true only when the key or the stage changes.
  Moving shapes read the maps and do not write them; `shadow()` then draws its discs inside the maps too.
- Translucent shapes in `draw` are refused with an error in development.
- *Tests*: the baked position and normal of a box, a rounded box, a mesh in two groups are those of the shader formula, computed in TypeScript; the same key draws
  nothing again; a new key frees the old buffer; the recording renderer keeps the calls of `draw`, so that tests of a game still see them.
- *Judge*: a frame of 100,000 still triangles and 12,000 moving ones, on the phone of lot K.

**C2. Shapes** `tube(points, radius, sides)` with a radius for each point, and `lump(seed, detail, amount)`: ports from `pictures/kit.mjs` and `render.mjs`. *Test*:
closed, normals outwards, count of triangles.

**C3. Materials** `sail`, `rubber`, `glass`.

**C4. Two lamps.** `SceneLook.lamps?: readonly Lamp[]`, two at most; `lamp` stays as a short form.

**C5. Light effects.** `spark(x, y, z, size, color)` and `halo(x, y, z, size, color)`: sprites that add light, no depth written, one call for all; a halo lies flat
with `halo(..., { flat: true })`. With reduced motion a game does not call them.

**C6. Picture on a mesh.** When the cards lane has built `picture` (lot 8 of the direction), a mesh may carry it: the coordinates are the place of the vertex on the
floor, `u = (x + 5) / 10`, `v = z / 21.4`, given as a rectangle in the call. Until then, lot D draws the floor as plain shapes.

**As built.** Five things differ from the lines above, all of them seen while building:

- `still(name, bake, draw, state)` gives the renderer to `draw`, and works inside a group too: a barrel, a ship or a goat of forty shapes then moves for one call.
  `name` says which model, `state` its state. There is no limit of two: each name keeps one, and frees it when its state changes.
- A vertex takes 40 bytes and not 28: the grain of the wood follows the place in the shape, and its normal. Without them, the planks lose their direction.
- The moving models throw their shadows too, where they were when the maps were last drawn; `look.shadows` draws them again once a thing has settled.
- `spark` is `halo` without `flat`: one function.
- `bake` is in `bake.ts` and the shapes in `surfaces.ts`, outside of the shared 3D part, which has 0.2 kB left under its limit of 20 kB. The games that use
  them pay: 0.8 and 0.9 kB.

**Done when** the drawing tests pass, the games that exist look the same to the pixel in the browser check, and a scene with `still` gives the same picture as
without it, except the shadows of what moves.

## D. The shared view

**Goal.** A table without any scenery already looks like a beautiful object: wood, brass, enamel, shadows, lamps that answer.

1. **Camera.** `lensFor(0.66, 22, 52°)`, `fitPose` on the three points of 3.2, `createStageCamera`. `whole: true`; `stage` is the box from (-6.2, -0.6, -4) to (6.2,
   5, 22.5).
2. **Shapes and materials.** Port of `kit.mjs`: `wall`, `wireRail`, `plankRamp`, `frame`, `ground`, `flipper`, `sling`, `apron`, `launcher`, `shoulders`, `lampDisc`.
   They take colours and materials, never a table.
3. **Walls from the data.** By default every solid of the table becomes a wall of 0.42 in the wood of the table, every ramp a `plankRamp` or a `wireRail`. A scene
   replaces what it wants (`hide: ['cave', ...]`). So a new table can be played in 3D before its scenery exists, and nothing invisible ever stops a ball.
4. **Still and moving.** `still('table:' + table + ':' + state, ...)` draws the frame, the floor, the lower third without flippers and slings, the walls, then
   `scene.still`. `state` counts the changes of the scenery between two steps: most tables have one, the Book of Tales four.
5. **Lamps** in `lamps.ts`: 7.3 of the design. Rings and glasses are still; only the lit glass and its halo are drawn at each frame.
6. **Motions** in `motion.ts`: the table 7.4, as a list of constants and one pure function for each kind, tested without any renderer. `feel(id)` applies it to the
   current group.
7. **Ball**: sphere of 28 x 18, trail, soft shadow at the height of the floor under it, `glow` of the step.
8. **Events**: `view.see(round)` after each `update` reads `round.events` and `sim.events`, then `view.update(dt)` moves the poses. The view never writes in the
   round.
9. **Set pieces**: `scene.play?.(name, t)` with `t` from 0 to 1; the shared code owns the clock, the pause, reduced motion (`t` is 1 at once) and the rule that a set
   piece ends before the ball is free.

**Tests.** `measureDepth`: 0.66 ± 0.02. Every solid of every table has something drawn at its place, at most 0.1 beside it. Nothing of a scene is drawn in the volume
of the ball's ways: a test throws 200 balls and asks the recording renderer for anything nearer than the radius of the ball. Each event of 7.4 moves what it says and
comes back. Reduced motion shows only ends. No triangle budget over 7.6. The same round in 2D and in 3D gives the same `status`, `score` and `outcome`.

**As built.**

- The files: `kit.ts` (shapes and the painter of floors), `cabinet.ts` (the machine), `lamps.ts`, `motion.ts`, `view3d.ts`, and `scenes/`: one file for a table, and
  `plain.ts` for those nobody has drawn yet, which only the tests use: it is not in the build.
- A ball that a wire carries is drawn down to 0.6 above the floor, and the wire stops there: lower, its legs and its rails stand in a lane where balls roll. The legs
  lean on the wall beside it.
- Light on a floor in full sun: `halo` adds light and does not show on something already bright. Lamps, trail and cave use `veils`, a pile of translucent discs. Halos
  stay for the lanterns and the sparks. For the same reason a lit lamp has a darker colour than the one it seems to have.
- The arrows that ask for nothing have the colour of the sand; the one to shoot at is amber with a dark outline. Four red arrows and an amber one asked where to look.
- The change 2D / 3D is a crossfade of 0.25 s during which the ball waits. Both views follow the round all the time. With reduced motion, it is at once.
- Each table is a part of the game, that the shell loads when the player chooses it: its data, its story, its scene in 3D and its flat picture. The game without any table
  weighs 29.2 kB of its 40, Treasure Island 13.4 of its 15. What a scene shares with another one goes to `kit.ts`, `props.ts`, `cabinet.ts` or `motion.ts`: the game has it once. What only one table uses stays in
  its own files, such as `scenes/eighty-days.props.ts`, so that a new table adds nothing to the game.
- The upper floors of the other tables are left to their own lots: `plain` draws their walls.

**Done when** the ten tables can be played in 3D with bare walls, and the picture of one of them is good enough to be shown.

**Traps.** A flipper drawn by an easing instead of its angle in the physics lies to the hand. A wall drawn thicker than 0.12 at the height of the ball makes it
bounce in the air: widen it above 0.72 only, or behind. The gate over the lane of the launcher is invisible in the physics: give it a small brass flap that moves.

## E. Treasure Island

**Read** 10.1 of the design, then `pictures/treasure-island.mjs`: it *is* the scene. Keep its numbers. Split it: what never moves goes to `still`, the seven moving
things to `draw`.

1. Sea, beach, floor, frame colours, pier, rocks, hill, cave, palms: `still`.
2. Gangplank, stakes, chest, barrels, helm, goat, parrot, ship, flag: `draw`. Barrels with half of the sides.
3. The crossing: the ship and the ball follow the rail `crossing`; the view asks the physics for the place of the ball and puts the deck under it, never the reverse.
4. Set pieces in the order of the table "When, what moves". Then the finale.
5. Compare with `treasure-island.jpg` at 360 x 640, side by side.

**Tests.** The deck is under the ball during the whole crossing, less than 0.05 away. The gangplank touches the floor whenever a ball can reach its mouth. The four
stakes stand exactly where the targets are. 86,000 still triangles at most, 12,000 moving.

**As built.** 33 to 36 calls and 96,000 triangles in the busiest pictures, still and moving together, with two balls. What differs from the picture, on purpose:

- the wire stops above the lane instead of going to its end, for the reason given in lot D;
- the arrows that ask for nothing are quiet, and a lamp that is earned carries a tick;
- the cross is a mound, then a hole once somebody has dug;
- a goat, rocks and legs of the gangplank a little smaller or beside their place: they stood in the way of the ball.

**Done when** a person who sees the two pictures for two seconds cannot say which one is the reference, and nobody asks where to shoot.

## F. Twenty Thousand Leagues

**Done**, with the choice of the table on the page before a round. "As built" in 10.2 says what changed.

**Read** 10.2, then `pictures/twenty-thousand-leagues.mjs`. The picture shows step 3, deep under water; the first step plays in the shallows: `node
twenty-thousand-leagues.mjs 1 out.png shallows`.

1. Two lights, `before` and `mood` of `lights.mjs`. The dive goes from one to the other in 2.6 s, while the ball rides on `salon`: every number of the two moods is
   blended with the same share, eased at both ends. The still scenery is the same.
2. Submarine, reef, columns, corals, clam, kelp: `still`. Jellyfish, plates, clam shell, coral of the left target, anemone, arms, fish, bubbles: `draw`.
3. The arms are `tube` with twelve points moved by a sine of the place: one mesh for each of four poses, and a blend by turning the pieces. No mesh is built during a
   frame.
4. The ball: `glow` 0.34 and a halo as soon as it is under water; bubbles instead of the trail.
5. Set pieces, whirlpool, finale.

**Tests.** The ball is the brightest thing within 1.5 units around it, at each step (`shade` of `moods.ts` on the floor below). The ramp stays under x 4.2. 100,000
still triangles at most, 16,000 moving.

## G to J. Eight tables, two by two

Every table follows the same way:

1. Read its section, its data and its plan. Play it with bare walls (lot D) until the toy is understood.
2. **Draw the scene as a picture first**, with `pictures/render.mjs`: copy `treasure-island.mjs`, change the lights to those of `lights.mjs`, then the things one
   after the other. Look at 360 x 640, then at 90 x 160. Correct until it is as good as the two references: rich colour, one warm and one cold light, real shadows,
   no two things alike. A render uses two cores: one at a time, with `nice`.
3. Show the picture to the owner before the port.
4. Port it: `still`, `draw`, set pieces, finale.
5. Write `parts/<value>.ts`, with an import of `story` from the file of its story, and add the value and the title to `tables` in `texts.ts`, in both languages.

| Lot | What is new, and shared by its two tables | Traps |
| --- | --- | --- |
| G, Eighty Days *done* ("As built" in 10.3) | **Carriers and the upper floor.** Train, steamer and shell carry the ball: one function `carry(rail, thing)` keeps the thing under the ball. The Moon is the only second floor: a disc that comes down, two small flippers, a wire that brings the ball back | the panorama and the flight take the eye far away: the ball is held at that time, never free. The Moon needs its own `still` key |
| H, The Odyssey *done* ("As built" in 10.4) | **The air.** Wind strokes, smoke, cloth: one grid of cloth (12 x 8) serves the sail of the raft and the carpet. The player steers: show which tower is chosen, at every instant | the drawing of the wind comes 400 ms before its force: read the clock of the gust, do not guess. The left and right flippers still move during the ride: that is right |
| I | **Paper and size.** Hinged plates that fold; a bent page (16 x 6). The ball has a radius: everything drawn with it uses `ball.r`, never `BALL` | a page turns above a ball that plays: nothing below z 5.5 or lower than 2. The little door is a flap: any ball gets out |
| J, The Nine Worlds *done* ("As built" in 10.7) | **Living things.** The hammer is a flipper: it uses the angle of the physics. Coils, python, monkeys: `tube` with fixed poses, blended | the ice is light: check every lamp on it. Kaa turns its head *after* a ride, for the next one. No runic letter anywhere |

**Tests for each table**: those of lot E, with its own things: what carries the ball is under it; what can be hit stands where the data says; the toy does what its
paragraph says, checked by the state of the view at three instants; the budget; `measureDepth`.

**A table is done when** five answers are yes: Does a child say what the story is about before reading? Does one see where to shoot without the hint? Is the toy the
thing one talks about? Is the ball never lost from sight? Would the picture be hung on a wall?

## K. Phones, catalogue, opening

1. Measure on a mid-range phone, 3D, classic, one minute of Treasure Island, then of Twenty Thousand Leagues: median and worst frame, `update` alone, first opening
   of the table. Targets: 60 frames per second in medium quality, `update` under 1 ms, opening under 400 ms. These are targets, not measures: today everything about
   phones is *unverified*.
2. If `still` is too slow: half the segments of `lathe` and `tube` first, then the scenery outside the frame; never the resolution of the ball.
3. Two people who have never seen the game play it: a child and an adult who does not play. Change `LEVELS` only in the reference, with a new run of `check.mjs` and
   a new `trace.json`.
4. Remove `draft`, add the picture for the catalogue, and open with Treasure Island alone if the others are not there: the option `table` hides itself while there is
   only one choice. *Done with lot E; points 1 to 3 are still to do.*
