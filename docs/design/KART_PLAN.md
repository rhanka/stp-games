# Dégringolade ! The build plan

## 0. What the owner changed on 23 December 2026: a kart race, fast, for older players

This page wins over all that follows it, and [KART_LOOK.md](KART_LOOK.md) over every picture of before. **The game becomes an arcade kart race** with the principles of the genre and nothing that belongs to an existing game: no name,
character, look of an object, track, sound or screen.

| Before | Now |
| --- | --- |
| One way down, one minute | **Closed circuits of three laps**, 1 min 30 to 2 min 30. The town goes down, a catapult throws the karts back to the top. The descent stays as a second mode if it costs little |
| Four furniture cars, 24 m/s | **Seven karts**, 28, 38 and 48 m/s for the three levels, a third more in a boost |
| A slide with one golden moment | A slide of **three stages**, whose sparks change colour, then a boost when it is let go. The longer, the stronger |
| Grip that ends at speed | The thumb asks for a curve: 34 m of radius on the wheels, 19 m in a slide, at any speed. A bend is never lost, the slide is a tighter line that also pays |
| Three things held out on lanes | **Boxes** on the road, taken at full speed: one gadget at a time, a better help for those behind |
| Coming first is all | **Nuts** to pick up, ten at most: each one adds to the top speed, a hit scatters three. A **cup** of three races with points |

New on the road: a boost at the start for a thumb on time, boost pads, a trick in the air that pays at the landing, slipstream, a shortcut over rough ground that only a boost crosses fast, a tunnel, big jumps, one moving danger
on each lap.

Kept: rules that are pure, seeded, in steps of 1/60 s, every seat with the same command; things that are bodies and hit each other; a hit costs less than a second; one thumb is enough. **Command**:
`{ pull: -100..100, slide, use, held }`. A pull past the notch slides, and so does a button of its own. Keys: arrows, `Space` slides, `Enter` uses. The computer has the same karts: it changes its thumb with the gap, and its pace by 4 % at most.

**Order**, each step playable and committed: 1. two key pictures with the renderer of the game; 2. the drive on the first circuit with six rivals, and a series of pictures of a slide with its boost; 3. boxes, gadgets, nuts, the
danger; 4. pilots, their powers, and what a hit does to them; 5. cup, best time with its ghost, circuits two and three, one finished before the next; 6. **the garage**: four parts for each machine (engine, springs, tyres, exhaust) in three steps, won with the points of the cups, never bought; rivals of a cup are improved as much, so that
a part changes a style and not the winner; 7. sounds, tutorial, box picture, keyboard, reduced motion, tablet; the descent if there is room.

**Measured on scripted races**: five overtakings at least for a middle player, the share of the time in a boost, the cost of each hit, road marks per second. **Budget**: 40 kB for the game, 60,000 triangles, 40 draw calls, no
allocation in the frame loop; the picture loses pixels before it loses its lights (`src/gl3d/fluid.ts`, as the pinball).

---

*What follows is the first plan, kept for its reasons.*

What to build, in which order, and when to stop. The reasons are in [KART_DIRECTION.md](KART_DIRECTION.md); the numbers come from the reference model in [kart/model](kart/model), which the lane
**ports, not reinvents**.

**One rule for the evening: after each step the game can be played and pushed.** If time runs out, the last finished step ships. The order is therefore the order of what matters: driving, laughing,
beauty.

## 1. Before the lane starts: three small shared pieces

Counted on: `premium-render` merged, with its lights, soft shadows, materials, full screen, `lathe`, `plate` and `Renderer3D.mesh`. With those, wheels, bowl, pot, cheese, bun, small low-poly balls (a
`lathe` of 8 sides) and the piano need **nothing more** from the engine. The moving camera is not missing either: a game may make its own `EyeView`, as `src/games/course/eye.ts` does.

| Missing | Smallest addition | Where, size | Test | Without it |
| --- | --- | --- | --- | --- |
| **A surface that bends**: the street with its height, the hay, awnings, the sea | `sheet(rows: readonly (readonly Vec3[])[], options?: { closed?: boolean }): Mesh`: a grid of points becomes a mesh with smooth normals and the 50° crease of `lathe`; one colour per mesh, `parts` empty | `src/gl3d/shapes.ts`, 40 lines (e) | a flat grid gives normals (0, 1, 0); the triangles are counterclockwise from above; a ring of points gives a closed tube | 700 thin boxes, visible steps in every bend: no |
| **A second finger that plays** | `GameMeta.fingers?: 2`; then a pointer event carries `finger: 0 \| 1`. Without the field nothing changes. Not to be used with a view that two fingers turn | `src/core/contract.ts`, `src/core/input.ts`, 30 lines (e) | two pointers down: two series of events, each with its own number; `release()` ends both | the thumb must leave the slide to throw: playable, but the first fault of both leads |
| **A mood for noon in colours** | `FETE`: high warm key, sky blue in the shade, pink bounce, backdrop turquoise to pale lemon, haze from 45 m; the values are in [kart/pictures/scenes.mjs](kart/pictures/scenes.mjs) | `src/gl3d/moods.ts`, 20 lines (e) | the tests of the other moods: a level face keeps its colour, text contrast | `DAY`: playable, paler |

Later, each with the version that needs it: warm sparks that add light, in one draw call (version 2); a view for half a screen (version 3); sound effects `stretch`, `slide`, `kick`, `roll`, `crash`,
`bounce`, `horn`, `splash` in `src/audio/effects.ts`, asked of the sound lane now, played when they exist.

**To agree with the owner of the contract:** `GAME_CONTRACT.md` says that a game takes its colours from the theme. This one keeps its own palette in both themes, as the owner asked for bright
colours; texts and buttons still come from the theme.

If a shared piece is late, the lane does not wait: it writes the function in its own directory with the same signature, and deletes it later.

## 2. The files

New directory `src/games/degringolade/`. The present `src/games/course/` is not touched before the owner has said yes.

| File | Holds | Lines (e) |
| --- | --- | --- |
| `street.ts` | the list of bends and slopes, `at(s)`, stalls, ramps, crates, piano; place in the world of a point (s, d, y) | 130 |
| `rules.ts` | the race: `createRace(options)`, `step(race, commands)`; cars, slide, kick, sides, pile. Pure | 330 |
| `things.ts` | gadgets, loose bodies, hits, crates, chain. Pure, called by `rules.ts` | 260 |
| `rivals.ts` | the thumbs of the computer: average, careful, expert. Pure; they return the same command as a person | 110 |
| `controls.ts` | pointer and keys to a command: ring, notch, let go, button | 90 |
| `eye.ts` | the camera behind the car | 70 |
| `kit.ts` | palette, meshes made once | 150 |
| `street3d.ts`, `cars3d.ts`, `cast3d.ts`, `things3d.ts` | the drawing, one file for each family | 170 + 160 + 220 + 160 |
| `hud.ts`, `texts.ts`, `index.ts` | place, line to the boat, button; French texts; the module | 100 + 70 + 160 |

```ts
type Command = { pull: number /* -100..100, 0 is a thumb up */; use: boolean } | null; // null: the computer
function createRace(o: { level: Level; mode: 'race' | 'removal'; cars: { car: CarId; driver: DriverId; help?: boolean }[]; seed: number }): Race;
function step(race: Race, commands: readonly Command[]): void; // 1/60 s; what happened is in race.events, emptied at the next step
```

Rules for a server later, tested from the first day: no `Math.random`, no `Date`, no DOM in the pure files; `sin` of the model and no other; no line that names seat 0; a race printed after 3,600 steps
is the same on two runs; `Race` holds only numbers, strings and arrays; the drawing never writes in it.

## 3. Version 1, step by step

One place, *La Rue Qui Penche*; four drivers and four cars; five gadgets, the piano and the melons; the race and *Le Déménagement*; three levels.

**1. The rules.** Port `street`, `rules`, `things`, `rivals`.
*Tests:* the model is the witness: with the same seed and the same thumbs, times within 0.1 s of `measure.mjs`; same state twice; no hand is last in Tranquille, the child is not; no car stopped more than
1.2 s; never more than 28 things; one step under 60 µs on this desktop.
*Stop:* the numbers match. No tuning here: it is done on the phone.

**2. The bare street, on the phone.** Street in one colour with its cobble seams, hay, sky, sea; one car as three boxes with its shadow; the camera; ring, notch, golden moment (ring and wheels turn
gold), kick (the camera opens). No rival, no gadget, no face.
*Tests:* `controls.test.ts`: 42 px is full steering, 55 px is not a slide, 57 px for 0.05 s is one, coming back under 20 px lets go, the anchor follows beyond 64 px, the second finger does not disturb
the first. `eye.test.ts`: our car takes 20 to 26 % of the width; the road is whole in the picture 5 m ahead.
*Budget:* 8,000 triangles, 10 draw calls.
***Stop, and the only door of this plan:* the owner plays five descents.** Good if his fifth is at least 3 s faster than his first, and if he starts a sixth without being asked. If not: golden window
0.26 → 0.36 s, then slide entry 11° → 16°, then speed −8 %: one change, five descents, three rounds at most. If it is still not a pleasure, nothing else is built and the direction comes back to the table.

**3. A race.** Three rivals with their thumbs, contact, slipstream, elastic start, finish off the pier, the four who float, *Encore !*.
*Tests:* the table of places of the direction within 10 points; the band let go by itself after 4 s; the end is reached with no hand; the game proposes *Tranquille* after two last places.
*Budget:* 14,000 triangles. *Stop:* a whole race from tap to tap in under 80 s, no text to read.

**4. The things.** Stalls, rack of two, big button, cheese, mattress, foam, umbrella, mitt; crates and melons; the piano.
*Tests:* for each gadget, one of each: it acts by a body and not by a timer (removing the body removes the effect), it can be avoided, it can come back; the costs of the table of the direction ±0.15 s;
a chain made by hand: cheese → crate → melon → car.
*Budget:* 20,000 triangles with 12 things in sight. *Stop:* each gadget has made somebody laugh or been removed. If the evening is short, the foam goes first, then the umbrella: never the mattress, the
cheese or the piano.

**5. The town.** Houses in one colour each, awnings, stalls, flags across the street, trees, harbour, boat. Everything from a list made once with the seed; only what is between 12 m behind and 130 m
ahead is drawn.
*Tests:* nothing stands on the road; no two neighbours of the same colour; the boat is in the picture in every straight.
*Budget:* 28,000 triangles, 20 draw calls. *Stop:* on a picture of 360 px, the road, the next bend and the sea are found in one second.

**6. The four drivers, their cars and their eyes.** Backs first. The eyes look at the nearest thing that comes from behind, by its side, and grow with its speed. Springs for water, coat, hair and valve.
Faces only at the start, at the finish and on the podium.
*Tests:* a thing 12 m behind on the left turns the eyes to the left; without danger they rest; nothing of this writes in `Race`; each driver with his car under 3,000 triangles (2,100 to 3,000 in the pictures).
*Budget:* 38,000 triangles. *Stop:* at 40 px high the four are told apart without their colour.

**7. Le Déménagement.** Pile of six, camera at 6.5 m, things that stay on the road, boat that whistles and leaves after 12 s.
*Tests:* the table of the direction: the careful thumb brings at least three more than the expert who slides; a dropped thing can be taken by another seat.
*Budget:* 40,000 triangles. *Stop:* a child who drives slowly beats an adult who slides, once, in front of the owner.

**8. The finish.** Texts, options (mode, driver, car, level; *Au hasard* first), tutorial in three steps (steer, slide and let go, throw), first descent with three cheeses, reduced motion, left hand,
keyboard, sounds that exist, `play.e2e.ts` (hold and let go in turn until the end), cover.
*Stop:* `npm run check` passes and the game is played with one finger, with two, and with the keyboard.

**If the evening is short:** 1, 2, 3, 4 without foam and umbrella, 6 with two drivers, 7. The town may stay in coloured blocks. A bare town with a piano in it is funny; a fine town without one is a
picture.

### Budget of a frame

| | Triangles, at most | Draw calls |
| --- | --- | --- |
| Street, hay, kerbs, seams, 140 m | 5,000 | 5 |
| Houses, awnings, stalls, flags, trees | 11,000 | 6 |
| Sea, boat, hills | 1,500 | 2 |
| Four cars and drivers | 10,400 | 6 |
| Things: 12 near, the others with half of the sides | 6,000 | 5 |
| Sparks, bubbles, foam, splinters: 40 | 1,500 | 1 |
| **Together** | **35,400; wall at 40,000** | **25** |

Counted in the key pictures, on the real street, with every house within 110 m: the start 23,600, the race with the mitt 35,300, the removal at the pier 16,700. Draw calls were not counted there. The shapes are in
[kart/pictures/kit.mjs](kart/pictures/kit.mjs): step 5, 6 and 7 port them, they do not draw them again.

Aim: 60 pictures per second on the owner's phone at the *medium* quality of the engine, 30 at the worst with the piano and four cars. `unknown` until step 2 is on it: its measure is part of that step.

## 4. Versions 2 to 4

Each one is chosen after the one before has been played, and each stands alone.

| | Adds | Needs | Stop rule |
| --- | --- | --- | --- |
| **2. More laughter** | *Drivers:* Câline the cactus who wants a hug (what hits her stays planted), Drapon the ghost in a flowered sheet, Pompon the ball of wool who unwinds. *Cars:* the bed on casters, the sideboard whose drawers open in bends, the swan from the merry-go-round. *Things:* the fan (wind in a cone), the wave (a bathtub emptied down the street), the bolster (feathers), the trolleys that hook on. *Place:* **La Cuisine du Volcan**, a descent through frying pans that turn. *Modes:* **La Boule** (you are the cheese, the cars are skittles) and **Copilote** (one phone, two people) | sparks that add light; second finger given to a second person | each new thing acts on at least three of the old ones, or it is not added |
| **3. Two on one device** | side by side on a tablet or a computer, two halves of the keyboard; *Le Piano court après tout le monde*; **La Plage** (the tide moves the line between fast and slow sand); **Le Ciel à Lessive** (sheets as trampolines, one falls from line to line); the most beautiful *patatras* of the race, played again in two seconds | a second view in the engine (`Camera.views` already takes two areas); half the triangles for each | 30 pictures per second with two views, or the mode stays on computers |
| **4. Online** | two to four people, the computer in the empty seats, *Deux à l'élastique*; horn and faces to laugh at each other | `ONLINE_PLAY.md`: our server runs `rules.ts`, WebSocket; the phone plays its own car ahead | playable at 150 ms with four real phones; no gadget changes meaning for the network |

For version 4, checked now: a car is 15 bytes when rounded, a loose thing 8, a crate one bit: about 110 bytes in an ordinary moment, 290 when everything rolls (e). `ONLINE_PLAY.md` counted on 130 for a
race: the message grows, or the things far from a seat are sent half as often. A thing thrown is a press, not a position: the server decides, and the thing leaves from where the server has the car.

Not planned: parts to combine, cups and chapters, a shop, points to collect, characters to unlock. Everything is open from the first tap.

## 5. What could go wrong

| Risk | Seen when | Then |
| --- | --- | --- |
| **The golden moment is not felt on glass** | step 2 | the three changes of step 2; if they fail, stop |
| The phone's touch delay is above 100 ms | step 2, measured with the slide | the window opens earlier by the delay measured, same width |
| Eyes in the back seen but not obeyed | step 6 | the thing that comes throws its long shadow ahead of us |
| Four cars, a piano and soft shadows are too much | step 5 | near shadows only; half the houses; never the frame rate of the thumb |
| The street is learnt by heart in a week | after version 1 | the seed moves stalls and crates (the rules allow it from the first day), then the second place |
| Being hit annoys the child | step 4 | *Tranquille*: the rack always takes the hit |
