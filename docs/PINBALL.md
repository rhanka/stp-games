# Storybook pinball

Thirteen tables designed as data, thirteen stories free of rights, one machine. Ten of them can be played; `tales`, `earth-to-moon` and `alice` have no scenery
yet and are not offered. Written on 22 December 2026. The look, the materials and the limits of motion come from
[3D_DIRECTION.md](3D_DIRECTION.md); the lots for the developers are in [PINBALL_BUILD.md](PINBALL_BUILD.md).

| Treasure Island, at sunset | Twenty Thousand Leagues, under water |
| --- | --- |
| ![A wooden table on a beach: parchment map on the floor, gangplank to a schooner, hill with a glowing cave, barrels, brass wire](design/pinball/treasure-island.jpg) | ![A steel table on the sea floor: the submarine behind the arch, squid arms, corals, jellyfish, a clam with its pearl](design/pinball/twenty-thousand-leagues.jpg) |

**Where the truth is.** `docs/design/pinball/` holds a reference that runs in Node without any dependency. Where this text and the code differ, the code is right.
The game ports it to TypeScript and does not invent it again.

| File | What it holds |
| --- | --- |
| `physics.mjs` | ball, flippers, solids, rails, holes, zones; levels; lower third |
| `trace.mjs`, `trace.json` | fifteen rounds, gesture by gesture, with the fingerprint of every position: the port plays them again |
| `rules.mjs` | steps, goals, points, balls |
| `tables/*.mjs` | the thirteen tables as data; `plans/*.svg` shows them, drawn from this data by `plan.mjs` |
| `texts.mjs` | every text of the game in French and in English, with a check of the lengths |
| `coasts.mjs`, `figures.mjs` | the drawings made by hand that the game keeps as letters: the coasts of Eighty Days, the figures of the Odyssey and of the Nine Worlds |
| `lights.mjs` | the hour of each table: light, sky, lamps, colour of the trail |
| `check.mjs`, `robot.mjs`, `sides.mjs` | the validator, its three players, and the counter of the balls lost by a side |
| `pictures/*.mjs` | the two pictures: shapes, colours and lights of the two complete tables, and the shapes that all tables share (`kit.mjs`) |

(r) means read on the pictures, (m) measured by the validator, (computed) computed from the numbers. Nothing ran on a phone: speed on a phone is *unverified*.

## 1. The game in short

1. **A story in four steps.** Each step lights its goals and an amber arrow on the floor leads to them. When a step is done, something big moves: a ship sails, a
   page turns, a gun fires. The fourth step tells the story, usually after one to four minutes, and opens the final.
2. **The same physics for everybody.** Ball, walls, slopes and kicks are the same in every table and at every level. A level only plays the same film slower,
   makes the flippers longer, bends a good shot towards its goal, and gives back a ball lost too early.
3. **A ball is lost only between the flippers**, where the player could do something. There is no outer lane: down the sides, a ledge always leads the ball to a
   flipper. What is promised: no ball leaves without having passed the opening, the gap between the tips of the two flippers where they are at that moment; not
   behind a slingshot, not over the pin of a flipper. What is normal: once a ball has passed the opening, the tip of a rising flipper may throw it into a corner
   under the apron, and it is lost there. `sides.mjs` counts the balls that break the promise, for the robots and for the tests: 0 in 96 rounds of each player.
4. **One finger is enough, two are welcome.** A six-year-old tells a story at the calm level in every round tried (m); an adult who plays well finds the quick level
   hard.
5. **The ball is the brightest thing** and is never hidden, except inside a toy that carries it, and then the toy is what the player looks at.

**What it refuses.** Nothing that looks like gambling: no coin, credit, draw, wheel or flashing of the whole screen. The word jackpot is never written. No
pressure to play again: no countdown, no "one more ball", no daily streak, no ranking, no "only N points to beat", no sad music. No punishment: pushing the
table is allowed and never blocks the flippers.

## 2. A round

### 2.1 Options

`meta.id` is `flipper`. The names are proposals: no register was searched, so a conflict with an existing name is *unverified*.

| Option | Choices | Note |
| --- | --- | --- |
| `table` | the ten stories that have their scenery, default `ile-au-tresor` | a row of cards over the levels, that slides under the finger: a picture, a name, the best result at each level. Two whole ones on a phone and the edge of the next; the chosen one comes to the middle |
| `niveau` | `facile` Easy, `moyen` Medium (default), `difficile` Hard: the levels calm, classic and quick of this page | see 4.4 |
| `doigts` | `cotes` one flipper on each side (default), `ensemble` both together | for the smallest: any touch raises both |
| `vue` | `3d` (default), `2d` | chosen at the start. A game with `fingers: 2` cannot also have a view that two fingers turn, and nobody turns a table in the middle of a shot |

### 2.2 Controls

`meta.fingers = 2`. Every pointer event says which finger it is.

| Gesture | Effect |
| --- | --- |
| A finger down in the left or the right half (x under or over 180) | the flipper of that side rises at once, on `down`, and stays up while the finger stays |
| The finger slides over the middle by more than 12 px | it changes sides: a single finger can play everything |
| Two fingers | both flippers, each with its own finger |
| The ball waits on the launcher: touch anywhere, pull down, let go | the spring follows the finger, 150 px for a full pull; a simple tap is worth 0.8. This touch raises no flipper |
| Swipe, or the key up | a push of the whole table, 3.2 units/s in that direction, once every 0.7 s. Never punished. A swipe down does nothing |

| Key | Effect |
| --- | --- |
| Left, right | flippers |
| Down, held on the launcher | the pull grows to its full value in 1 s; let go to launch |
| Primary (Space, Enter) | launches with 0.8; once the ball plays, both flippers |

A flipper needs 71 ms from rest to its end at quick, 79 at classic and 96 at calm (computed). The game may add nothing to that: `input` sets `hold`, and the next
`update` moves the flipper. No animation is waited for.

### 2.3 From launch to end

- A new ball lies on the launcher. Any pull sends it to the table (m). A soft pull brings it in by the right, a strong one all the way round, down the left lane.
- During the first `save` seconds after it has left the launcher, a lost ball comes back for free: 20, 10 or 8 s with the level. The lamp between the flippers is lit
  during that time.
- A step begins at the very update where the last goal of the step before was reached. The set piece that goes with it plays behind the ball: the game never stops,
  and nothing solid ever appears under a ball or less than one unit from it (`sim.clear`).
- A new ball starts with no chain (`×1`, window closed). Different open ways or lit goals inside 4 s of film time build the chain up to `×5`; the clock runs
  only while a ball is free.
- The last goal tells the story and opens a 30 s final of film time. Everything counts double. With multiball ready, the treasure is lit, lost balls return for 30, 12 or 10 s of film, and up to 2 balls play at calm or 3 at classic and quick. When the clock expires, the story starts again in the same round.
- A round is never won and never ends by success. It ends only when the last ball is lost. The lights then go down slowly to the story lamps, and `outcome` is `lost` with the name of the step reached.

`status` is `Balle 2 sur 3. Tire, puis lâche !` on the launcher, then `Le coffre du marin : 1 sur 3`. `hint` is the sentence of the goal. Both are in `texts.mjs`.

### 2.4 Points

Every payout is multiplied by the level (`calm` ×1, `classic` ×2, `quick` ×3). Plain mode (`createRound(world, seed, true)`) keeps the legacy 1 to 200 point
values for recorded rounds (`trace.json`), reference comparison and tutorial scenes.

| Part or event | Base | Calm (×1) | Classic (×2) | Quick (×3) |
| --- | --- | --- | --- | --- |
| sling; other unlit target | 10 | 10 | 20 | 30 |
| bumper; turn of a spinner; right side target | 100 | 100 | 200 | 300 |
| left side target | 250 | 250 | 500 | 750 |
| drop target, door, spot, spinner pass | 500 | 500 | 1,000 | 1,500 |
| lane upwards; hole; lost ball | 1,000 | 1,000 | 2,000 | 3,000 |
| ramp with a mouth on the floor, once at its end | 2,500 | 2,500 | 5,000 | 7,500 |
| lit goal of the step, on top of the part | +1,000 | +1,000 | +2,000 | +3,000 |
| step done | 5,000 | 5,000 | 10,000 | 15,000 |
| story told | 20,000 | 20,000 | 40,000 | 60,000 |
| each ball left at the end | 5,000 | 5,000 | 10,000 | 15,000 |

- Return lanes (`inL`, `inR`) and downward one-way lane passes give no points. A downhill spinner pass pays nothing in live play and 1 point in plain mode and the reference. In every mode it gives no goal progress. A target hit slower than 3 units/s pays nothing unless it is a lit goal in live play.
- A non-mouth carrier rail pays nothing unlit, and +1,000 × level without advancing the chain when it is a lit goal.
- **Chain:** hitting an open floor way (`isWay`) or a lit goal opens a 4 s film-time window. A different shot within the window raises the chain (`×2` to `×5`,
  capped at `×5`); repeating the same shot pays `×1` and does not extend the window. The timer pauses while no ball is free (on a rail or in a hole). A new ball
  resets the chain to `×1`.
- **Feedback (`show.ts`):** gains of 1,000 × level or more float briefly above the part; while a chain of `×2` to `×5` is active, `×N` and a 4 s draining bar
  appear between the flippers.
- `show.ts` is loaded by `later.ts` and must stay out of the `flipper` group of `vite.config.ts`, or its bytes go back to the main script.
  The shell waits for this separate file before opening the chooser or enabling a round and retries a failed first load.

## 3. Space and camera

### 3.1 The table

One unit is a tenth of the width of the table: x to the right, z towards the player, y up. A unit is drawn as one metre of `src/gl3d`.

| Thing | Place and size |
| --- | --- |
| Playfield | x from -5 to 5, z from 0 to 21.4; its far end is a half circle of radius 5 around (0, 5) |
| Ball | radius 0.36, larger than a real one (0.26) because it is read on a phone |
| Flippers | pivots at x -3.15 and 2.35, z 18.6; 28° under the horizontal at rest, 27° above when pushed |
| Lane of the launcher | x from 4.2 to 5 |
| Heights | walls and shoulders 0.40 to 0.55; frame 0.85; bumpers 1.0 to 1.2; ramps up to 2.0; scenery behind the far end up to 5 |

The upper two thirds change with the table. The lower third is the same everywhere, so that a hand that knows one table knows the ten.

### 3.2 Camera

The stage camera of the direction, family "tray", with its own numbers: the table leans, the player sits.

| Value | |
| --- | --- |
| Pitch, convergence | 52°, 0.66 on a depth of 22: `lensFor(0.66, 22, 52)` = 0.0302, so the eye is 33 units away |
| Target | (0, 0, 11) |
| Points that must stay in view | (-5.62, 0.85, 21.9), (5.62, 0.85, 21.9), (0, 5, -1.6): the near corners of the frame and the top of the far scenery |
| Fit | `fitPose` in the free rectangle, against its lower side. On 360 x 640 with the bar at the top: x 0, y 72, 360 x 556 |
| Tall screen | the pitch goes up degree by degree, to 62° at most, with the same convergence, until only 60 units are free over the scenery: the table takes the height, and a message has its place. 52° on 360 x 640 |
| Large screen held upright (`r.free.clear`), where nothing of the page lies over the table | the frame and every place of a ball on a rail take all the height, up to 66°, and the scenery goes on beyond the edge of the screen. The score and the message are between the two buttons |
| Wide screen, from 6:5 | another camera, low behind the flippers: convergence 0.4, and the pitch goes down from 66° until the near edge has 0.84 of the width, 26° at least. 26° on 1280 x 800, 33° on 1024 x 768. The frame, every place of a ball on a rail and the top of the far scenery, (0, 5, -1.6), are in view. Pause, score and message in a column at the left, help and view at the right |

| On a phone of 360 x 640 (computed) | y | px for one unit | ball |
| --- | --- | --- | --- |
| Far end, z 0 | 181 | 20.6 | 15 px |
| Row of goals, z 6.4 | 277 | 22.9 | 16.5 px |
| Middle, z 11 | 360 | 24.9 | 18 px |
| Flippers, z 18.6 | 533 | 29.0 | 21 px; a flipper is 65 px long |

**Why it reads as 3D at first sight.** The far edge is two thirds of the near one; ramps cross above the ball and drop their shadow on the floor; the scenery stands
up behind the arch, five units high, against a sky; the frame shows its thickness on three sides. *Test*: `measureDepth` gives a convergence of 0.66 ± 0.02; the
frame shows 9 px of side or more at the near corners, a bumper 16 or more; the playfield takes the whole width; in the first second after a launch the ball rises by
14 units and passes under a ramp.

**Why another camera on a wide screen.** Seen from high up, the table is a narrow column between two empty floors. Three ideas were drawn and measured on 1280 x 800:

| | Share of the screen | Ball at the flippers, at the far end | Flipper | |
| --- | --- | --- | --- | --- |
| 0.24.5: 66° | 31 % | 33, 24 px | 105 px | |
| Low, behind the flippers | 45 % | 49, 27 px | 158 px | chosen: larger where the player acts, all in view, still |
| Nearly from above, 78°, with the story at the sides | 25 % | 25, 22 px | 79 px | smaller than before |
| Follows the ball, 54° | 60 % | 54, 36 px | 172 px | 490 px of movement, and the flippers out of sight when the ball is high |

That camera was at 34° first, and cut the masts of Treasure Island and the top of the Nautilus. To have them whole at the same angle the table would lose a fifth of its share.
Lower still, at 26°, with a smaller far edge, they are in view and the table keeps its 45.6 %: it is wider and less tall, with a ball of 57 and 29 px and a flipper of 185 px.
`room.test.ts` holds the two ships under the top of the screen.

It costs nothing to a slow tablet, for a camera that stays still keeps its picture. From so low, what stands on the shoulders hides more of the floor behind it: `room.test.ts` holds
the share, the size of the ball, and a device that is turned during a round.

**Under and over.** What is before the ball hides it, by its depth and by nothing else: no ring, no mark, no pale copy, in 3D and in 2D. The light of a ball lies flat on
the floor or on its rail; turned to the eye, it would come out before what hides the ball. Nothing is drawn where a ball goes: it rolls under the plate of the near end,
whose top is at 0.9, and into a door that is wider than itself. What hangs lower than 0.72 leaves the top of a ball free (`crossed` in `testing/ways.ts`), and a
door that opens one way only, as the wafer and the cage of Hansel, opens before a ball that comes from behind. In 2D the ramps are opaque, and what stands higher than a ball is drawn after it: the plate and the
spinners by `view2d.ts`, the palms in the `roofs` of their table, the train, the steamer, the ram, the ship and the rock of the cave in `over` (`flat.ts`).
`testing/over.test.ts` takes the bodies from the 3D, plays the whole 2D view, and names the three places where 2D shows a thing otherwise. The renderer brings a
light that is turned to the eye nearer by its own size. `halo` in `view3d.ts` takes this back for the bubbles, the sparks and the bursts, and `hold` in `lamps.ts` for
every lamp that has a ball before it. Bubbles burst under a ramp, and a goal bursts on its lamp, not on the ball. At the
flippers nothing hides it. Where a ball would be lost for long, the scenery opens. The ramp to the hatch of the Nautilus has treads with
gaps, through which the ball under it is seen.

**The ball of steel.** It is a mirror, nearly grey: the far side of the room is bright, the near side, where the player stands, is dark, and the horizon between them crosses
the ball. The floor is seen at its foot alone, never as a ring, and a small lamp near the far edge; the window of the mood is not in it. At the levels `high` and `medium`, what
stands near it or lies over it darkens it, read from the map of the heights, and a slit of light still comes from the far side. At `low` nothing darkens it. At `plain`, without
lights, it is a cheap steel by its normal alone: bright, horizon, dark, lamp, without the floor; the lamp does not slide there.
This piece of shader is in `steel3d.ts`, in the pinball's own part: `SteelRenderer` adds it to the shaders when they are linked, so that the 3D part does not grow. The seed of
its material, which steel does not use, says that a shape is a ball and what colour its floor has. Each new scene supplies `floorRGB`. `FLOORS` is the fallback for the seven original published tables.
`testing/steel.ts` computes the colour of the ball with the numbers of `STEEL`; the formulas are written twice. It has the lights, the haze and the real camera of three screens, with
the ball near the flippers, in the middle and at the far end, on the left, in the middle and on the right. It leaves out the vignette, the grit, the sun in the haze, the pool of light, and what the map of the heights
really holds: a roof is there one share, the worst. With it each table proves that a third of the ball in the open, a tenth under a roof, and a third at `plain`, is 1.8 times brighter or darker than
each of its floors. The narrowest case is a hair over its limit: 0.101 for a tenth, under a roof, on the slope of the Nautilus after the dive, in the evening of a dark theme, at the far end of a phone.

A thing of wire carries the seed of the ball without its last five bits (`WIRE`). A rod is a few pixels wide: there the horizon is wider, by the size of a pixel
beside the radius of a rod (`soft`), so that the rod keeps a light side and a dark side and does not become a dotted line that shimmers when the camera moves. Its lamp goes away. The ball
never has this mark. On every table and every material, a light on a thing so thin that its side turns within a pixel is wider and weaker (`spread`, from `turn` on): wires, rails, small rims.

**The sound of steel.** `sounds.ts` comes in the later file, with the flat view. `rolling`, `rail` or `seabed` lasts as long as the ball rolls: on the table and on ramps of planks, on the other
rails, under water. One of them at most is heard, whatever the number of balls: that of the fastest one, and another ground takes over only when it is 1.3 times faster. The speed gives the
strength and the pitch; at rest, in a hole and on a ride, nothing. A hit has the sound of its matter, one for each update at most, and the strength of its
speed, whole from 24 units per second; a bumper strikes back, so it is never soft, nor is a sling that kicks. Walls and flippers have no event: a sudden change of speed tells them,
without what a push of the table has given. A ball that trembles in one place is heard three times, then
no more until it has moved.

**A ball never slides on nothing.** The way of a wire or of the lock stays over `LIP` = 0.88 until its drawing ends (0.6 for the plain shape of a table that nobody has drawn, `scenes/plain.ts`). The rest, 1.4 units to the floor, is still a line that the ball follows, but it has the shape of a fall: the ball nearly keeps its speed forward and comes
down faster and faster. A ball on the floor, 0.72 high, passes under the end.

**A ball has a weight, in the picture.** In the rules a ball has a height on a rail only: a ride holds it still at its start and throws it at its end, and a hole or a ramp puts it in their middle at once. The
picture shows what a ball of steel would do between these places (`settle` in `view3d.ts`): 24 units/s² of film pull it down wherever nothing is under it. A hole throws it up into what carries it. There it rolls
on with the speed that it had, and comes back to its place; it rolls up in the same way before it leaves, so its speed never changes at once. From the end of a ride or of a rail it falls with its speed. On a ramp and
in a hole it rolls to the middle from where it came. What carries it, and the shadow, are drawn with that ball (`riding` of a scene gives it). `testing/ride.test.ts` follows the drawn ball through every ride, ramp and
hole: nothing pushes it by more than 3.4 units/s from one update to the next, and in the air its weight alone does. Only two things throw it at once: a hole, and the hands of the monkeys.
The 2D view has no height to show: it keeps the places of the rules, with a shadow that says how high the ball is.

The most that its speed forward changes from its value at the end of the wire, with a ball that comes at 6 and at 12: 0.099 on Eighty Days, 0.094 on Twenty Thousand Leagues, 0.081 on Treasure Island, 0.080 on the Odyssey. It is a loss: a rail holds back a ball that goes faster than its `max` (8 or 9), and here it goes at 10 to 11. The test allows 0.35.

**What is behind stays behind.** Three rules hold on every table. `testing/order.test.ts` holds the first against what is drawn, on every rail, at the first step of the story. It reads the second and the third in the shaders that are sent; `testing/over.test.ts` also follows the lights around the ball under what lies over it. How the last two look is seen in a browser only.
- The shadow of the ball lies on the first thing under it (`drawShadow`). Planks, a hull and glass keep it, but for the end of a glass, where it fades from `LIP` to 0.2 lower. `open` of a scene names the rails of open wire: under them the small one, where the ball touches, comes on the floor from 0.5 down. The larger one, along the light, comes only within 0.25 of the floor and grows as the ball comes down: higher up it would fall through a wall, the frame or a wagon. On planks, in glass and on a ride it stays away over 0.08, and has the 0.25 of the others only in the last 0.3 of the way. So a ball that leaves its rail keeps the size of its shadow, and falls on it. A ball that is thrown into what carries it has its shadow there.
- A light comes at most `CLEAR` = 0.5 in front of its source, to clear its own lamp: what stands further in front hides it. So does a ball, even nearer than that: once the picture is drawn, `hold` (`lamps.ts`) reads its balls and its lights, and takes from the step of each light what would bring it before a ball that is in front of its lamp. Beside the ball the light has its whole step again. Over the table it fades before the floor cuts it. Out in the sky it has the depth of an upright sheet, else the sky cuts the upper half of a sunset. The edge of a thing in front of a light is as sharp as the thing.
- The still picture of the levels `medium` and `low` goes back a little in depth, so that what lies on the floor stays seen. At the edge of a thing it goes back by the slope of that thing alone, and not at all for a rod: else the ball came out before a rod that is in front of it. It costs no triangle and no call, and four readings of the depth where the picture has an edge.

A thing that hides a ball must also be wide enough for it. The ship of Twenty Thousand Leagues lay with its axis on the rail of the ride, and the ball is carried 0.36 over that rail: near the two doors it came through the plates. The axis now goes near the middle of the ball, and `testing/order.test.ts` holds the ball 0.05 under the plates from one door to the other, which is more than the step back of the still picture.

The last two are pieces of shader in `order3d.ts`, for this game alone.

`testing/rail-clearance.test.ts` holds the other half: nothing comes into the ball. At each level of drawing, and for each rail, it takes the triangles of the whole scene and asks how far the nearest one comes into the ball:
along the rail, on the ramp from any place of its mouth, on what carries it at every update, with the things that move by themselves in four of their places. The wires, their arms and their feet are checked in the same way, and so is
the glass. So a weak device keeps all the places of a wire: fewer of them cut the bends, and the ball with them.

It asks three more things of the floor, for the ball rolls there over things that were not always flat. A target that has fallen leaves nothing over 0.13 in the way of a ball: a stone goes down, a stake or a wolf lies half in the ground.
And each hole is seen before a ball falls in it: its mouth has another colour than the ground around it, or it is the dark of a cave. What stands there is under the ball that lies in the hole, or wholly behind it.

Last, the whole floor: at each step of the story, a ball is put at every place that it can reach, 0.1 apart. What stands beside it comes into it by 0.14 at most, what hangs over it by 0.07. An animal that stands where a ball can roll
gives way before it: the tiger of the Jungle Book and the ram of the Odyssey leap over the ball, the flames of a torch lie down under it, and a one-way door opens.

The colours of a floor are layers 0.0004 apart. A drawing by the processor mixes two of them when the lower one has triangles of several units: `rise` leaves room over such a ground, and under the mouth of a hole.

**The camera does not chase the ball.** It moves only while the ball is held or carried, and at the end: at most 6 % of scale and 12 px of place, 420 ms in and out,
back 200 ms before the ball is free. Never with reduced motion.

### 3.3 2D view

The plan of the table, as in `plans/*.svg` without the names: 26 px for one unit, x = 180 + 26 x, y = 18 + 26 z in a box of 360 x 592, a ball of 19 px. Same colours as the 3D floor, flat
shapes with one darker edge. A ramp is a ribbon at 50 % that passes over the ball, full where the ball has no room, and the ball on it is drawn over everything. Goals keep the same lamps and the
same arrow. A table can paint its floor in 2D with the same function as in 3D (`traced` in `flat.ts`), and draw what stands around it (`behind`, `things`) with the moments of the 3D view: `since`, `age`,
`left`, `riding`. A colour that changes comes from the brush (`mix`, `withAlpha`), which writes it in the same arrays at each frame. In the evening, on every table, the light is a fifth weaker on the table and half weaker around it; the lamps and the arrows keep theirs. A second floor (the Moon) is drawn over the far end on a disc at 92 %, and only while a ball is on it.

## 4. Physics

### 4.1 Guarantees

| Guarantee | How | Checked |
| --- | --- | --- |
| Reproducible: same seed, same gestures, same round on every device | fixed step of 1/60 s cut in 8; only `+ - * /`, `sqrt`, `floor`, `round`, `min`, `max`, `abs`, `imul`, which give the same bits everywhere. No `Math.sin`: `sincos` is a polynomial | `trace.json` holds twelve recorded rounds with the fingerprint of every position; the port must find the same |
| No wall is ever jumped | speed is held under 60 units/s: 0.125 unit in a substep, a third of the radius | 4,000 balls at 60 units/s in every direction: 0 out (m) |
| Stable on a slow phone | after a stall the core slows the game down instead of jumping; an update never depends on the time of a frame | one update costs 1 µs on the workstation (m); even a hundred times that would be 0.6 % of a frame |
| No ball ever stays | layout rules of 5.4; slings that tire; a small push after 3 s at rest as a last resort | the last resort never served in the rounds of section 6 (m) |

### 4.2 Values

| Value | | Value | |
| --- | --- | --- | --- |
| Pull towards the player | 16 units/s² | Kick of a bumper | 17 units/s, ± 10 % from the seed |
| Drag | 0.08 /s | Kick of a sling | 11, from an impact of 3 |
| Bounce: wood, rubber, metal, target | 0.42, 0.68, 0.50, 0.45 | Slings tire | each kick in a row is 28 % weaker; the row ends after 2.5 s without one. A bumper never tires: no ball may rest on it |
| Under 0.8 units/s against a wall | no bounce: the ball rolls | Flipper | 900 rad/s², 15.5 rad/s at most; bounce 0.28 |

A shot leaves a flipper at 35 units/s in the middle of the range, 44 for one in ten (m). The ramps ask for 25 to 29 (m): a shot from the last third of the flipper
climbs, a weak one rolls back, and it rolls back for real, because a rail keeps energy: one unit of height costs 110.

### 4.3 Parts

| Kind | What the ball meets | Counts when |
| --- | --- | --- |
| `bumper` | a round thing that always kicks | hit |
| `target` | a plate that tilts; `kick` throws the ball back; `lets` and `way` make it a flap: a ball smaller than `lets` goes in, any ball gets out | hit |
| `drop` | a plate that lies down when it is hit. A group stands up again together after `back` seconds | hit |
| `door` | a target that opens when its goal is done, and shows a hole | hit |
| `lane` | a line on the floor between two walls | passed upwards; `both` for either way |
| `spinner` | a wheel over a lane: it takes 0.16 turn per second for each unit/s of the ball, 9 at most, and slows down by its own weight | passed; each turn gives a point |
| `spot` | a disc on the floor; `size` changes the ball | rolled over |
| `hole` | catches the ball, holds it `hold` seconds, throws it `out` or sends it `to` a rail | caught |
| `zone` | `pull` to its middle, `swirl` around it, or `wind` | never |
| `rail` | ramp, wire, tunnel, flight or ride: the ball follows a line in space | arrived at the end |

A rail with `ride` carries the ball in so many seconds whatever its speed: a ship, a train, a carpet. With `fork`, the flipper held at the end chooses among three
ways. With `beats`, its `path` is not a few places for a curve: it is the place of the ball at equal times, because hands throw it under one weight (`toss` of the Jungle Book). With `swap`, the ramp changes for another one after each ride. With `lands: 1` it ends on the second floor.

### 4.4 Levels

| | Calm | Classic | Quick |
| --- | --- | --- | --- |
| Pace: the same film, slower | 0.74 | 0.90 | 1 |
| Length of the flippers; gap between them | 2.42; 0.86 | 2.24; 1.18 | 2.14; 1.36 |
| Help: most degrees by which a shot bends towards a lit goal | 10° | 5° | 0° |
| A lost ball comes back during | 20 s | 10 s | 8 s |
| Balls | 5 | 3 | 3 |
| Times a target must be hit | first number of `count` | second | third |

The help never changes the speed and never helps a shot that misses by more than its angle: the player keeps the merit. It is written in the rules of the game, in
one sentence, in both languages: "Easy and Medium: a good shot bends a little towards its goal. Hard: never."

## 5. A table is data

### 5.1 Format

```js
export default {
  id: 'ile-au-tresor',
  sides: { left: 'chest', right: 'goat' },          // names of the two side targets; `from: 196` starts the left wall lower
  walls: [{ p: [[x, z], ...], of?, id?, floor?, off? }],   // chains of capsules, 0.06 of radius; with an id, a step can switch them
  arcs: [{ c: [x, z], r, a: [from, to], of?, floor? }],    // degrees, 0 to the right, 90 far
  parts: { helm: { kind: 'spinner', p: [[x, z], [x, z]], aim: [x, z] }, ... },
  groups: [{ id: 'fort', ids: ['stake1', ...], back: 8 }],
  floors: [{}, { pull: 7 }],                        // a second floor, with its own weight
  flippers: [{ side, at, len, base, tip, rest, floor }],   // more flippers, moved with the others
  story: [ ...steps ],
};
```

Every part may have `floor`, `off` (absent at the start) and `aim` (where to shoot when its middle is hidden). Rails have `path`, a smooth line through points [x, y,
z]; `mouth`, the line where the ball enters; `wide`, the inner width; `solid`, the height under which the ramp is a wall for the floor (rule 10); `max`, the speed at which it
lets the ball down; `out`, `spread`, `to`, `ride`, `fork`, `swap`, `lands`.

### 5.2 Story

```js
{ id: 'fort', goals: [{ id: 'stake1' }, { id: 'crossing', by: 'plank', count: [1, 2, 3] }],
  inOrder?, on: [...], off: [...], keep: ['fort'], feel: { pull: 0.78, drag: 0.12 }, size: 0.44, gust: { ids: ['west', 'east'], every: 5 } }
```

`by` is the part that leads to a goal that no shot reaches directly. `count` is a number, or one for each level. `keep` holds a group of drop targets down. `feel`
and `size` change the ball for the step, `gust` makes zones take turns.

### 5.3 Lower third

Fixed, in `LOWER` and `SIDES`: two ledges that lead the ball to the flippers, two slings, two lanes, two soft walls whose feet are closed by the side targets. The
left one is a goal of the story. The right one throws the ball back at 20 units/s towards the middle.

### 5.4 Layout rules

Learned by trying; the validator proves them.

1. A gap between two faces is closed, or 0.9 wide at least. The ball is 0.72.
2. Every ledge slopes, and leads to a free way. A corner that looks up holds a ball.
3. Goals are seen from the tips of the flippers under 11 to 25° from the axis. A ramp has a mouth of 1.5 to 1.75 and an inner width of 1 to 1.1.
4. The way to a hole passes a ball away from the mouths beside it.
5. A hole or a rail throws the ball to a flipper or to a wall, never between the flippers.
6. The bumpers are at the far end: they give rest and points, never danger.
7. Nothing solid enters the lane of the launcher: a rail wall that passed its edge by 0.04 stopped balls there.
8. Nothing under a ramp counts for the story: the player could not see it.
9. A ball that changes its size can be anywhere when it changes: every closed room has a flap, never a plain door.
10. Under a ramp, what stops the ball is what is seen. The walls end where the largest ball of the table has room under the boards: `solid` 0.75 for a ball of 0.72,
    0.9 for the 0.88 of Alice. `skirts` in `cabinet.ts` draws boards exactly on those walls, and the flat view fills the ramp there. `testing/ramps.test.ts` checks
    every table.

### 5.5 Adding a storybook table

Copy The Jungle Book, the smallest published part (`jungle-book` / `livre-de-la-jungle`). Paths are under `src/games/flipper` unless rooted at the repository.

- [ ] **English stem.** Use it for `tables/<stem>.ts`, `stories/<stem>.ts` and `scenes/<stem>.ts`, including `.flat.ts` and any shared `.journey.ts` or `.paint.ts` scene files. Key `TABLES` in `tables/index.ts`, `STORIES` in `stories/index.ts` and the bilingual reference `STORIES` in `docs/design/pinball/texts.mjs` by stem. Match the reference data in `docs/design/pinball/tables/<stem>.mjs`.
- [ ] **French option value.** Use it for `table.id` and `parts/<value>.ts`. Once the part is ready, append its title in both `tables` maps in `texts.ts`, its caption in both `descriptions` maps in `selection/texts.ts` and its `loose` and `final` labels in both languages in `stories/show.ts`.
- [ ] **Table and copy.** Give `table.story` four ordered steps, each with an `id` and a `goals` list. Each goal names a part by `id` and can specify `by`, `count` (default 1 or a calm/classic/quick triplet) and `meter`. Use `inOrder` for sequential goals and `on`/`off` for entry changes. Export `fr`, `en` and `story = spoken({ fr, en })`. Each language has `title` (40 characters), `from` (60), `told` (60) and `steps` keyed by step id in story order. Each step has `name` (26), `goal` (60 per prompt) and `done` (60 on steps 1–3). Use `told` for the fourth step. Give ordered multi-goal steps one prompt per goal in goal order. Check the rendered status at 38 characters and each tutorial line at 60. Use “tu” in French.
- [ ] **Part and views.** Default-export a `TablePart` with `table`, `story` (direct import for language splitting), `scene(world)` and `flat(tools)`. Supply `aim.ball` and `aim.target` for a custom tutorial shot, and put any table-specific `sounds` on the part, keyed by part id. The 3D `Scenery` supplies `mood`, `lamps`, `trail`, `colors`, `floor(p)`, `still(w, room?)`, `draw(r, view)`, `parts` (all its drawn parts, excluding lanes), `icon(w, step)` and `settled(view)` (a new number when shadows need redrawing). Supply `floorRGB` with integer channels 0–31 and blue at least 1.
- [ ] **Test registrations.** Extend the registry count and chooser order assertions and add the custom tutorial target to `GOALS` in `index.test.ts` if needed. Add a deterministic trace against both simulations and retain the historical trace cases. Add the surfaces the ball rolls on to `UNDER[value]` in `testing/steel.ts`. In the scene's visibility test, pass that scene's `floorRGB` as the sixth argument of `lostOn` and test every step and seat.
- [ ] **Rail clearance.** A rail, its wires, and its feet never go through a ramp or scenery. Check the whole ball, both wires, feet, moving carriers across animation phases, see-through surfaces, fallen targets, holes and every place of the floor at each step with `testing/rail-clearance.test.ts`.
- [ ] **Plan and checks.** Add a §10 entry and generate its SVG with `node docs/design/pinball/plan.mjs <stem>`. Check same-story designs (§11) and title clearance before art. Prove shots with the plain scene and §6 validator. Check chapter order, tutorial, both views and languages, reduced motion, previews and offline reopening. Measure the production build for the 40,000 B base and 15,000 B per-part limits and check later and selection sizes.

`READY` derives from the title maps, the part loader and test `PARTS` discover the French-named file, and the validator discovers the English-named reference. Vite handles pack and language splitting from the file layout and imports.

An uphill spinner pass or a full rail arrival adds one unit to a matching lit goal, including a goal with a meter. `meter: 'turn'` also adds one per whole turn, including coasting and turns set in motion by a downhill pass. `meter: 'echo'` also adds two per rollback. A downhill pass itself gives zero units. A disabled part gives no meter progress. Whole spins still earn the spinner's turn payout while the rotor coasts.

Each event goes to the first matching lit goal in story order, including matches by a shared rail-mouth chain id. Only the first unfinished goal is lit in an ordered step. Units beyond zero are discarded. An accepted turn or rollback pays one goal award (1,000 × level, doubled during the final, or 10 in plain mode and the reference), in addition to any normal turn payout. The extra meter event leaves the chain, treasure and trip count alone and triggers no size change, swap, drop reset or door opening.

## 6. The validator

`node docs/design/pinball/check.mjs` proves for each table what a player would otherwise find out.

| Check | What it proves | How |
| --- | --- | --- |
| `data` | every name exists, every goal has a shape that can count | reads the table |
| `launch` | whatever the pull, the ball leaves the lane, then comes to the flippers | 21 pulls, at each step and each level |
| `rain` | no place keeps a ball | a ball is put down at rest every 0.125 unit wherever it has room, for every state of the doors, targets and walls: about 5,000 drops for each state. Each must come back to the flippers by itself in less than 60 s |
| `reach` | every goal can be reached from a flipper | the ball comes to a flipper in eight usual ways; a press is tried at every 1/60 s; the longest row of presses that reach the goal is the time that the player has |
| `rounds` | a story can be told, a round has the right length, no ball stops | three robots play with the errors of a human hand (0.06, 0.035 and 0.015 s) and aim at a goal one time in ten, one in two, or nearly always |

Limits: 100 ms to reach a goal at calm, 33 at classic; 9 stories told in 10 at calm, 1 in 2 for the child and 3 in 4 for the adult at classic; a median round of 45 s
to 5 min; no ball kept, no ball stopped.

**Result of 22 December 2026** (m): 24 rounds for each player and level, stories told and median length of a round. 239,000 drops, none kept; 1440 rounds, no ball
stopped; median scores from 448 to 826.

| Table | Calm child | Calm adult | Classic child | Classic adult | Quick adult | Quick fan | Shortest time to reach a goal: calm, classic |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Treasure Island | 100 %, 102 s | 100 %, 78 s | 63 %, 126 s | 100 %, 106 s | 54 %, 119 s | 88 %, 85 s | 200, 67 ms |
| Twenty Thousand Leagues, as built | 100 %, 104 s | 100 %, 72 s | 67 %, 131 s | 96 %, 126 s | 38 %, 94 s | 75 %, 95 s | 167, 50 ms |
| Eighty Days, as built, 300 rounds | 100 %, 121 s | 100 %, 93 s | 67 %, 172 s | 95 %, 134 s | 33 %, 189 s | 77 %, 165 s | 150, 67 ms |
| The Odyssey, as built, 300 rounds | 100 %, 92 s | 100 %, 67 s | 69 %, 108 s | 92 %, 81 s | 42 %, 87 s | 73 %, 73 s | 183, 67 ms |
| The Thousand and One Nights | 100 %, 118 s | 100 %, 85 s | 88 %, 145 s | 92 %, 114 s | 63 %, 173 s | 88 %, 122 s | 183, 67 ms |
| The Book of Tales | 100 %, 84 s | 100 %, 65 s | 67 %, 121 s | 92 %, 90 s | 42 %, 85 s | 79 %, 84 s | 183, 67 ms |
| The Nine Worlds, as built, 300 rounds | 100 %, 89 s | 100 %, 69 s | 81 %, 110 s | 96 %, 88 s | 53 %, 107 s | 83 %, 96 s | 167, 67 ms |
| From the Earth to the Moon | 100 %, 90 s | 100 %, 65 s | 79 %, 99 s | 92 %, 83 s | 50 %, 100 s | 88 %, 80 s | 183, 50 ms |
| Alice | 100 %, 118 s | 100 %, 77 s | 83 %, 118 s | 88 %, 106 s | 63 %, 102 s | 83 %, 82 s | 133, 33 ms |
| The Jungle Book | 100 %, 114 s | 100 %, 88 s | 83 %, 125 s | 100 %, 104 s | 79 %, 126 s | 96 %, 89 s | 117, 33 ms |
| Theseus & the Minotaur, as built | 100 %, 74 s | 100 %, 60 s | 79 %, 92 s (96 rounds: 61 %) | 96 %, 86 s | 79 %, 85 s | 83 %, 70 s | 183, 83 ms |
| Momotarō, as built (96 rounds per player) | 100 %, 95 s | 100 %, 65 s | 64 %, 115 s | 97 %, 100 s | 58 %, 105 s | 89 %, 90 s | 183, 67 ms |

**After the walls of the ramps were shortened, 23 December 2026** (m): the shortest times to reach the goals are the same to the millisecond on Treasure Island and
Twenty Thousand Leagues. Stories told in 100 rounds, before then after: Treasure Island, classic child 69 then 73 %, classic adult 96 then 99 %, quick adult 46 then
49 % and quick fan 78 then 73 % (400 rounds); Twenty Thousand Leagues, 73 then 64 %, 93 then 95 %, 36 then 32 %, 71 then 79 %. Calm stays at 100 %. All the tables
stay inside the limits, and no ball stops.

**After the ends of the pier of Treasure Island got a body, 24 December 2026** (m): until then a plain launch at 40 to 50 % of the pull sent the ball straight to the
right end of the pier, and at most of these strengths it sank into it. The right part of the pier ends at 30° instead of 18°, so that no pocket holds a ball beside the new
end. Stories told with the same seeds, before then after: classic adult 92.3 then 91.9 % (800 rounds), classic child 69.8 then 69.0 % (400 rounds). The table stays inside
the limits, and no ball stops. `through.test.ts` shoots at both ends of every arc on the floor of the tables that can be played.

**What it does not prove.** That a table is fun, that a real child plays like the robot, that a phone is fast enough. The numbers compare tables with each other: a
table that a robot tells half as often as the others needs an easier step before anybody plays it.

## 7. The view in 3D, shared by every table

### 7.1 One frame, ten scenes

The shared code owns the cabinet, the lower third, the lamps, the ball, the camera and every motion that belongs to a kind of part. A table only draws its own
things, and never computes an animation:

```ts
interface TableScene {
  look: SceneLook;                                         // hour, sky, lamps, haze: one constant
  floor(r: Renderer): void;                                // the picture of the floor, painted once by the 2D renderer on 10 x 21.4
  still(r3: Renderer3D): void;                             // everything that never moves, baked once
  draw(r3: Renderer3D, view: TableView): void;             // targets, doors, bumpers, the toy
}
interface TableView {
  time: number;                                            // seconds, stopped by a pause
  step: number; since: number; told: number;               // step shown, seconds since it began, 0 to 1 during the finale
  part(id: string): { up: number; hit: number; lit: 'off' | 'todo' | 'done'; turn: number };
  ball: { x: number; y: number; z: number; on: string | null } | null;   // `on`: the rail that carries it
  feel(id: string): void;                                  // applies the pose of the kind (7.4) to the current group
}
```

`up` goes from 1 (there) to 0 (gone or lying), already eased; `hit` is 1 at the impact and falls to 0; `turn` is the angle of a spinner. The view compares `sim.on`
with what it shows and reads the events of the round: it never changes the round.

### 7.2 Cabinet

Shapes, sizes and segments are in `pictures/kit.mjs`; each table changes the colours, and one ornament on each shoulder.

| Thing | Size | Material |
| --- | --- | --- |
| Floor | the outline of the playfield, flat, one picture of 640 x 1370 px; the lamps are drawn over it | lacquer: `enamel` with a gloss of 0.34 |
| Frame | 0.85 high, 0.62 thick, edges cut by 0.07; a brass line in its top; brass corners with a screw on the near side | varnish, iron, stone or ivory |
| Shoulders | 0.44 high, from the frame to the line that the ball follows, brass tube of 0.06 on the edge | as the frame, one tone lighter |
| Slings | three turned posts of 0.5, two ropes at 0.20 and 0.33, an enamel plate at 0.56 with an inlaid line | rope, varnish, enamel |
| Flippers | rubber band 0.30 high, enamel body 0.44, inlaid line, brass cap | rubber, enamel, brass |
| Apron | two sloping plates, the balls in reserve on the left in a brass groove, a porthole with the picture of the step on the right | varnish, brass, enamel |
| Launcher | a coil that shortens with the pull, a turned knob | steel, brass |
| Ball | polished steel `c4cad4`, 28 x 18 | steel |

### 7.3 Lamps in the floor

A lamp is a brass ring, a dark glass ring and a coloured glass: the dark ring keeps it readable on a light floor. Lit, it gives `glow` 0.62 and a halo of 2.5 times
its radius on the floor, never a real light.

| Lamp | Where | States |
| --- | --- | --- |
| Arrow, 0.34 long side | 1.3 unit in front of each story goal way and open floor way (`helm` and `pier` on Treasure Island) | amber `ffe600` (breathes 70–100 %, 1.2 s); steady blue `35b2e0` on other open ways during a chain window; green `1fc26a` for 400 ms when reached |
| Story, four discs of 0.21 | (-1.3, 14.15), (-0.7, 13.98), (-0.1, 13.98), (0.5, 14.15) | green done, amber present, grey `d9e2ea` to come |
| Ball saver, 0.26 | (-0.4, 21.1), on the plate under the flippers | orange `ff9a4a` while a lost ball comes back; it blinks three times in the last 2 s, slowly (0.5 s) |
| Lanes, 0.19 | (-3.77, 14.75), (2.97, 14.75) | a short light when the ball passes |

Never more than one arrow that breathes for each goal, and at most five lit arrows total (active goals first, then steady blue open ways). Colour never speaks
alone: an arrow has a shape, a goal breathes while a blue chain arrow is steady, and a lamp done shows a tick on the plate of its goal.

**The share of the screen** that the frame of the table takes, in percent, held by `room.test.ts`: before the version 0.24.5, with it, then with the low camera of the wide screens.

| | 1280x800 | 1280x720 | 1920x1080 | 1024x768 | 800x1280 | 768x1024 | 720x1280 | 360x640 | 412x915 | 640x360 | 915x412 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Before | 22.0 | 19.3 | 21.1 | 26.2 | 61.5 | 49.5 | 57.5 | 57.5 | 51.6 | 14.6 | 12.6 |
| 0.24.5 | 31.5 | 28.3 | 28.6 | 37.8 | 68.0 | 58.4 | 66.6 | 57.5 | 51.6 | 27.3 | 22.1 |
| Now | 45.6 | 40.9 | 41.4 | 47.1 | 68.0 | 58.4 | 66.6 | 57.5 | 51.6 | 39.6 | 31.9 |

### 7.4 Motion of each kind

All motions start at the event, in the same frame. They are visual: the physics is already further. With reduced motion, everything is drawn at its end, and the
halos and sparks are left out.

| Event | Motion | Time | With |
| --- | --- | --- | --- |
| Flipper | follows the physics, no smoothing | | |
| `bumper` hit | squashed to 0.86 of its height and 1.07 of its width, then 1.06, then 1; `glow` 0.3 | 160 ms | 4 sparks in its colour |
| Sling | its rope bends inwards by 0.18 and comes back | 90 ms | the plate glows 0.2 |
| `target` | tilts back by 8° and returns with one swing | 140 ms | 4 sparks |
| `drop` | lies down backwards; stands up again with a small overshoot (1.05) | 120 ms; 240 ms | dust: 3 discs |
| `door` | shakes twice by 4°; opens as the table says when its goal is done | 200 ms; 500 ms | 10 sparks when it opens |
| `lane`, `spot` | its lamp runs in the direction of the ball | 250 ms | |
| `spinner` | turns by the angle of the physics | | a click for each turn, later |
| `hole` | the ball rolls to its middle and sinks by 0.3; before it leaves, the edge glows for 200 ms | 120 ms | |
| `rail` | small lamps run along it ahead of the ball | 300 ms | |
| A goal is reached | its lamp turns green, a tick is drawn on it | 200 ms | 10 sparks |
| A step is done | the set piece of the table, at the far end | 1 to 2.5 s | then the new arrows light one after the other, every 90 ms |
| Told | the finale of the table; all lamps of the story light in a wave; the final begins | 30 s of film | 24 sparks; the camera steps back by 4 % |
| Lost | lamps go down to 40 % | 600 ms | nothing else |
| Push | the whole table, camera included, moves by 4 px in that direction and comes back | 180 ms | scenery on the frame trembles for 300 ms |

**The ball** leaves a trail only above 22 units/s: 8 discs over 120 ms, amber in warm tables, cyan in cold ones. On a ramp it is lit by the lamps it passes. Its soft
shadow lies on the first thing under it ([3.2](#32-camera)).

**What a set piece may not do:** hide the part of the floor below z 9, change the light of the lower third, move the floor, or last after the ball comes back to the
flippers.

### 7.5 Light

Each table has its own hour, which belongs to its story: sunset, deep sea, night of lamps. So the pinball is an exception to the rule "light theme by day, dark theme
in the evening" for the exposure of a story, 1.12 in light and 1 in dark. In a dark theme it is evening on the table (`view.dark`), and each scene lights its own lamps, in its own file:
the storm lantern beside the chest of Treasure Island, under the last light of the sun; the night of London on the quay, with its street lamps and its windows; the small windows of the
Nautilus, lit in a dark lagoon that the dive makes darker still; a low sun and two bowls of fire on the Odyssey, whose cave stays a night; northern lights and a warmer forge in the Nine Worlds.
The light of a lamp lies on what it lights: no halo lies over the table, and those that stay in their place belong to `far`, so to the still picture. Each evening but that of the Nautilus
has a warm light on the edge of the ball. At `low` and `plain` the evening adds no lamp, only what shines by itself, and at `plain`, which has no lights, the dark of the page lies over the picture, more of it far away. `testing/evening.test.ts`
holds the ball as easy to see as by day. One key light with shadows, one sky, one rim, and two small lamps
at most. `testing/evening.test.ts` also holds the floor under them no brighter than by day.

### 7.6 Budget

| | High and medium | Low | Plain |
| --- | --- | --- | --- |
| Triangles, all of them | 100,000 at most | 45,000 at most | 25,000 at most |
| Triangles outside the models: balls, lamps, sparks | 12,000 | 6,000 | 4,000 |
| Draw calls | 40 at most | the same | the same |
| Shadows | the still part once, when a table opens; what moves, over a copy of it, when it has settled; ball and flippers leave soft discs | soft discs only | soft discs only |

A ball moves in every frame. With maps that are drawn again when any solid moves, a table would cost its triangles twice, sixty times a second. That is
why the lot of the engine starts with `still` (section 8).

**The cut.** `kit.ts` reads `r.level` and gives each `Pen` its `cut`: 0 at high and medium, 1 at low, 2 at plain. The pen itself takes two sides out of five
from its tubes, lathes, lumps and sheets at 1 and three at 2, leaves out the lower side of the plates, and gives sharp edges to the boxes at 2. A scene asks
`w.cut` for the rest: at 1, `around`, what stands outside the frame, comes only with a still picture (below), where it is drawn once; at 2, the small things of the floor go too. Never cut: the
flippers, the arrows, the lamps, the targets, and the outline of what the ball meets, which the tests check at each level. The ball has 28, 17 or 16 sides, those that wait and the
pearls fewer. The discs of the trail and of the lamps are piles of thin circles: six of 16 sides, four of 12 at 1, three of 10 at 2, each a little stronger, so that
they give as much light. At plain nothing glows, so the lamps have their full colours there.

The cut belongs to the level of the device. It is chosen when the models are made, at the first frame of a round, and it changes in a round only if the renderer itself goes
down a level, in that very frame: the lights and the size of the picture change there anyway. The level comes back between two rounds only, and the next round makes the
models of its own cut. `look.set` names the cut, so the renderer frees those of the other one. High and medium share theirs: only the shadows are drawn again.
`levels.test.ts` plays rounds that drop and climb with the real renderer, and compares each picture and what the shadow maps hold with those of a fresh one.

**Sixty pictures per second.** The pinball gives `FluidRenderer`: the steps, and what the picture loses at each, are in [3D_GAMES.md](3D_GAMES.md). Under `high`, `still` and
the `far` of a scene are in a picture that is kept: clouds and sun, rays of light, kelp, a planet at rest, the light of street lamps, and the sand or the sky that the plain level draws apart. The picture has 80,000 triangles at most
at medium, 50,000 at low and 20,000 at plain; what moves over it, 32,000, 13,000 and 9,500. Shaded pixels for each pixel of the screen, on
1280 x 800, counted by `src/gl3d/testFill.ts`:

| | Before: opaque, translucent, discs | Now, with one plain copy of the picture |
| --- | --- | --- |
| Treasure Island: high | 1.52, 0.12, 0.38 | 1.70, 0.04, 0.30: a larger table |
| Treasure Island: low | 1.50, 0.07, 0.38 | 0.07, 0.03, 0.02 |
| Twenty Thousand Leagues: high | 1.62, 0.65, 0.02 | 2.04, 0.14, 0.03: a larger table |
| Twenty Thousand Leagues: low | 1.51, 0.67, 0.02 | 0.04, 0.03, 0.03 |
| Eighty Days: low | not measured | 0.12, 0.02, 0.03 |

With the low camera of the wide screens, when it was at 34°, a second and a half after the launch: 1.99, 0.15, 0.48 and 0.11, 0.04, 0.05 for Treasure Island at high and low; 2.33, 0.30, 0.04 and
0.07, 0.04, 0.04 for Twenty Thousand Leagues. What moves is larger, and still a tenth of the screen.

The canvas has 0.41 of these pixels at the fourth step. The ball is drawn between its last two places, and the flippers a little ahead of the physics, so that they rise in the
frame of the touch. `fluid.test.ts` holds the pixels, the calls, the triangles, the bytes and the objects of a frame, and the same round whatever the frames are.

**The proof.** `testing/story.ts` plays each table from its first step to four seconds after its end, with the real rules and the real view: the parts of each step are there, and the
most balls wait (Easy has five). Two balls roll all the time. One goes up the ramp and through its ride; the other stays on the floor, never slower than 26 units/s, so its trail is
always whole (the view draws the trail of the first ball only). A ride that the ramp does not lead to has a ball of its own: on Eighty Days, a third one is in the train while the second
goes up the quay. The view gets enough hits for its 40 sparks to fly in every picture, the lamps of the lanes are lit, and the targets and the lanes move what is beside them. The last goals
of a step are reached together: four arms still fall, with four green lamps, when the whirlpool begins. This is more than a round can show. `view3d.test.ts` draws every update of three
such stories at each level, checks that the trail, the sparks, the balls and the lamps are really in the pictures, and compares the worst one with the limits. The screens take
turns, by day and in the evening of a dark theme. The worst pictures:

| | All triangles | Outside the models | Draw calls |
| --- | --- | --- | --- |
| Treasure Island: high, low, plain | 97,217, 36,543, 24,734 | 8,618, 4,440, 2,972 | 34 |
| Twenty Thousand Leagues: high, low, plain | 96,448, 40,236, 23,906 | 7,112, 4,700, 3,064 | 37, 35, 37 |
| Eighty Days: high, low, plain | 73,193, 32,838, 21,259 | 7,176, 4,114, 2,992 | 37 |
| The Odyssey: high, low, plain | 73,540, 36,641, 21,976 | 6,954, 3,916, 2,794 | 36, 36, 37 |

Treasure Island in one still picture, before two balls were counted and before the lamps and the trail were made lighter, 360 x 640, software rendering on two cores:

| | High | Medium | Low | Plain |
| --- | --- | --- | --- | --- |
| Triangles before the cut | 94,222 | 94,222 | 94,222 | 94,222 |
| Triangles | 94,222 | 94,222 | 34,374 | 23,590 |
| One frame, before | 1,376 ms | 726 ms | 415 ms | 68 ms |
| One frame | 1,241 ms | 711 ms | 343 ms | 38 ms |

The device was busy with other work: two measures of the same picture can differ by a tenth. The pictures at high and medium are the same as before, to the pixel at high.

## 8. What the core and the engine lack

The core needs nothing: `fingers`, the fixed step, `swipe` and `draft` are there.

| Addition to `src/gl3d` | Interface | Who else needs it | Effort |
| --- | --- | --- | --- |
| Still scenery | `still(key: string, draw: () => void)` in `Renderer3D`. `draw` runs only when `key` changes. Opaque shapes are written in one buffer, in place: position, normal, colour, material, seed. The same program draws them: the rows of the matrix and the size become constant attributes (`vertexAttrib4f`), so a table is one call. Its shadows and heights are drawn once in the maps of `shadows.ts`; while `still` is used, moving shapes receive shadows but cast soft discs only | rooms, tracks and gardens of every 3D game | 250 lines and their tests |
| Picture | `pictures(set)` and `picture(...)`: lot 8 of the direction, brief in section 2 of `3D_GAMES.md`. The pinball adds one need: a picture on a mesh, with the place on the floor as its coordinates | cards, boards | built by the cards lane; 40 lines more |
| Light effects | `spark`, `halo`, trail: lot 9 of the direction | every game | 150 lines |
| Second lamp | `SceneLook.lamps`, two at most, instead of `lamp` | rooms with a lamp and a fire | 20 lines |
| Shapes | `tube(points, radius, sides)`, `lump(seed, size, detail, amount)` in `shapes.ts`: they are in `pictures/kit.mjs` and `pictures/render.mjs` | plants, rocks, ropes | 80 lines |
| Materials | `sail` { gloss 0, leaf 0.95, grain fine }, `rubber` { gloss 0.16, sharpness 26 }, `glass` { gloss 1, sharpness 300 }: three of the five free slots | ships, wheels, windows | 10 lines |

Materials of the pictures that have no slot of their own: lacquer is `enamel`; rope is `straw`; rock is `stone`; iron is `steel` with a darker colour; jelly and wet
skin are `skin` and `ceramic` with a little `glow`.

## 9. The stories are free of rights

All links read on 22 December 2026. This is the reading of a designer, not the advice of a lawyer.

| Where | Rule today | Source |
| --- | --- | --- |
| Canada | life of the author and 70 years after the end of the year of the death. The term was 50 years until 30 December 2022, and what was free then stays free: every author who died in 1971 or before | [Guide of the Canadian Intellectual Property Office](https://ised-isde.canada.ca/site/canadian-intellectual-property-office/en/guide-copyright) |
| European Union | life of the author and 70 years: every author who died in 1955 or before | [Directive 2006/116/EC, article 1](https://eur-lex.europa.eu/eli/dir/2006/116/oj/eng) |
| United States | every work published there before 1 January 1931 | [Copyright Office, circular 15A](https://www.copyright.gov/circs/circ15a.pdf) |

| Table | Text, first published | Author, died | Canada | EU | USA |
| --- | --- | --- | --- | --- | --- |
| Treasure Island | [Treasure Island](https://www.gutenberg.org/ebooks/120), 1883 | [R. L. Stevenson](https://catalogue.bnf.fr/ark:/12148/cb11925554s), 1894 | free | free | free |
| Twenty Thousand Leagues | [Vingt mille lieues sous les mers](https://www.gutenberg.org/ebooks/54873), 1870 | [Jules Verne](https://catalogue.bnf.fr/ark:/12148/cb11928016k), 1905 | free | free | free |
| Eighty Days | [Le Tour du monde en quatre-vingts jours](https://www.gutenberg.org/ebooks/46541), 1872 to 1873 | the same | free | free | free |
| From the Earth to the Moon | [De la Terre à la Lune](https://www.gutenberg.org/ebooks/799), 1865 | the same | free | free | free |
| The Odyssey | [Leconte de Lisle's prose](https://www.gutenberg.org/ebooks/14286), 1867; [Butler's](https://www.gutenberg.org/ebooks/1727), 1900 | Homer; the translators, 1894 and 1902 | free | free | free |
| The Thousand and One Nights | [Les Mille et Une Nuits](https://www.gutenberg.org/ebooks/15371), 1704 to 1717 | [Antoine Galland](https://catalogue.bnf.fr/ark:/12148/cb11903946c), 1715 | free | free | free |
| The Book of Tales | [Contes](https://www.gutenberg.org/ebooks/20972), 1697; Kinder- und Hausmärchen, 1812 | [Charles Perrault](https://catalogue.bnf.fr/ark:/12148/cb119192165), 1703; [Jacob](https://catalogue.bnf.fr/ark:/12148/cb11905931t) and [Wilhelm Grimm](https://catalogue.bnf.fr/ark:/12148/cb125242634), 1863 and 1859 | free | free | free |
| The Nine Worlds | [The Younger Edda](https://www.gutenberg.org/ebooks/18947), translation of 1880 | Snorri Sturluson, 1241; R. B. Anderson, 1936 | free | free | free |
| Alice | [Alice's Adventures in Wonderland](https://www.gutenberg.org/ebooks/11), 1865 | [Lewis Carroll](https://data.bnf.fr/fr/11885918/lewis_carroll/), 1898; pictures of [John Tenniel](https://catalogue.bnf.fr/ark:/12148/cb11926193t), 1914 | free | free | free |
| The Jungle Book | [The Jungle Book](https://www.gutenberg.org/ebooks/236), 1894 | [Rudyard Kipling](https://catalogue.bnf.fr/ark:/12148/cb13091505s), 1936 | free since 1987 | free since 2007 | free |

Canada and EU: from the year of death and the rules above. USA: every page of Project Gutenberg linked in the second column says "Public domain in the USA." Where a
page does not give the year of publication, it comes from general knowledge; none is near a limit.

Every sentence of the game is our own, in both languages: no translation is quoted, no picture is copied.

**Later versions that are still protected.** Nothing of them may appear, not even as a nod.

| Table | Belongs to a later version | What the book gives instead |
| --- | --- | --- |
| Treasure Island | the "Arr" and the growl of the [film of 1950](https://www.smithsonianmag.com/smart-news/film-version-treasure-island-gave-us-our-image-pirates-180967149/); every pirate of later films and parks | the apple barrel, the stockade, the goat, the cave |
| Twenty Thousand Leagues | the [submarine of the film of 1954](https://www.waltdisney.org/blog/20000-leagues-under-sea-70-whale-tale-harper-goffs-influence): ridge of spikes, bulging eyes, ornate iron. Also the English [translation of F. P. Walter](https://www.gutenberg.org/ebooks/2488), marked "Copyrighted" although it is on a free site | a smooth spindle of steel with a platform, a pilot's cage, a lantern |
| Eighty Days | the [balloon](https://en.wikipedia.org/wiki/Around_the_World_in_80_Days_(1956_film)), which comes from the film of 1956 | trains, steamers, an elephant, a sledge with a sail |
| The Odyssey | modern translations; monsters of games and films | winds in a bag, a rock before a cave, twelve axes |
| The Thousand and One Nights | the blue genie, the names and the clothes of the film of 1992 | three words that open a rock, a carpet, a great egg |
| The Book of Tales | the names of the [seven dwarfs](https://en.wikipedia.org/wiki/Seven_Dwarfs), the dresses and the songs of films | pebbles, a bobbin, a pumpkin, four musicians |
| The Nine Worlds | the heroes of comics and games; the English [text of A. G. Brodeur](https://www.gutenberg.org/files/73533/73533-h/73533-h.htm), 1916: free in the USA, perhaps protected in the European Union until 2041 (year of his death *unverified*) | a hammer with a short handle, a horse with eight legs |
| From the Earth to the Moon | the Moon with a face hit by a rocket (film of 1902); the red and white chequered rocket of a comic | a gun cast in the ground, a shell with a window |
| Alice | the talking doorknob, the striped cat and the songs of the film of 1951 | the little door, the bottle, the cake, hoops made of soldiers |
| The Jungle Book | [King Louie](https://en.wikipedia.org/wiki/King_Louie), the songs, the hypnotic villain of the film of 1967. In the book the monkeys [have no king](https://en.wikipedia.org/wiki/Bandar-log), and the python is a friend | the same |

Not verified: registers of trade marks for the names of the tables and of the game; a page of a public library for the German text of Grimm, whose dates of death are
those of the French national library.

## 10. The tables

**How to read a plan.** It is drawn from the data. A number in a black circle is the step in which the part is a goal. Blue ribbon: ramp; blue line: wire or flight;
pink dots: ride; red disc: bumper; yellow disc: spot; dark disc: hole; orange bar: target; brown bar: drop target; purple bar: door; dashed line: lane.

Places are (x, z), or (x, y, z) when the height matters. Colours are sRGB. The light of each table is in `lights.mjs`, in the fields of `Mood`. In the texts, the
sentence in italics is said when the step is done.

### 10.1 L’Île au trésor · Treasure Island

<img src="design/pinball/plans/treasure-island.svg" width="270" align="right" alt="Plan of the table Treasure Island">

A map on parchment, laid on a beach at sunset. A ship carries the ball over the sea, and the treasure is not where the cross says. **Complete: ready to build.**
Shapes: `pictures/treasure-island.mjs`.

**The toy: the ship that carries the ball.** The gangplank climbs on the left to a schooner that lies beyond the arch, sails up. When the ball comes on deck, she
heels by 4° under its weight, the gangplank lifts by 20° in 300 ms, and she sails 4.3 units to the right during the 3 s of the ride, on the same curve as the ball.
Her sails fill, three discs of foam open at her bow. She leaves the ball at the top of a ramp of steel wire that winds once around the palms of the hill and comes down to
the right flipper. Then she sails back empty in 4 s.

| Step | Français | English |
| --- | --- | --- |
| 1 `chest` | **Le coffre du marin.** Ouvre les trois serrures du vieux coffre. *Une carte ! Elle montre une île et une croix rouge.* | **The seaman’s chest.** Open the three locks of the old chest. *A map! It shows an island and a red cross.* |
| 2 `ship` | **Le départ.** Monte par la passerelle : le navire attend. *Terre ! Mais l’équipage prépare un mauvais coup.* | **Setting sail.** Go up the gangplank: the ship is waiting. *Land! But the crew is up to no good.* |
| 3 `fort` | **Le fortin.** Couche les quatre pieux qui barrent la colline. *La voie est libre. Où est la croix ?* | **The stockade.** Lay down the four stakes that bar the hill. *The way is clear. Where is the cross?* |
| 4 `cross` | **La croix rouge.** Creuse sous la croix rouge. / Le trou est vide ! Cherche dans la grotte. *Ben Gunn avait mis le trésor à l’abri. Il est à toi !* | **The red cross.** Dig under the red cross. / The hole is empty! Look in the cave. *Ben Gunn had moved the treasure to safety. It is yours!* |

| When | What moves |
| --- | --- |
| Each lock of the chest | the lid jumps by 6° in 140 ms and one lock falls open |
| Step 1 done | the lid opens to 55° in 500 ms, the rolled map rises by 0.8 and unrolls; the dashes of the route light up on the floor, from the chest to the gangplank, in 900 ms |
| Step 2 done | at the end of the crossing the cave starts to glow (0 to 0.45 in 600 ms); three gulls leave the hill |
| Each stake | three posts fall back in 120 ms and lie half in the sand, so that a ball rolls over them; a little dust |
| Step 3 done | the wind rose of the floor turns once in 1.2 s and stops on the red cross, which lights up |
| The pit | sand jumps (8 discs), one single coin lies at the bottom |
| Told | the 60 coins of the cave slide out by 0.4, the goat jumps twice, the flag goes up on the ship |

**Scene.** 86,000 triangles in all (r).

| Thing | Place | Size, shape | Colour and material | Triangles |
| --- | --- | --- | --- | --- |
| Sea | behind the arch, bends down with the distance | round, to z -14 | `1f8f96` to `2a5f9c`, water | 5,700 |
| Beach | all around the frame | dunes of 0.1, two crates, a coil of rope, a rowing boat, starfish | `ecca8e`, earth | 9,000 |
| Floor | | chart: sea `74aaa4`, land, ink `5a3418`, red cross `b0281e` at (-0.4, 10.9), wind rose at (-0.4, 16.4), a whale, a sea serpent | `e2c48d`, lacquer | 1,000 |
| Frame | | see 7.2 | varnish `4a2b1e`, brass `dba94e` | 2,000 |
| Pier | inner side of the arch, two pieces | posts of 0.085, 0.48 high, rails at 0.20 and 0.42, rings of rope | varnish `7a4b2a` | 4,100 |
| Gangplank | on `plank` | planks of 1.12 x 0.08 every 0.3, each with its own tone, rope rails at 0.42, legs | wood `9a6236`, rope `e6d3a4` | 5,700 |
| Schooner, moves | (-1.55, 0.5, -1.55) | 4.7 long, 1.35 wide, two masts, sails up to 4.8 | sail `f4e6c4`, varnish, a red flag | 4,100 |
| Spy-glass Hill | (1.9, 4.4) | rock of 1.2, 1.95 high, grass on top, 26 tufts, palms of 1.6, 1.25 and 1.4 | stone `a3907a`, leaf `7f9c3c` | 6,600 |
| Cave | (1.72, 5.3), behind its hole | mouth of 0.66 x 1.06 between nine stones; 60 coins, in which the ball lies | dark `120a08`, glow `c85a08`, brass `f7c840` | 7,500 |
| Fort, moves | on the four `stake` | three posts for each, 0.95 to 1.03 high, two ropes | turned `9a6a3c` | 800 |
| Barrels of apples, move | the three `barrel` | 0.62 wide, 1.0 high, hoops, red apples | wood `b9793a`, brass | 10,600: half is enough |
| Ramp of wire | on `wire` | two rods of 0.045 that carry the ball, 0.4 apart, two that keep it in, 0.86 apart and 0.44 higher, opening at the end, hoops of 0.038 under them, half as many around the palms; four posts of 0.07 with a foot, one on the floor and three on the wall of the lane, each under a hoop that every level has. At every level a rod keeps the places of its hoops and of the bends; inside a bend tighter than the ramp it has a round corner. `testing/rods.test.ts` holds the ball inside and the posts on their hoops, on all the ramps of open wire, and keeps the lane of the launcher free on the five tables | the steel of the ball | 7,800 |
| Sea chest, moves | on `chest` | 1.42 x 0.60 x 0.74, bands, three locks, coins, a rolled map | varnish `8a4a26`, brass | 1,900 |
| Ben Gunn's goat, moves | (3.87, 11.9) | 0.75 high on a flat rock of 0.33, red collar; between its target and the lane, it looks at the player, clear of the rods, of the ball and of the lane, also when it jumps | fur `efe6d6` | 1,500 |
| Helm, moves | (-4.5, 0.62, 6.4) | wheel of 0.36, eight handles to 0.47 | varnish `8a4a26` | 600 |
| Parrot | (3.2, 0.42, 7.3), on a post | 0.8 high; it turns its head to the ball twice a round | fur `2f9e4f`, `d8402c`, `2f6fd0` | 1,200 |
| Lower third | | slings `1f5560`, flippers `b52f24` with a band `f3e6cc`, a storm lantern on each shoulder at (-4.6, 14.1) and (3.82, 14.1) | shoulders `6b3f28` | 9,100 |

**Light.** The sun is low on the left, behind the sails: long shadows fall to the right and towards the player, the edges of the wood are orange, the shade is blue.
By day the cave is the only lamp, and the lanterns only glow. In the evening of a dark theme the left one lights the chest and the sand beside it, and both have a halo.

**Sounds, for later.** `lock` iron that springs; `gangplank` planks that rattle faster with the ball; `sail` canvas that fills; `stake` wood on sand; `gold` five or
six coins, not a shower; behind, small waves and one gull from time to time.

**Traps.** The sails must stay behind z -0.8, or they hide the barrels. Red is for the flippers and the cross: nothing else on the floor is red. The coins are part
of the still scenery until the finale.

### 10.2 Vingt mille lieues sous les mers · Twenty Thousand Leagues Under the Seas

<img src="design/pinball/plans/twenty-thousand-leagues.svg" width="270" align="right" alt="Plan of the table Twenty Thousand Leagues">

The table lies on the sea floor, beside the submarine. The ball goes in through the hatch, crosses the lit salon, and comes out in another world, where it falls
slowly. **Built.** Shapes: `pictures/twenty-thousand-leagues.mjs` at first, then `src/games/flipper/scenes/twenty-thousand-leagues.ts`.

**The toy: the dive.** The first step plays in the shallows: the light of a lagoon, the usual weight. When the ball enters the hatch, it rolls for 2.6 s through the
salon, seen through the large window, with a warm light that follows it. During these 2.6 s the whole scene sinks: the light goes from `before` to `mood` of
`lights.mjs`, the haze closes in, 12 columns of bubbles rise. When the ball comes out of the lock, everything is deep under water, and stays so: weight 0.78, drag
0.12 more, a wake of bubbles instead of a trail. The player feels the story in the fingers.

| Step | Français | English |
| --- | --- | --- |
| 1 `monster` | **Le monstre des mers.** Frappe ses écailles : est-ce un animal ? / C’est du fer ! Entre par l’écoutille. *Le Nautilus plonge. Regarde par la vitre !* | **The sea monster.** Knock on its scales: is it an animal? / It is iron! Go in through the hatch. *The Nautilus dives. Look through the window!* |
| 2 `wonders` | **Le jardin sous la mer.** Va voir le corail, l’Atlantide et la perle. *Une ombre passe devant la lanterne…* | **The garden under the sea.** See the coral, Atlantis and the pearl. *A shadow passes in front of the lantern…* |
| 3 `squid` | **Les bras du poulpe.** Repousse les quatre bras. *Il lâche prise. Mais la mer se met à tourner.* | **The arms of the squid.** Push back the four arms. *It lets go. But the sea begins to turn.* |
| 4 `maelstrom` | **Le Maelstrom.** Laisse-toi prendre par le tourbillon. *Te revoilà à l’air libre : à toi de tout raconter !* | **The Maelstrom.** Let the whirlpool take you. *Back in the open air, only you can tell it all.* |

| When | What moves |
| --- | --- |
| A knock on the plates | the ring of iron: a wave of light runs along the rivets in 400 ms; at the last one a plate slides open, and an eye of light looks out |
| Step 1 done | the dive, above |
| The coral | the polyps open one after the other, 40 ms each |
| The clam | shakes, then opens from 12 to 54° in 700 ms; the pearl lights the floor around it |
| Step 2 done | the lantern of the submarine turns to the left in 1 s and shows the arms of the squid, which were only shapes in the haze |
| Each arm | bends away by 25° in 160 ms, then slides back behind the reef in 600 ms |
| Step 3 done | the light of the surface starts to turn; the sand of the floor draws a spiral of nine arcs, one every 90 ms |
| The whirlpool | the ball circles faster and lower for 2.4 s, drawn in the middle of nine turning arcs, and falls |
| Told | bubbles rise everywhere, the light comes back from above in 1.6 s, the ball floats up into daylight |

**Scene.** 100,000 triangles in all (r): the most of the ten.

| Thing | Place | Size, shape | Colour and material | Triangles |
| --- | --- | --- | --- | --- |
| Sea floor | all around | low dunes, darker with the distance | `4f8f86` to `1c5a66`, earth | 3,900 |
| Floor | | blue enamel chart: route in brass, a depth gauge, the whirlpool at (-0.5, 9.7), a net of light | `0d4a63`, lacquer | 1,000 |
| Frame | | with 58 rivets of 0.06 | iron `17404c`, brass `dba94e` | 4,600 |
| Submarine | (0.15, 2.3, -0.36), turned by 16° | a smooth cigar of 9.6 x 1.36, plates and lines of rivets, a platform, a pilot's cage, a lantern, side planes, a spur, a propeller with four blades; an oval window of 2 x 1 on the salon | steel | 9,700 |
| Ramp to the hatch | on `hatch` | steel plates, brass rails, a small light every 0.9 | `6f97a3` | 4,500 |
| Glass tube of the lock | on `lock` | five thin rods and a brass ring every 0.96, bubbles inside | glass `bfeef0` | 5,600 |
| Reef | (-4, 5) to (-3.5, 9) and along the arch | rocks of 0.5 with corals of 0.6 | stone `5f7f86`; `ff7a6a` `ffb04a` `e85a9a` `b57ae8` | 9,700 |
| Gate of Atlantis | (-4.46, 6.4) | two columns of 1.0 and a lintel; three more in ruins outside | stone `c9cbb4` | 2,200 |
| Jellyfish, move | the three `jelly` | bell of 0.62, 1.1 high, eight arms that lag behind | `ff5fae` `7a8cff` `36e0e8`, glow 0.35, halo | 4,500 |
| Plates, move | on `plates` | a piece of hull of 1.44 with 14 rivets | `8fb3bd` | 1,000 |
| Clam and pearl, move | (-3.1, 6.05) | shells of 1.1 with ribs, violet lip, pearl of 0.24 | ceramic `f4d9d8`, `f7f2ea` | 4,500 |
| Coral tree, moves | on `coral` | six trees on rocks | five warm tones | 4,400 |
| Sea anemone, moves | on `anemone` | three, with 28 arms each | `7fbf5a`, tips `eaff9a` | 5,100 |
| Arms of the squid, move | over the arch at the left and in the middle, outside at the far left | tubes from 0.36 to 0.05, suckers | skin `b5483f`, `ffd9c0` | 7,900 |
| Kelp, fish, corals outside | | nine plants of 2 to 5.6, a shoal of 34 | leaf, steel `9fd4d8` | 11,700 |
| Lower third | | slings `b5483f`, flippers `f06a1f` with an inlay `ffc45a`, corals on the shoulders | iron | 11,700 |

**Light.** Two lights speak: cold from the surface, warm from the salon. Everything the ball can touch has a warm or a bright colour on a blue floor; the haze begins
at the far wall. The lamps of the scene are the salon and the pearl; jellyfish only glow. The first step has the clear light of `before`.

**Sounds.** `dive` when the ball goes under with the ship, at the top of the ramp; `splash` when an arm is pushed back: `sounds` in the part. The rest is that of every table.
For later: `hull` iron struck under water; `airlock` water that rises in a pipe; `polyp` tiny bells; `clam` stone on stone; `whirl` a low breath that
rises; behind, the hum of the engines, then nothing but bubbles.

**As built**, against the lines above. Everything had the same blue in the first pictures: the sand is now light, the ship dark iron with ribs of copper, and the floor goes from the
turquoise of the shallows to the dark blue around the whirlpool. The plates are a round dome of iron at (-0.25, 4.6), knocked from every side: the ball stayed behind the flat piece of
hull. Rocks close the corner behind the clam, where the ball stayed too, and the pearl lies at (-3.15, 6.35). The coral is a goal once at each level. The gauge on the floor tells the
depth, in 3D and in 2D: the lagoon, the wonders, the deep. Both views ask `twenty-thousand-leagues.dive.ts` for it, so the needle and the blue go down together during the ride, and up
together at the end; a test follows both through a whole story. A shut shell shows nothing of its pearl in either view. With reduced motion the dive has no middle: the light changes
once. 99,388 triangles in the worst picture, when the arms fall and the whirlpool begins, after the far corals, the fish, the beads and the limbs of the squid were made lighter: 7.6 tells how it is found. 14.9 kB of the 15 of a table.

**Traps.** The submarine of the book is a plain spindle of steel, 70 metres long. Everything ornate, the ridge of spikes and the two bulging eyes belong to a film of
1954: not one of them here. The ball under water is almost white, `f6fafa`, keeps a light of its own (`glow` 0.55 and a halo) and lies over a dark soft disc of 0.95,
and the arms of the whirlpool on the floor stay at half strength: without it, it would be the darkest thing. The wall of the ramp must not pass x 4.2: the launcher
is behind it.

### 10.3 Le Tour du monde en 80 jours · Around the World in Eighty Days

<img src="design/pinball/plans/eighty-days.svg" width="270" align="right" alt="Plan of the table Around the World in Eighty Days">

A clear morning, a world map on the floor, and behind the arch the cinema of 1872: a long painted canvas that unrolls between two rollers. **Built**, with a small planet that turns in
place of the canvas: "As built" at the end of this section. Shapes: `src/games/flipper/scenes/eighty-days.ts`.

**The toy: two carriers and a panorama.** The ball falls in the station and leaves in the tender of a small train that runs all around the far end for 4 s. The ramp
of the quay leads to a paddle steamer that crosses behind the arch in 3 s. At each step the canvas scrolls by one picture in 1.6 s: London in the mist, a river with
palms and domes, an ocean with a white mountain, a plain under snow, London again. On the station, a calendar with flaps goes 1, 24, 57, 80 with the *story*, never
with the clock: nobody is ever late. At the very end it turns back by one flap: 79. The day was gained.

| Step | Français | English |
| --- | --- | --- |
| 1 `wager` | **Le pari.** Trois tampons sur le passeport, et en route ! *Quatre-vingts jours, pas un de plus.* | **The wager.** Three stamps on the passport, and off we go! *Eighty days, and not one more.* |
| 2 `india` | **L’Inde.** Prends le train, sonne le gong, suis l’éléphant. *La voie ferrée s’arrête là : voici la mer.* | **India.** Take the train, ring the gong, follow the elephant. *The railway stops here: this is the sea.* |
| 3 `ocean` | **L’océan et la neige.** Embarque sur le vapeur, puis prends le traîneau. *Un jour de retard ? Recompte bien…* | **The ocean and the snow.** Board the steamer, then take the sledge. *One day late? Count again…* |
| 4 `london` | **Londres.** Vite, à la gare ! On t’attend au club. *En allant vers l’est, ils avaient gagné un jour.* | **London.** Quick, to the station! They wait at the club. *By going east, they had gained a day.* |

| When | What moves |
| --- | --- |
| A stamp | falls flat; the same stamp is printed on the open passport of the floor (-0.6, 7.6), in 160 ms, slightly askew |
| The train | leaves with three puffs of steam, leans by 4° in the curves, the wheels turn with the way; the signal behind it falls |
| The gong | swings by 12° three times, a ring of light opens on it |
| The elephant | lifts its trunk by 25° in 500 ms when the ball passes |
| The steamer | the paddles turn, it pitches by 2°, a wake of 6 discs |
| The sledge | slides 0.8 along the snow and comes back |
| Told | the calendar turns back to 79 with a click, the train whistles steam, the canvas shows the club at night with its windows lit |

| Thing | Place | Size, shape | Colour and material |
| --- | --- | --- | --- |
| Frame, shoulders | | a travelling trunk: straps over the corners, a label on each shoulder | varnish `5a2a1c`, leather `8a5a34`, brass |
| Floor | | world map; the route is a dotted line whose dots light up as the story goes on | paper `ead9b4`, sea `9cc3bf`, route `b3261e` |
| Panorama, moves | z -2.2, between rollers of 4.6 at x -5.2 and 5.2 | canvas of 10 x 4, five pictures of 512 x 256 px in the picture of the game | cloth |
| Station | (-2.35, 5.8) | iron and glass roof of 1.5 x 0.9, calendar of 0.7 on its front | iron `2f4a45`, glass |
| Train, moves; its trestle | on `train` | engine 0.95, tender 0.9 where the ball sits, one coach; rails on posts every 0.8 | enamel `1f5a43`, wheels `a8231c`, brass dome |
| Quay ramp | on `quay` | planks with iron bollards and a rope | wood `9a7350` |
| Paddle steamer, moves | on `steamer` | 2.6 long, black hull, one funnel, two paddle boxes | `23282c`, cream `f0e4c8`, `c8452f` |
| Stamps, move | three `stamp` | oval plates of 0.52 with a ship, a camel, a temple | enamel `b3261e`, `27548a`, `2f7a45` |
| Lanterns, move | three `lantern` | a gas lamp, a paper lantern, an oil lamp on the same round foot | glow `ffe2a0`, brass |
| Elephant, moves | (-5.9, 4.6), outside the lane | 1.6 high, carved, with a cloth of felt | wood `7a6450`, `b3261e` |
| Gong, moves | on `gong` | bronze disc of 0.95 in a red frame | brass, `a8231c` |
| Porter, moves | on `porter` | a luggage trolley with three trunks; it rolls 0.3 forward in 80 ms and sends the ball back | varnish, brass |
| Snow and sledge, move | (5.9, 5) | slope of 1.2, sledge with a small sail | `f4f7fa`, wood |

**Light.** Clear sun from the right, blue morning shade, no lamp. **Sounds, for later.** `steam`, `rail-joint` in the rhythm of the train, `gong` long and low,
`paddle`, `flap` of the calendar, one bell of a clock for the end.

**As built**, against the lines above. The canvas is a planet: a wheel of land of radius 6 behind the quay, that turns by a quarter in 3 s at each step, with its sky and its light. Dawn in
London from the right, noon in India from high, evening on the ocean from the left, the white light of the snow, then the lamps of London at night. The crossing in the steamer that ends its
goal brings the snow, while the ball is aboard. The table is an open trunk of leather lined with red cloth, on the planks of a quay, before three rows of waves cut out as in a theatre.
Trunks, palms, an elephant and a slope of snow stand around it on a wide screen.

The map is seen from above the pole, so that a journey to the east goes round it as the hand of a clock: 80 dots, one for each day, and a ring of 80 marks. Its coasts were drawn by hand, in
even degrees, in `docs/design/pinball/coasts.mjs`; the game keeps them as letters, and a test compares the two. The passport lies between the slings, and the stamps print there: a sail, a
temple, a palm. The station has a large clock over the leaves of the calendar: 1, 24, 57, 80 with the story, and 79 once it is told.

The wagon waits high on its rails, comes down beside the station while the ball sinks, and is under it when the station throws it up. It stays under the ball for the whole ride, leaves the engine at the end of the rails to take it down to the
floor, and leans there to let it out. These last rails stay over a ball on the floor as far as the wall, come down there with the wagon, and go up again before the mouth of the quay. The
far part of the quay ramp is a bridge that stands up while the train passes under it, but never under a ball. A story that ends inside the last turn of the planet makes it five times faster:
planet, light and days are in London in 0.6 s at most, and at once with reduced motion. The quay has boards under its low part only, on the walls that stop the ball,
and no posts further up: the ball rolls under it there. The gong
is asked once, once and three times, the steamer once, twice, twice, the elephant and the sledge twice at the hard level only. A short wall at (-3, 2.35) gives a round end to the arc of the
elephant: the physics has none for an arc, and the ball went through its tip.

Both views ask `eighty-days.journey.ts` where the planet, the train, the steamer and the traveller are; `eighty-days.paint.ts` holds the floor that both paint. A test follows them through
a whole story, never more than 0.02 apart. With reduced motion the light has its four ends and no middle. Sounds: a soft `whistle` when the train leaves, a `bell` on the gong.

What the next tables can use is in `props.ts`: palms, trees, firs, houses, peaks, a lighthouse, a clock face, hulls, waves, clouds, smoke, stars, snow, a ground in the shape of a wheel, a sky
by its hour, a thing that follows a track. The checks of what the ball meets and of what hides it are in `testing/ways.ts`, for all the tables. 14.8 kB of the 15 of a table.

On a device that keeps the scenery in a picture, the planet is in it while it rests. When it turns it is drawn at each frame, and for two seconds more: the picture that has it again may come late.
It is made in four quarters, and only the two that rise over the quay are drawn; below medium, what stands on it has the shapes of the plain level. So what moves stays under its limit while it turns
too: 30,496 triangles at medium, 12,540 at low, 9,045 at plain, with one ball. `fluid.test.ts` counts them from the first frame of each step. Two balls play together at Easy and Medium, and three at
Hard (the first ball that climbs the ramp frees the one that waits there); the stories of `testing/story.ts` keep three to prove the hard limits of a whole picture.
The low camera of a wide screen sees little over the arch: there the planet is small, and rises from the quay on the right, before the waves.
The sun, the moon, the stars, the street lamps, the calendar, the printed stamps and the days that have passed are in `far` too, and are drawn again with the light, one step in thirty of a quarter at
most. Under the waves the water is a part of the scenery: only the crests move.

**Traps.** No balloon: it is not in the book. People of the countries crossed are not shown as decoration: only places, animals and vehicles are. The canvas moves
only between two steps.

### 10.4 L’Odyssée · The Odyssey

<img src="design/pinball/plans/odyssey.svg" width="270" align="right" alt="Plan of the table The Odyssey">

A painted Greek vase that has become a stage: black figures on clay, a sea of rolling blue bands, a great cup behind. The wind pushes the ball, and one sees it come. **Built**: "As built"
at the end of this section. Shapes: `src/games/flipper/scenes/odyssey.ts`. The tables below are the plan that came before, of white stone at noon.

**The toy: a wind that can be seen.** Once the bag is open, two winds take turns every 5 s: 4 units/s² to the right, then to the left, over the middle of the table.
24 white strokes fly in the direction of the wind at 6 units/s, 0.1 above the floor; the cypresses, the sail of the raft and the ribbons of the bag lean by 8° the
same way. 400 ms before a change everything stands straight: the player learns to wait, then to aim beside the goal. It is a quarter of the weight of the ball:
enough to miss, never enough to lose.

| Step | Français | English |
| --- | --- | --- |
| 1 `winds` | **Le sac des vents.** Ouvre le sac où dorment les vents. *Les vents sont lâchés ! Ils poussent la balle.* | **The bag of winds.** Open the bag where the winds sleep. *The winds are loose! They push the ball.* |
| 2 `cyclops` | **La grotte du Cyclope.** Pousse le rocher, entre, et sors sous le bélier. *Libre ! Ne lui dis pas ton nom.* | **The Cyclops’ cave.** Push the rock, go in, and leave under the ram. *Free! Do not tell him your name.* |
| 3 `strait` | **Le détroit.** Monte à bord, puis passe entre les rochers. *Voici Ithaque. Personne ne te reconnaît…* | **The strait.** Go aboard, then pass between the rocks. *Here is Ithaca. Nobody knows you…* |
| 4 `axes` | **Les douze haches.** Une flèche, à travers les douze haches. *Ulysse est chez lui, et son chien l’a reconnu.* | **The twelve axes.** One arrow, through the twelve axes. *Odysseus is home, and his dog knew him.* |

| When | What moves |
| --- | --- |
| The bag | swells by 15 % at each hit; at the last one its silver cord falls and four ribbons of air fly over the table in 1.2 s |
| The rock | an eye opens above it, ivory with an amber iris, and follows the ball; the rock rolls aside by 1.4 in 700 ms, the eye closes |
| The cave | the ball rests 1.6 s beside a small fire; six sheep walk out, one of them carries the ball |
| The strait | on the left a whirl of foam turns, on the right six long necks bend by 10° towards the ball, then look away |
| The axes | they ring one after the other, 40 ms apart, each leans by 6° |
| Told | the gate of the palace opens, the dog stands up and wags his tail, the sun goes down to gold in 1.6 s |

| Thing | Place | Size, shape | Colour and material |
| --- | --- | --- | --- |
| Frame, shoulders | | white painted wood with a Greek key inlaid; an olive branch on each shoulder | `f1ead9`, inlay `b5522b` |
| Floor | | mosaic: small squares in four blues, a black ship, a compass with four winds | `2a6f9e` `4f9cc0`, ochre `d9a45a` |
| Sea and islands | behind the arch | three rows of waves that slide by 0.2, two rocks, a white palace on a cape at (3.2, -2.4), 3.5 high | water, stone |
| Cave of the Cyclops, moves | (0.05, 4.4) | hill of 2.6 x 2.2, round rock of 1.9 in front, eye of 0.55 at height 1.6 | stone `9a8f80`, leaf |
| Sirens, move | three `siren` | an ivory shell on a round foot, with a lyre of gold on top; the strings shake when they are hit | ceramic, brass |
| Raft and its ramp | on `raft` | logs tied with rope, a mast with a square sail at the top of the ramp | wood `b08a5a`, sail |
| Strait, moves | (-4.5, 6.4) | whirl of foam of 0.8; a rock with six necks of 0.9 | `2f7f86`, skin `7a9a6a` |
| Axes, move | six on each side between the two walls of the row, 0.7 apart | double axes of 0.55 on posts of olive wood, rings in line over the ball | brass, turned |
| Bag of winds, moves | on `bag` | leather bag of 1.3 with a silver cord | `8a5a3a`, steel |
| Argos the dog, moves | on `dog` | lying, 1.2 long; he lifts his head and sends the ball back | fur `b8a48a` |

**Light.** Noon from the right, white stone sends light back under everything; one lamp, the fire of the cave. **Sounds, for later.** `wind` two breaths that differ,
`lyre` three notes, `stone-roll`, `axe` twelve small bells that rise, waves behind.

**As built**, against the lines above. Everything is a painted vase, so that no one takes the table for the three others. The floor is its side, with a ship, dolphins, tongues and rays in
black on clay. Around it rolls a sea of blue bands, each wave the curl of the Greek key, and behind it stands a black cup, of radius 4.9, with its two handles. The inside of the cup turns over as a
coin at each step, in 2.4 s, and with it the sky and the light: the sun of the first day; the eye of the Cyclops, that follows the ball, by the light of a fire; the whirl of the strait in
green water; the olive tree of Ithaca in a gold evening; then the dawn with fingers of rose, once the story is told. What stands on the sea changes behind the edge of the coin: the island
of Aeolus, the rams that go home, the two cliffs, the house of Ithaca with the archer and Penelope at her loom.

| Step | What carries the story |
| --- | --- |
| 1 | The bag is behind the target on the left: it swells at each hit, then the winds fly out of it in 24 strokes and it lies flat |
| 2 | Two heads with round cheeks blow in turn, 4 units/s² for 5 s. The strokes lie down 0.4 s before the wind turns. The rock rolls up its hill, the ram leaps over the ball that rolls in, the ball rests 1.2 s in the cave, then goes out under the ram, that walks 2.8 s with it and comes home on its feet |
| 3 | The ramp leads aboard a ship that crosses behind the arch in 3.4 s, its sail swollen, then comes back to the plank. Six necks with heads of puppies sway on the left, a whirl turns in the lane |
| 4 | Twelve double axes come up two by two on the walls of their row, and ring one after the other |

The loom painted between the slings weaves a band at each step: the key, two rams, the ship, the axes. When the story is told the cloth is whole, and Argos stands up and wags his tail. The
sirens are three round rocks that sing with their eyes closed. The bag is asked twice, everything else once. The end of the arc on the left has a short wall at
(-3.06, 2.43), as on Eighty Days: it stands beside the plank, under which the ball rolls freely. A story that ends inside the last turn makes it five times faster: the evening is there in half a second, and the dawn comes after it.

Both views ask `odyssey.journey.ts` for the hour, the face of the cup, the wind, the ship, the ram, the rock and the rows of the cloth; `odyssey.paint.ts` holds what both paint. The
readable outlines of the figures are in `docs/design/pinball/figures.mjs`; the game keeps them as letters, and a test compares the two. The wind that is drawn is computed from the clock of
the physics, in its own updates (`TableView.pace`). A test follows a whole story: ship, ram and rock are at the same place in both views, the wind has the same force, the same axes are up.
Seen from above, the cup is over the arch, before the bands of the sky. On a wide screen (`wide` of the renderer, the rule of the 3D view), where the picture stops at the arch, it is beside the table on the right.
The sail starts 0.2 above the ball and never comes nearer than its skin: a test measures it during the whole crossing.
One sound of its own, `gust`, when the bag is hit. 14.5 kB of the 15 of a table. Under high, the bands of the sea, the scenery, the cup and its face are in the still picture: the cup leaves it while it
turns over and for two seconds after, and during the third step, where its face is a whirl. The sea rests there, and twelve strokes of foam go by on it.

**Traps.** The Cyclops loses his sheep, never his eye: nothing here wounds. The wind changes its *drawing* first, its force 400 ms later. The row of axes hides the
ball under rings: they are open at the top.

### 10.5 Les Mille et Une Nuits · The Thousand and One Nights

<img src="design/pinball/plans/arabian-nights.svg" width="270" align="right" alt="Plan of the table The Thousand and One Nights">

A night of lamps: indigo, turquoise tiles and gold. The rock opens for the one who touches the three signs in the right order, and the player steers a flying carpet.

**The toy: the carpet that the player steers.** From the terrace the ball boards a carpet that flies a loop of 3.6 s above the far end. While it flies, the flippers
do nothing else: hold the left one and the carpet banks left, hold the right one and it banks right, hold none and it flies on. Three wires wait, each with a lit
tower: the left flipper, the open court between the terrace and the cave, and the right flipper. The tower chosen now is the only one that shines, and the bank (14° in 200 ms) says the same thing. A child who
touches nothing still arrives somewhere good.

| Step | Français | English |
| --- | --- | --- |
| 1 `sesame` | **Les trois signes.** D’abord la lune. / Puis l’étoile. / Enfin le soleil. *Le rocher a frémi. Dis-lui le mot !* | **The three signs.** First the moon. / Then the star. / At last the sun. *The rock has stirred. Say the word!* |
| 2 `cave` | **Sésame, ouvre-toi.** Frappe le rocher, entre, puis prends la lampe. *Frotte la lampe : un tapis se déroule.* | **Open, sesame.** Knock on the rock, go in, then take the lamp. *Rub the lamp: a carpet unrolls.* |
| 3 `carpet` | **Le tapis volant.** Monte à la terrasse : à gauche, à droite, il obéit. *Quelle est cette grande coupole blanche ?* | **The flying carpet.** Go up to the terrace: left or right, it obeys. *What is this great white dome?* |
| 4 `roc` | **L’œuf de l’oiseau Roc.** Frappe doucement l’œuf : on répond, dedans. *La suite ? À la mille et deuxième nuit.* | **The egg of the Roc.** Knock gently on the egg: something answers. *The rest? On night one thousand and two.* |

| When | What moves |
| --- | --- |
| The moon, the star, the sun | each sign lights and rises by 0.1; a wrong order puts nothing out: the sign simply waits |
| Step 1 done | the rock trembles (0.03, 400 ms) and a line of gold appears around it |
| The rock | slides up by 0.9 in 700 ms; gold light falls on the floor |
| The lamp | rocks by 10°; at the last hit a ribbon of turquoise smoke rises and unrolls the carpet on the terrace |
| Step 3 done | the white dome in the nest, until then in the shade, takes the moonlight |
| Each knock on the egg | a crack of light, three in all; the egg shakes twice, as if it answered |
| Told | the shell opens, a chick bigger than the ball looks out, and the shadow of a very large wing passes over the table in 700 ms |

| Thing | Place | Size, shape | Colour and material |
| --- | --- | --- | --- |
| Frame, shoulders | | dark walnut with stars of mother-of-pearl; a pierced lantern on each shoulder, which throws dots of light painted on the floor | `3a2430`, `e9dcc3`, brass |
| Floor | | tiles: eight-pointed stars and crosses | `123a5c` `1f7f86` `e0b04a` |
| City | behind the arch, three rows | domes, terraces, two towers, 40 lit windows; crescent and stars in the sky | `2a1f4a` to `4a2f5a`, glow `ffc766` |
| Cave, moves | (-1.35, 4.3) | rock of 2.2 x 2.4, a slab in front, heaps of gold | stone `8a6f57`, brass |
| Moon and sun arches, move | over the two lanes | crescent of 0.9 in silver, disc of 0.8 with 12 rays in gold | steel, brass |
| Terrace | on `terrace` | white stairs edged with blue tiles, a flat roof on top | `efe6d6`, `1f7f86` |
| Carpet, moves | on `carpet` | cloth of 1.5 x 1.0 in 12 x 8 pieces, two waves of 0.06, fringe; the ball sinks in it by 0.1 | cloth `a3242f`, gold |
| Three towers and their wires | ends of the loop | 1.2 high, one lamp each | `efe6d6`, brass wire |
| Oil jars, move | three `jar` | 0.62 wide, 1.1 high; the lid jumps by 0.12; in one of them two eyes blink | `c4703c`, glaze `1f7f86` |
| Lamp, moves | on `lamp` | 1.3 long, engraved | brass |
| Monkey, moves | on `monkey` | sits on the wall and throws the ball back, as the monkeys of Sindbad throw coconuts | fur `6b4a34` |
| Egg and nest, move | (-2.75, 9.9) | dome of 0.8, 1.2 high, in twigs | ceramic `f4ead6`, straw |

**Light.** Moon from the right, blue; the warm lights are the terrace, the cave and the windows. **Sounds, for later.** `sign` three notes, `stone-door`, `carpet`
cloth in the wind, `lid`, `crack`, crickets behind.

**Traps.** No spirit comes out of the lamp: smoke only. The princess of the tale has her own name in Galland and does not appear. No letters are drawn on the tiles
or the carpet.

### 10.6 Le Livre des contes · The Book of Tales

<img src="design/pinball/plans/tales.svg" width="270" align="right" alt="Plan of the table The Book of Tales">

The table is an open pop-up book. Everything behind the playfield is cut out of thick paper, white on its edge, and each step turns a page.

**The toy: the page that turns.** When a step is done, the paper scenery folds down from the back to the front in 300 ms, a page as wide as the table sweeps from
right to left above the far third in 900 ms, bent like real paper, and the next scenery unfolds in 420 ms with one small swing of 4°. The page stays beyond z 5.5 and
higher than 2: the ball is never lost from sight in the lower part, and the game goes on. Four pages: a forest by moonlight, a small house, a palace at midnight, a
cottage with a lit window.

| Step | Français | English |
| --- | --- | --- |
| 1 `pebbles` | **Les cailloux blancs.** Suis les cinq cailloux du Petit Poucet. *Le chemin mène à une maison. On tourne la page…* | **The white pebbles.** Follow the five pebbles of Little Thumb. *The path leads to a house. Turn the page…* |
| 2 `wolf` | **Chez la grand-mère.** Tire la chevillette, puis chasse le loup du lit. *Il court encore. On tourne la page…* | **At grandmother’s.** Lift the latch, then chase the wolf from the bed. *He is still running. Turn the page…* |
| 3 `ball` | **Le bal.** Frappe la citrouille, puis monte au palais. *Minuit ! On tourne la page…* | **The ball.** Strike the pumpkin, then go up to the palace. *Midnight! Turn the page…* |
| 4 `band` | **Les musiciens de Brême.** Réveille l’âne, le chien, le chat et le coq. *Ils chantèrent si fort que le livre se referma.* | **The Bremen musicians.** Wake the donkey, the dog, the cat and the rooster. *They sang so loud that the book closed itself.* |

| When | What moves |
| --- | --- |
| A pebble | shines like a small moon, and the next tree of the path lights up |
| The latch | the bobbin falls, the door opens inside in 500 ms |
| The bed | two ears and a nightcap; the wolf jumps out, runs along the back of the scenery in 1.2 s and is gone |
| The pumpkin | swells by 10 % at each hit; at the last one it opens in eight ribs and is a coach |
| The staircase | the carpet unrolls under the ball; a glass slipper stays on the seventh step |
| Each musician | hops from the table to the window, 500 ms: the donkey below, the dog on him, the cat, the rooster on top, whatever the order of the hits |
| Told | the four sing: the window shakes, robbers run away as shadows, and the book closes by 12° and opens again |

| Thing | Place | Size, shape | Colour and material |
| --- | --- | --- | --- |
| Frame, shoulders | | a book cover: leather, gilt corners, the edge of 200 pages seen under the frame; a ribbon as a bookmark hangs over the near side | `7a2a2a`, brass, paper `f3e8cf` |
| Floor | | double page in ink and wash: a path, a wood, a border of ivy | paper `f0e2c4`, ink `4a3a2a` |
| Scenery of each page, moves | three rows at z -0.3, -1.1 and -2, hinged at their foot | plates of 0.05 with white edges, up to 4.5 high | forest `2f5a45` `1f3f3a`; house `c98a4a`; palace `7a8fc0` `f2e6c8`; cottage `8a4a34` |
| Page, moves | above z 0 to 5.5 | sheet of 10 x 6 in 16 x 6 pieces | cloth without grain |
| Pebbles | five `pebble` | white stones of 0.3 in the middle of a pale disc | ceramic, glow 0.4 |
| House, moves | the wall `house` | walls of paper of 0.9, door with a bobbin, bed with a red cover inside | `d9a45a`, `b3261e` |
| Staircase | on `stairs` | twelve paper steps with a carpet | `f4ecdc`, cloth `a3242f` |
| Mushrooms, move | three `mush` | cap of 0.62 with dots; it sinks and springs back | `c8352a`, `f6eee0` |
| Pumpkin, moves | on `pumpkin` | 1.1 wide, eight ribs | enamel `e07a22`, leaf |
| Seven-league boots, move | on `boots` | one of the two kicks by 35° in 90 ms and sends the ball back | leather `6a3b22`, brass buckle |
| Musicians, move | `donkey` `hound` `cat` `rooster` | flat figures of 0.65, asleep on a step until they are hit | paper, four tones |

**Light.** A reading lamp above: warm in the middle, dark around, as in a bedroom. The moon and the windows of the scenery are cut out and lit from behind. **Sounds,
for later.** `page` paper that turns, `latch`, `pebble` a drop, one voice for each animal, all four together at the end.

**Traps.** The dwarfs, fairies and princesses of films have names and dresses of their own: none here. The wolf is chased, not killed. A paper figure hit by the ball
hops; it never tears.

### 10.7 Les Neuf Mondes · The Nine Worlds

<img src="design/pinball/plans/norse-myths.svg" width="270" align="right" alt="Plan of the table The Nine Worlds">

Winter night under the northern lights, a great ash that carries nine small worlds, and a third flipper that is a hammer. **Built**: "As built"
at the end of this section. Shapes: `src/games/flipper/scenes/norse-myths.ts`. The tables below are the plan that came before.

**The toy: the hammer.** A short-handled hammer turns on the left wall at (-3.6, 8.75). It answers to the left flipper: same finger, same instant. The rainbow bridge
ends just above it, at 2.5 units/s: the ball arrives slowly, in front of the hammer, always at the same place. One strike and it crosses the table to the runes or to
the serpent. It is the only shot of all the tables that can be prepared in peace: a present for beginners and a precise tool for the others. A strike lights the head
for 120 ms.

| Step | Français | English |
| --- | --- | --- |
| 1 `hammer` | **Le marteau de Thor.** Le troisième flipper est un marteau : les runes ! *Les runes brillent. L’arc-en-ciel se lève.* | **Thor’s hammer.** The third flipper is a hammer: strike the runes! *The runes glow. The rainbow rises.* |
| 2 `rainbow` | **Le pont arc-en-ciel.** Traverse le pont. Suis aussi Sleipnir, à huit pattes. *La mer se soulève : quelque chose s’y retourne…* | **The rainbow bridge.** Cross the bridge. Follow eight-legged Sleipnir too. *The sea heaves: something turns over in it…* |
| 3 `serpent` | **Le serpent du monde.** Repousse ses anneaux dans la mer. *Il replonge. L’hiver vient, et un loup avec lui.* | **The world serpent.** Push its coils back into the sea. *It dives. Winter comes, and a wolf with it.* |
| 4 `ash` | **Le puits sous le frêne.** Sème le loup. Bois aussi au puits. *Qui boit au puits connaît les neuf mondes.* | **The well under the ash.** Outrun the wolf. Drink at the well too. *Who drinks at the well knows the nine worlds.* |

| When | What moves |
| --- | --- |
| A rune | the stone sinks; its picture stays on the floor, in light |
| Step 1 done | the bridge lights up, one colour after the other, seven times 60 ms |
| The bridge | the colour under the ball is brighter; each one gives a glow to the ball |
| The horse | eight legs gallop on the spot for 1 s, snow flies |
| Step 2 done | two coils of the serpent come up through the ice, 500 ms, the ice cracks around them; far away the head turns |
| A coil | bends back, sinks by a third; under the ice a shadow slides from one coil to the other |
| Step 3 done | the coils sink, the hole freezes again in 800 ms, snow begins to fall |
| The wolf | only two eyes, and a shadow on the wall that runs beside the ball |
| Told | the nine worlds light up one after the other, 90 ms apart, and the lights of the sky unfold down to the table |

| Thing | Place | Size, shape | Colour and material |
| --- | --- | --- | --- |
| Frame, shoulders | | carved oak with an interlace, iron corners; a drinking horn on each shoulder | `2e2a2c`, iron, brass |
| Floor | | ice with blue depths, an interlace in gold around it | `dfe9ee`, `2f4a5e`, `d3a94a` |
| Fjord | behind the arch | two rows of mountains, black water, three curtains of light of 10 x 3 that sway by 0.3 in 6 s | `1f3344`, glow `5fe0a8` `8a7ae0`, translucent |
| Ash tree | (0.35, 3.7) | trunk of 0.95, roots, crown up to 5.2; nine glass globes of 0.3, each with its own tiny world | wood `6a5a4a`, leaf, glass |
| Well | (0.35, 5.15) | ring of stones between two roots, blue light | stone, glow `4fa8ff` |
| Hammer, moves | the third flipper | head of 0.62 x 0.42 x 0.42, handle of 1.3 | iron `5a6470`, brass bands, leather |
| Rune stones, move | three `rune` | 0.65 wide, 0.9 high, with a picture: a hammer, a horse, a wave | stone `7a8590`, glow `7fe0ff` |
| Rainbow bridge | on `bifrost` | seven strips of glass, lit from below | glass, seven soft colours |
| Serpent, moves | `coil1`, `coil2`, head at (4.4, -1.6) | arches of 0.45, scales; head of 1.2 | `2f6f5a`, eyes `ffd24a` |
| Frost giants, move | three `giant` | heads of ice; the brows go down when they are hit | `bfe0ea`, translucent rim |
| Anvil | on `anvil` | iron block on a stump, embers beside it | iron, glow `ff8a2a` |
| Thor's goat, moves | on `goat` | lowers its horns and sends the ball back | fur `d9d2c6` |

**Light.** Cold and green from above, one warm point at the anvil, one blue at the well. **Sounds, for later.** `hammer` a clear strike, `ice` a crack that travels,
`bridge` seven notes, `horn`, wind behind.

**As built**, against the lines above. A toy of carved and painted wood on the ice of a fjord. The floor is the ice itself, with thin places, cracks, a band of gold interlace under the arch
and in the lane of the launcher, and the ash carved in it: four worlds in its roots, five in its crown. Behind the arch stands the ash in wood and leaves with nine globes. A globe and its
picture on the floor light up together: none at first, then two, four and six, one step after the other, and all nine when the story is told. The light changes with each step, in 2.4 s:
green lights of the north, a pink morning for the bridge, a storm for the serpent, a blue winter, then the lights of the sky open wide.

| Step | What carries the story |
| --- | --- |
| 1 | Three rune stones with a hammer, a horse and a wave. A stone that is struck lies down, its picture stays on the ice, and lightning falls behind the table |
| 2 | The bridge of frosted glass gets its seven colours one after the other. Its gate goes up before the ball that comes down. Sleipnir gallops behind the hills on eight legs, nearer when the ball has followed him |
| 3 | Six coils rise around the table and two through the ice, the head of the serpent watches from the far end. A coil that is hit bends back and sinks |
| 4 | Snow falls, a wolf stands on the left with two amber eyes and throws his head back when the ball passes. The well glows more, and more again when the ball drinks |

The hammer takes the place of the plain paddle in both views (`paddle` of the scenery and of the flat picture), at the angle of the physics. The three giants of frost frown when they are hit, the goat butts,
the embers of the anvil flare. The bridge used to come down in the way of a ball that rolls on the floor. It now stays high, then comes down steeply behind a small gate, between two walls:
a ball rolls under it or slides off that gate, and a test finds none in its boards. Two short walls round the ends of the arc and of the soft wall, as on the Odyssey.

Both views ask `norse-myths.journey.ts` for the worlds, the horse, the coils, the wolf and the colours of the bridge; `norse-myths.paint.ts` holds what both paint. What the Odyssey had
for itself alone, figures kept as letters, a flat picture that stands up, the hour of a story, is now in the game for all tables. On a wide screen the ash is beside the table, on the right.
Sounds of the game, no new one: the bell for the anvil, the water for the coils.

**Traps.** No runic letters: several of them have been taken over by hate groups; pictures say more to a child anyway. The hammer is the one of the texts, short in
the handle: not the square block and the leather strap of comics and films. The ice is light: lamps need their dark ring here more than anywhere.

### 10.8 De la Terre à la Lune · From the Earth to the Moon

<img src="design/pinball/plans/earth-to-moon.svg" width="270" align="right" alt="Plan of the table From the Earth to the Moon">

Four furnaces, a gun as long as a street, and a Moon that comes down to meet the ball. Up there, everything falls slowly.

**The toy: a second floor with its own weight.** The great gun swallows the ball for 3 s: three rings light up from the bottom to the mouth, then a flash and a ring
of smoke. The camera steps back by 6 %; the ball climbs 4.9 units high in 1 s, while the Moon, until then a disc in the sky, comes down in 600 ms and becomes a round
floor 2.6 above the far end, with three craters, two small flippers and a weight of 7 instead of 16. The usual buttons move the small flippers. When the ball rolls
off the lower edge, a wire brings it back to Earth and the Moon goes up again in 800 ms.

| Step | Français | English |
| --- | --- | --- |
| 1 `club` | **Les quatre fourneaux.** Coule le canon : ouvre les quatre fourneaux. *Le canon refroidit. Il est long comme une rue.* | **The four furnaces.** Cast the great gun: open the four furnaces. *The gun cools down. It is as long as a street.* |
| 2 `gun` | **Feu !.** Règle la lunette sur la Lune. / Entre dans le canon ! *Partis ! Tout devient léger.* | **Fire!.** Point the telescope at the Moon. / Go into the gun! *Off they go! Everything turns light.* |
| 3 `moon` | **Autour de la Lune.** Touche les trois cratères : là-haut, tout flotte. *La Terre te rappelle.* | **Around the Moon.** Touch the three craters: up there, all floats. *The Earth calls you back.* |
| 4 `return` | **Le retour.** Suis la comète, puis la grande tour. *Tombés dans la mer, ils jouaient aux dominos.* | **The return.** Follow the comet, then the great tower. *Fallen into the sea, they were playing dominoes.* |

| When | What moves |
| --- | --- |
| A furnace | its door falls, white metal runs in a groove of the floor to the gun, 600 ms |
| Step 1 done | the mould breaks open: the gun shines, dark red, then black in 2 s |
| The telescope | turns by 20° towards the Moon, its small lens lights up |
| The gun | see above |
| A crater | a soft ring of dust, which falls slowly (900 ms) |
| Step 3 done | the Earth rises behind the edge of the Moon, blue, 1 s |
| The comet, the tower | a trail of light along the lane; the lamp of the lighthouse turns once |
| Told | the shell floats on the sea behind the arch with a flag on it, the hatch opens, and three small lamps are lit inside |

| Thing | Place | Size, shape | Colour and material |
| --- | --- | --- | --- |
| Frame, shoulders | | boiler plates with rivets; a pressure gauge on each shoulder, whose needle follows the pull of the launcher | iron `3a3f47`, brass |
| Floor | | drawing of an engineer: the gun in section, orbits, numbers without meaning left out | blue `1b3350`, white lines |
| Hill and sea | behind the arch | a crowd of tents and flags in shadow, the sea, a lighthouse at (-4.6, -0.6), 3 high | `141a26`, windows lit |
| The Moon, moves | in the sky at (0, 4.6, -3), then at (0, 2.6, 3) | disc of 3.3, 0.25 thick, craters in relief, two brass flippers | stone `d8d4c8`, brass |
| Great gun | walls of `gun`, mouth at (-0.4, 6.2) | ring of cast iron of 1.9, three rings of light inside | iron `4a4640`, glow `ff7a2a` |
| Furnaces, move | four `forge` | brick, an iron door of 0.62, light behind it | `8a4a34`, iron, glow |
| Globes, move | three `globe` | lamps of glass on brass feet, a filament inside | glass, glow `ffd27a` |
| Telescope, moves | on `telescope` | brass tube of 1.3 on a tripod | brass, varnish |
| Sailor, moves | on `sailor` | in a rowing boat; he pushes the ball back with an oar | cloth `27405a`, wood |
| Comet arch | over the right lane | seven strips of light behind a star | glass, steel |

**Light.** The Moon itself is the key light: when it comes down, the shadows shorten (direction from (0, 0.72, -0.69) to (0, 0.95, -0.3) in 600 ms); drawn again once
at the end of the move, as a new `still` key. **Sounds, for later.** `furnace`, `ring` three times rising, `gun` deep and round, never sharp, `crater` a soft drum,
silence on the Moon.

**Traps.** The three seconds in the gun are part of the story, not a countdown: rings, no numbers. While the Moon is down it hides the far third of the table:
allowed only because the single ball is on it. No face on the Moon, no rocket: a shell and a gun.

### 10.9 Alice au pays des merveilles · Alice in Wonderland

<img src="design/pinball/plans/alice.svg" width="270" align="right" alt="Plan of the table Alice in Wonderland">

A golden afternoon in a garden with a will of its own. The ball is Alice: it drinks and shrinks, it eats and grows.

**The toy: a ball that changes size.** Over the bottle, the radius goes from 0.36 to 0.25 in 0.22 s: the ball becomes quick and light to the eye, and passes *under*
the little door of the garden wall, against which every normal ball bounces. Over the cake, it grows to 0.44: it hits wider, knocks the cards down, and no longer
fits through the door. Speeds and weight stay the same, so the hands do not have to learn again. Three bubbles rise when it drinks, three crumbs fall when it eats,
and its shadow changes with it.

| Step | Français | English |
| --- | --- | --- |
| 1 `burrow` | **Le lapin pressé.** Suis le lapin, puis tombe dans le terrier. *En bas, une porte bien trop petite.* | **The hurried rabbit.** Follow the rabbit, then fall down its hole. *Below, a door that is much too small.* |
| 2 `door` | **La petite porte.** Bois : tu rapetisses. / Passe la petite porte. / Mange : tu grandis. *Te voilà dans le jardin de la Reine.* | **The little door.** Drink: you shrink. / Go through the little door. / Eat: you grow. *Here you are, in the Queen’s garden.* |
| 3 `croquet` | **Le croquet.** Passe sous les trois arceaux. Ils bougent un peu. *La Reine crie. Les cartes arrivent !* | **Croquet.** Go under the three hoops. They move a little. *The Queen shouts. The cards are coming!* |
| 4 `cards` | **Un jeu de cartes.** Tu es immense : renverse les quatre cartes. *Ce n’étaient que des cartes, et un long rêve d’été.* | **A pack of cards.** You are so big now: knock the four cards over. *They were only cards, and one long summer dream.* |

| When | What moves |
| --- | --- |
| The rabbit | crosses the lane in front of the ball with his watch, 700 ms, and is gone behind a bush |
| The burrow | along the ramp, inside the roots, a chair, a map, a jar and a clock float past the ball, slowly |
| The bottle, the cake | sink by 0.2 while the ball is over them |
| The little door | opens like a flap, for the small ball only, 200 ms; for the others, the knob shakes |
| The garden | the ball rests 1.6 s among flowers that turn towards it |
| Step 2 done | roses go from white to half red, painted from top to bottom in 1.2 s |
| A hoop | the card soldier who makes the hoop looks under his arm; hoops drift by 0.15 to each side in 3 s, their lines of the data do not move |
| A card | falls back like a real card, with a turn in the air, 300 ms |
| Told | the whole pack rises in a whirl, 24 cards, and comes down as leaves in 1.6 s |

| Thing | Place | Size, shape | Colour and material |
| --- | --- | --- | --- |
| Frame, shoulders | | white garden wood with climbing roses; a teacup on each shoulder | `f3ece0`, leaf, `d9435f` |
| Floor | | mown lawn in two greens, a path of tiles, daisies | `7fae4a` `6a9a3e`, `e8dcc0` |
| Garden | behind the arch | clipped hedges, three rose trees, a long table with a cloth, a tree with a door in it | leaf, `d9435f`, cloth |
| Garden wall and little door, move | walls of `garden` | brick of 0.9, door of 1.8 x 0.7, golden key on a nail | `b56a4a`, `3f7a5a`, brass |
| Burrow | on `burrow` | a tunnel of roots open at the top, four floating things | wood `5a4030` |
| Cups, move | three `cup` | porcelain, tea that ripples, saucer of 0.62 | ceramic `f7f2ea`, `5a8fc0`, `c8566a` |
| Bottle and cake, move | beside their spots, 0.8 behind them | bottle of 1.0 with a drop on its label; cake of 0.6 with currants | glass `8fd0b0`, `d9a45a` |
| Hoops, move | three `hoop` | card soldiers bent double, 1.0 wide, 0.95 high | `fbf7ee`, `c8352a`, `2a2a30` |
| Cards, move | four `card` | soldiers of 0.65 x 1.0 with 2, 5, 7 and 9 pips | the same |
| Clock | on `clock` | pocket watch of 1.1 leaning on the wall; its hand jumps back when it is hit | brass, ceramic |
| Hedgehog, moves | on `hedgehog` | rolls up and sends the ball back | fur `8a6a4a` |

**Light.** Sun of the late afternoon from the left, grass that sends green light back, no lamp. **Sounds, for later.** `drink`, `bite`, `flap`, `cup` on its saucer,
`card` paper that falls, a wood pigeon behind.

**Traps.** Alice is not drawn, nor the Queen, nor the Cat: the player is Alice. If a cat is added one day, take the tabby of the first pictures, not the striped one
of a film. The view must say why a ball bounced on the door: the knob shakes and the arrow of the bottle lights up again.

### 10.10 Le Livre de la jungle · The Jungle Book

<img src="design/pinball/plans/jungle-book.svg" width="270" align="right" alt="Plan of the table The Jungle Book">

The end of the day after the rain: wet leaves, warm mist, ruins full of laughter. The ramp is alive.

**The toy: Kaa, the ramp that turns its head.** The ramp is the back of a python: the ball rolls between two ridges of scales, and the skin glows under it. At the
top, Kaa decides: the first ball leaves by the left wire, the next one by the right, and so on. After each ride he turns his head in 600 ms towards the side he will
choose next, so one can always read it before shooting. He is a friend here, as in the book: he brings the ball back from the monkeys.

| Step | Français | English |
| --- | --- | --- |
| 1 `council` | **Le Rocher du Conseil.** Présente-toi aux trois loups. *La meute t’adopte. Qui rit, là-haut ?* | **The Council Rock.** Show yourself to the three wolves. *The pack takes you in. Who laughs up there?* |
| 2 `monkeys` | **La cité des singes.** Les singes te lancent : Kaa te ramènera. *Il te faut la fleur rouge des hommes.* | **The city of the monkeys.** The monkeys toss you: Kaa will bring you back. *You need the red flower of men.* |
| 3 `flower` | **La fleur rouge.** Prends une braise dans le pot. / Allume la première torche. / Allume la deuxième. / Et la troisième. *Deux yeux brillent. C’est Shere Khan.* | **The red flower.** Take an ember from the pot. / Light the first torch. / Light the second one. / And the third. *Two eyes shine. It is Shere Khan.* |
| 4 `tiger` | **Shere Khan.** Il craint le feu : fais-le reculer. *La jungle connaît ton nom, maintenant.* | **Shere Khan.** He fears fire: make him step back. *The jungle knows your name now.* |

| When | What moves |
| --- | --- |
| A wolf | bows, then lies flat, half in the ground, so low that a ball rolls over it; its eyes stay lit |
| The city | the well of the ruins throws the ball up to the first of four monkeys. Each one reaches for it with both hands; its arms and its knees give with the weight for 0.13 s, it holds the ball for 0.09 s, throws it, and looks after it. The last one throws it back beside the well, where it rolls on. 4.2 s, five flights under one weight, up to 1.2 over the hands |
| Kaa | see above |
| The pot | shakes by 6°, embers jump |
| A torch | is lit in 200 ms: three cones of flame that dance, light on the floor; the other torches still smoke. The flames lie down under a ball that rolls over them, and rise behind it |
| Step 3 done | the leaves at (0.25, 8.3) move, two eyes, then the tiger steps out in 500 ms |
| The tiger | steps back by 0.5 at each hit, growls without teeth; the torches flare up. He leaps over a ball that comes from behind him or from the side |
| Told | he turns, jumps over the far wall in 700 ms, and the wolves on the rock lift their heads |

| Thing | Place | Size, shape | Colour and material |
| --- | --- | --- | --- |
| Frame, shoulders | | bamboo tied with rope on carved teak; a fern on each shoulder | `a08a4a`, `5a3a22` |
| Floor | | beaten earth, leaves, footprints of the animals that lead to their goals | `8a6a44`, `4a6a34` |
| Ruined city | behind the arch and around `lairs` | arches, a broken dome, roots over the stones, 3.5 high; the mouth of the well, 0.5, in a rim of 0.1 | stone `9a9a84`, `c2bda4`, leaf |
| Trees | outside, both sides | five trunks with creepers, large leaves in front, kept under x -5.6 and over 5.6 | leaf `2f6a3a` `7fae4a` |
| Council Rock, wolves, move | (-0.9, 6.4) | flat rock of 1.8, three wolves of 0.7 | stone, fur `7a8088` `9a8a78` `5f6470` |
| Kaa, moves | on `kaaL` and `kaaR` | body from 0.62 to 0.45 thick, pattern of diamonds, head of 0.9 | `b08a34`, `4a5a2a`, eyes amber |
| Monkeys, move | at the four catches of `toss`, each on a broken column outside the rim | 1.33 high; arms of two parts, whose hands hold the sides of the ball | fur `9c6540`, face and hands `e6c79c` |
| Lotus, move | three `lotus` | flower of 0.62; its petals close when it is hit | `f09ab8`, leaf |
| Torches, move | three `torch` | bamboo of 1.2 behind the spot | `a08a4a`, glow `ff7a1e` |
| Fire pot, moves | on `pot` | clay pot of 0.9 with embers | `8a4a34`, glow |
| Baloo, moves | on `bear` | sits against the wall; his paw sends the ball back | fur `6a4a34` |
| Shere Khan, moves | on `tiger` | 1.4 wide, low on his paws | fur `e08a34`, stripes `2a1f1a` |
| River | under the right lane | running water, two stones | water `4f8f86` |

**Light.** Low sun from the right through the leaves, green shade; the pot is the lamp, and the torches glow. **Sounds, for later.** `scale` a dry slide, `chatter`
monkeys, `flame`, `growl` low and short, frogs and drops behind.

**Traps.** The monkeys have no king, Kaa is not a villain and nobody sings: those come from a film of 1967. The tiger is chased with fire and light, never burnt.
Leaves around the frame must not cover the lanes.

### 10.11 Hansel et Gretel · Hansel & Gretel

<img src="design/pinball/plans/hansel-and-gretel.svg" width="270" align="right" alt="Plan of the table Hansel and Gretel">

Deep pine woods by night, a gingerbread house whose wafer roof opens in two leaves, two locks stacked in depth, a white duck carrying each child once across the moonlit stream, and Father’s cottage lamp glowing at homecoming. **Built.** Shapes: `src/games/flipper/scenes/hansel-and-gretel.ts`.

**The toy: two locks in depth and the white duck.** Hitting the roof crust (`crust`) parts the two toasted wafer leaves by 70° in 0.35 s and reveals the dark-ringed cup of the house (`house`). Next, striking the iron cage bolt (`bolt`) lifts the cage by 0.85 and opens the hollow behind the bars (`stall`). In the last chapter the white duck glides across the stream behind the arch, filling one crossing notch for the left lane (`west`) and one for the right bridge ramp (`duck`), until both children’s footprints settle side by side under Father’s lit window.

| Step | Français | English |
| --- | --- | --- |
| 1 `wood` | **Les miettes.** Vise le pain à gauche. *Les oiseaux ont mangé les miettes.* | **The crumbs.** Hit the bread on the left. *The birds ate the crumbs.* |
| 2 `bread` | **Le toit à croquer.** Frappe la croûte du toit. / Entre dans la maison sous le toit. *Hansel est enfermé. Gretel trouve le verrou.* | **A tasty roof.** Hit the crust on the roof. / Shoot into the house under the roof. *Hansel is locked in. Gretel finds the bolt.* |
| 3 `free` | **Le verrou.** Frappe le verrou de la cage. / Vise le creux derrière les barreaux. *Les enfants sont libres. Voilà un canard !* | **The bolt.** Hit the bolt on the cage. / Aim into the hollow behind the bars. *The children are free. Here comes a duck!* |
| 4 `stream` | **La traversée.** Un enfant par le couloir gauche, un par la rampe droite. *Hansel et Gretel retrouvent leur père.* | **The crossing.** Take the left lane and the right ramp, one child each. *Hansel and Gretel are back with their father.* |

**Traps.** After Jacob and Wilhelm Grimm (1857): no oven episode, no harm, no named witch, no candy brand or film imagery. The first chapter asks only for `crumb`, with one hit on calm and classic and two on quick.

### 10.12 La Belle au bois dormant · Sleeping Beauty

<img src="design/pinball/plans/sleeping-beauty.svg" width="270" align="right" alt="Plan of the table Sleeping Beauty">

A stone castle asleep behind a thorny briar hedge that opens rose by rose, a 4.9-high pointed tower with a dark slit, the sleeping court (cook, flies, horses, hound, and doves) waking spot after spot, and light turning from blue sleep to gold morning. **Built.** Shapes: `src/games/flipper/scenes/sleeping-beauty.ts`.

**The toy: one-way rose hedge gates and the awakening castle.** After the tower key (`key`) and spindle (`spindle`) begin the century of sleep, two angled one-way rose gates (`thornL`, `thornR`) let uphill shots slip through to the hidden rose lanes (`roseL`, `roseR`) while rebounding downhill balls on separate lines. Crossing each gap tips the rose petals back 50° for 0.22 s and opens the briar hedge behind the arch rose by rose; when the sleeping court (`court`) starts, the gates lay flat in 0.1 s and three floor medallions (`horse`, `hound`, `dove`) light up. Reaching the left lane (`west`) and the right tower ramp (`tower`) in order awakens the castle: all three arched shutters open and the doves lift their heads by 0.25 in 0.6 s.

| Step | Français | English |
| --- | --- | --- |
| 1 `sleep` | **Le fuseau.** Vise la clé de la tour et le fuseau. *Tout le château s’endort pour cent ans.* | **The spindle.** Hit the tower key and the spindle. *The whole castle sleeps for a hundred years.* |
| 2 `flowers` | **La haie en fleurs.** Monte entre les roses de chaque passage. *Les roses se referment derrière le prince.* | **A hedge in bloom.** Shoot up through both gaps in the roses. *The roses close behind the prince.* |
| 3 `court` | **La cour endormie.** Trouve le cheval, le chien et la colombe. *Même les mouches dorment encore.* | **The sleeping court.** Find the horse, the dog and the dove. *Even the flies are still asleep.* |
| 4 `wake` | **La tour.** Entre par le couloir de gauche. / Monte la rampe droite de la tour. *La Belle ouvre les yeux. Le château s’éveille !* | **The tower.** Take the left lane. / Climb the tower on the right ramp. *She opens her eyes. The castle wakes up!* |

**Traps.** After Jacob and Wilhelm Grimm, *Dornröschen* (1857) only: no invented princess or fairy names, no dragon, no spinning-wheel harm, no ballet or film imagery, and no kiss as a goal of the game (the adaptation opens the shutters and wakes the castle on tower arrival). Both one-way rose gates span their full segment with a large gold uphill arrow showing the allowed shot direction in both portrait and wide views.

### 10.13 Thésée et le Minotaure · Theseus & the Minotaur

<img src="design/pinball/plans/theseus.svg" width="270" align="right" alt="Plan of the table Theseus and the Minotaur">

A bright harbour of Crete: behind the arch the maze rises in three terraces of warm stone with red columns and short walls, the Minotaur sits in its hall, and a ship waits at the quay. The floor carries the rings of a labyrinth in thin mosaic. **Built.** Shapes: `src/games/flipper/scenes/theseus.ts`.

**The toy: the red thread and the walk of Theseus.** The ball of thread (`spool`) and the left lane (`west`) give the thread. In the maze three flat marks are crossed uphill in order (`s1`, `s2`, `s3`), on a diagonal that rises to the left around the stone heart; the same thread is laid behind the ball, piece by piece, while a small Theseus walks as far through the terraces. At the last mark the Minotaur closes his eyes. The way out (`t1`, `t2`, `t3`) rises to the right: the thread already lies there and is wound up at each knot, and Theseus walks back. Then three oars go down (`oar1` to `oar3`), the gangway (`ship`) is climbed, and the square sail opens in 0.7 s.

| Step | Français | English |
| --- | --- | --- |
| 1 `thread` | **Le fil d’Ariane.** Vise la pelote et le couloir gauche. *Ariane confie le fil à Thésée.* | **Ariadne’s thread.** Hit the ball of thread and the left lane. *Ariadne gives Theseus the thread.* |
| 2 `maze` | **Vers le Minotaure.** Monte par le premier trait. / Passe le deuxième trait en montant. / Vise le dernier trait vers la gauche. *Le Minotaure s’endort. Suis le fil !* | **Into the maze.** Shoot up through the first mark. / Cross the second mark on the way up. / Aim for the last mark to the left. *The Minotaur falls asleep. Follow the thread!* |
| 3 `exit` | **La sortie.** Monte par le premier nœud. / Franchis le deuxième nœud en montant. / Monte vers la droite au dernier nœud. *Le fil mène au port.* | **The way out.** Shoot up through the first knot. / Cross the second knot on the way up. / Aim up to the right for the last knot. *The thread leads to the harbour.* |
| 4 `sail` | **Le navire.** Abaisse les trois rames à gauche, gravis la rampe à droite. *Thésée quitte la Crète avec Ariane.* | **The ship.** Lower the oars on the left and climb the ramp on the right. *Theseus leaves Crete with Ariadne.* |

**Traps.** After Ovid, *Metamorphoses* VIII, in Latin: no modern translation, film, game or brand. In Ovid the Minotaur is killed; here he falls asleep, without a fight or a weapon, because children play from seven years on. The story stops at the departure: nothing is said of Naxos. Marks count uphill only and in order, so one fast shot can pass several of them, and a ball that rolls back gives nothing.

### 10.14 Momotarō

<img src="design/pinball/plans/momotaro.svg" width="270" align="right" alt="Plan of the Momotarō pinball table">

The painted river winds beneath a wooden return ramp. Beyond the arch, the peach opens and Momotarō stands on the bank. The bowls keep their paw, curled tail and long barred feather. Each animal appears when its bowl counts. The four cross the boardwalk to the island at the third step and carry the treasure home when the story is told. In reduced motion, the figures appear in their settled positions. The river is green against the blue sea and distant headlands, with warm haze by day and lantern light at dusk.

| Step | Shots |
| --- | --- |
| 1 · `river` | Hit the piece of bamboo at the left and the peach set into the floor. |
| 2 · `food` | Catch the dog low left, the monkey in the middle, then the pheasant high left. All bowls stay open. Early or repeated catches eject normally and keep the progress already earned. The coloured rim shows the next bowl and the dashes follow each exit vector. |
| 3 · `island` | Take the west lane first, then hit the wooden gate. The stage gate lowers once both shots count. |
| 4 · `riches` | Catch the chest, then climb the right ramp. The wire returns the ball to the lower playfield. The ordinary pinball round continues after the return. |

The reference validator returned all 22,598 rest placements and cleared all 21 launcher pulls per step at each level. Across 576 robot rounds there were no stopped balls or side losses. The recorded classic round tells the story in 5,136 updates.

**Drain comparison.** The shared [side counter](design/pinball/sides.mjs) recorded zero side losses on all eleven shipped tables, across 5,280 robot rounds. The other losses are through the moving flipper gap. Momotarō falls inside the other tables’ range in five cohorts and drains more often for the calm child robot. The measured side behaviour matches the shared lower playfield.

| Level and player | Rounds per table | Momotarō centre drains | Range on the ten other tables |
| --- | ---: | ---: | ---: |
| calm child | 96 | 46 | 22–40 |
| calm adult | 96 | 12 | 6–15 |
| classic child | 96 | 181 | 119–206 |
| classic adult | 96 | 75 | 53–100 |
| quick adult | 48 | 91 | 70–115 |
| quick fan | 48 | 62 | 49–82 |

**Source and adaptation.** *Japanese Fairy Tale Series* no. 1, *Momotaro*, Kōbunsha and Griffith Farran, 1885. The Boston Public Library copy has the Tokyo Kōbunsha imprint and is catalogued as 1885 with David Thompson. The Tokyo Woman’s Christian University catalogue records a companion English-language chirimen copy from 1885. These are Meiji-era editions for readers abroad. The plot was checked against the Boston copy. The facts used are the river peach drawn close with bamboo, the child from the peach, the millet dumplings shared with the dog, monkey and pheasant in that order, the island gate, the surrender of treasure and the return home. The bowls, latch-like gate and chest are pinball objects. The copy and all pictures are original. The island inhabitants remain offstage. This table uses the existing pinball fanfare. [1885 Boston Public Library copy](https://archive.org/details/momotaro00thom) · [Tokyo chirimen catalogue](https://www.lab.twcu.ac.jp/icsc/collection/chirimen/0190.html) · [National Diet Library record](https://ndlsearch.ndl.go.jp/books/R000000025-I011270001584150)

**Figure references.** The wrap front and sash on Momotarō’s jacket use the V&A’s description of kimono construction. The short cut, cream and indigo cloth, plain russet sash, loose trousers and bare feet are choices for the carving. [V&A, Kimono](https://www.vam.ac.uk/articles/kimono)

- The dog’s erect ears, curled tail and pale muzzle use the Shiba Inu breed description as a reference for shape and colour. [American Kennel Club](https://www.akc.org/dog-breeds/shiba-inu/)
- The monkey’s compact build, short tail, reddish bare face and grey-brown fur use the description of the Japanese macaque. [Animal Diversity Web](https://animaldiversity.org/accounts/Macaca_fuscata/)
- The pheasant’s green breast, red face and long barred tail use the field marks of a male Green Pheasant. [Cornell Lab of Ornithology, eBird](https://ebird.org/species/grephe1)

The sources for dress and animals inform the original figures. The 1885 text supplies the story and does not identify the dog’s breed or the companions’ species.

**Japanese-reader review pending.** Before art lock, ask the reader to check these items in the 1885 edition and in both game languages.

- Confirm the river rescue with a bamboo length and the sequence between rescuing, cutting and revealing the child. Check whether the open peach, standing child and chapter icon read clearly as a birth reveal.
- Confirm Momotarō / 桃太郎, its long vowel, and the register and romanization of *oni* / 鬼 and *kibi dango* / きびだんご. Check the millet gloss against the dated text and its distinction from newer regional sweets.
- Verify the meeting order dog, monkey, pheasant. Check that the bowl marks lead to the right figures, including whether a curl is suitable as a monkey symbol alongside a short-tailed macaque. Review the dog’s curled tail and pale muzzle, the macaque’s bare face and short tail, and the pheasant’s colours, feather bars and silhouette.
- Review the bowl shapes, bamboo joints and leaves, wooden gate, boardwalk, chest, cart, river mouth, clothing, sash and hairstyles for unintended religious, heraldic, period or wartime associations. Confirm the island setting and the softened passage through the gate still make sense, and whether the boardwalk is clear as stage scenery.
- Confirm that the surrender and return, and the companions’ part in them, are conveyed in the French and English prompts without importing episodes from later versions.

The edition artwork and translation terms, title trademark clearance and the Japanese-language review are open. The artwork in this branch is provisional for that review.

### 10.15 Jack et le haricot magique · Jack and the Beanstalk

<img src="design/pinball/plans/jack-et-le-haricot.svg" width="270" align="right" alt="Plan of the Jack and the Beanstalk pinball table">

The left target and the beans in the field plant the stalk. Shoot up the left ramp
to ride the open wire to the right flipper. The three climbs unlock different
follow-up shots in order. Drop into the purse hollow and watch the ball kick out
to the right. Strike the diagonal egg plate for an immediate rebound. Send the
ball uphill through the harp strings to bring Jack home. A downward pass and a
free spin still leave the harp goal lit.

The return ends at the same guide each time. While the ball is free, floor pull
is multiplied by 0.82, 0.94, then 1.04. An engraved curve and one, two, or three
grooves mark the difference beside the return. The purse, egg, and harp each have
a distinct outline above or beside their physical part. An early collector shot
can move the ball, but it cannot collect the object. A drain leaves the next shot
lit. The first target takes one hit at all levels, and the harp is the last shot,
keeping each climb while shortening the complete route.

The farm sits below a castle in the clouds. The cottage, raised furrows and
hedges frame the cow and Jack at ground level. With each climb the twisted stem
takes Jack higher. The giant is seen by his boots and his hand before he leans
over the cloud for the harp. At the end the stem falls behind the cabinet in
0.65 seconds, leaving the playable rail open during the pinball final. The scoop,
the gold egg and the harp have different silhouettes beside their shots. The
harp strings light when the crossing is due. The table uses the existing pinball music.

**Source.** Joseph Jacobs, *English Fairy Tales*, 1890. The table uses the exchange
of the cow for beans, the beanstalk, the gold purse, the hen, the harp, and Jack’s
return. The giant stays at his house. [Historical text](https://www.gutenberg.org/files/7439/7439-h/7439-h.htm)

The reference validator ran 96 seeds per player and level. The classic child
median to a drain or the finale was 108 seconds, with 69% of stories told. The
classic adult median was 88 seconds, with 95% told. The validator found no stopped
balls. Its rain test released 22,797 balls across the four story states and all
returned to the flippers.

### 10.16 Les Souliers d’argent · The Silver Shoes

<img src="design/pinball/plans/magicien-d-oz.svg" width="270" align="right" alt="Plan of The Silver Shoes pinball table">

The cyclone pushes the ball away from three marked centres. Cross all three
to reach the road. Hit the left silver-shoe target, then climb the yellow
ramp in still air. The same fields now pull the ball toward the centres.
Meet the scarecrow on the right, the tin woodman in the middle, then the
lion on the left. Shoot up the right lane and catch the ball at the cottage
in either order. The catch holds the ball briefly, then sends it right and
down toward the flippers. The story closes with three heel clicks, and the
pinball round continues.

The cottage stays fixed behind the arch while the funnel twists above the
prairie. Dorothy and Toto set out past the silver shoes and meet the three
companions. The weathered grey cabinet frames slate and straw in Kansas, a
blue playfield in Munchkin Country, and an emerald playfield at the city.
Field chevrons point out for the cyclone and in for the companions. Three
strips turn to wheat at the heel clicks. The chooser draws the silver shoes
directly. The table has day and evening lighting and uses the existing
pinball music fallback.

**Source.** L. Frank Baum, *The Wonderful Wizard of Oz*, 1900, chapters I–VI, X–XI
and XXIII–XXIV. The title comparison, sources and trademark status are
in the design notes. [Design notes](design/pinball-oz.md)

The reference robots played 96 seeds per player and level. The classic child
told 68% of the stories and took 108 seconds at the median. The classic adult
told 94% and took 94 seconds. Across all three levels, 68,868 grid drops
returned to the flippers. All 21 pull strengths left the launcher in every
chapter at every level. The live robot tests found no side losses in their
sample.

## 11. Distance from known tables

Read on 22 December 2026; where only a list or a search result was found, it says so. No drawing, name, plan, text or sound of these machines was used: our plans
come from our own data, and the lower third is ours too, since it has no outer lanes.

| Story | Known tables, and what makes them known | How ours differs |
| --- | --- | --- |
| Treasure Island | [Black Rose](https://www.ipdb.org/machine.cgi?id=313) (1992): a cannon under the floor, letters that sink ships, a plank. [Pirates of the Caribbean](https://www.ipdb.org/machine.cgi?id=5163) (2006): a ship that sinks, a chest. [Its successor](https://www.ipdb.org/machine.cgi?id=6492) (2018): a small floor on a rocking ship | no fight and no cannon: the ship is a ride that carries the ball over the sea; the chest opens a map; the end is the empty hole of the novel |
| Twenty Thousand Leagues | [Verne's World](https://pinside.com/pinball/machine/vernes-world) (1996): three flippers, two ramps, four balls. "Secrets of the Deep" (video game, by its name only) | one ball; the weight of the ball changes for good after the dive |
| Eighty Days | the same Verne's World | carriers and a painted panorama |
| The Odyssey | none found (partial search) | a wind that is seen |
| The Thousand and One Nights | [Tales of the Arabian Nights](https://www.ipdb.org/machine.cgi?id=3824) (1996): a lamp that spins, a genie, magnets, a spiral ramp | no genie, no lamp that spins, no magnet: signs in order, a carpet steered with the flippers |
| The Book of Tales | [Cinderella](https://pinside.com/pinball/machine/cinderella) (1948, search result) | pages that turn |
| The Nine Worlds | [Legends of Valhalla](https://americanpinball.com/games/legends-of-valhalla/): a hammer as a toy with a magnet, three steel ramps, six balls | the hammer is a flipper that the player swings; no magnet, one ball |
| From the Earth to the Moon | [Rocket III](https://pinside.com/pinball/machine/rocket-iii/ratings) (1967, two floors), [Lunar Shot](https://pinside.com/pinball/machine/lunar-shot/details), [Apollo 13](https://pinside.com/pinball/machine/apollo-13/details) (search results): the space of rockets | a gun of 1865, and a second floor with its own weight |
| Alice | [Alice's Adventures in Wonderland](https://www.joblo.com/alices-adventures-in-wonderland-dutch-pinball/) (2024): four flippers, two of them on an upper floor, an arm that takes the ball. [Alice in Wonderland](https://www.kineticist.com/games/pinball/alice-in-wonderland-1948) (1948, search result) | the ball itself shrinks and grows |
| The Jungle Book | none found (partial search) | a ramp that turns its head |
| Hansel & Gretel | Grimm Tales digital anthology (partial search) | two stacked door-to-hole locks, parting wafer roof leaves, white duck two-crossing finish; no oven, no harm |
| Sleeping Beauty | Grimm Tales digital anthology (partial search) | two angled one-way rose gates hiding uphill lanes, rose-by-rose briar hedge, sleeping court spots, tower climb awakening; no dragon, no kiss, no harm |
| Theseus & the Minotaur | none found (no new search made) | floor marks passed in order along two diagonals, a thread that the ball lays down and winds up, a maze of terraces where a figure walks as far as the ball; no fight |

| The Silver Shoes | [Jersey Jack Pinball’s Wizard of Oz](https://jerseyjackpinball.com/collections/classic-pinball-machines) uses a spinning house and witch effects | a stationary cottage and three field centres whose direction reverses along with the shot order |

If a reviewer finds a table that uses one of our mechanisms for the same story, the mechanism changes before the table is built.
