# Poudre d’escampette / Snow and Away

A ski game seen from behind, in 3D. "Prendre la poudre d'escampette" is to run away: here, on powder, from a snowball that has swallowed a fondue.
Id `poudre-d-escampette`.

**The pleasure, in one sentence:** lean, feel the edge bite and throw you out of the bend faster than you came in, then fly.

## One thumb

| | Thumb | Keys |
| --- | --- | --- |
| Carve | put it down anywhere, slide left or right: the further, the tighter | ← → |
| Tuck, faster | keep it down without turning | ↑ |
| Jump | flick up; just before a lip, the jump is higher | Space |
| In the air | slide sideways to spin, up or down for a somersault, keep still to grab | the arrows; Space grabs |

Without a finger, the skier stands up and comes back to the slope by itself. Nothing needs two fingers.

## The slide

- `ground(x, s)` is a formula: the line of the run, its slope, its banks, bumps, ramps and sides. The rules and the picture read the same one, so a ski never floats.
- A turn follows the edge (radius from speed and lean). The speed turns towards the skis as fast as the snow holds: groomed 7 per second, powder 4, ice 1.3. What does not follow is a skid: it brakes, and sprays.
- A clean bend held long enough stores a push, given back when the edge is released: the rhythm left, right, left is faster than straight on.
- The skier leaves the ground when the ground falls away faster than gravity: every bump and lip is a jump, without a special case.
- A trick counts when it is landed on its feet. Half landed: a wobble. Not landed: a fall.
- A fall is a snowball with arms and skis that stick out. It rolls, bursts, and the hero shakes its ears. Two seconds, never a wound.

**Levels.** Easy: the sides push back softly, a turn in the air finishes by itself, trees bounce. Medium: powder slows, trees make fall, a trick must be nearly round. Hard: nets are gone,
the edge drops, ice holds less. The slope and the speed are the same.

## The mountain

A run is a seed and a list of ideas. Its line goes from one point to the next, every 90 m, by a smooth curve whose steepest side is known: so the proof is a formula and a robot.
`runs.test.ts` skis every run at the three levels, and 200 seeds of free ride and of the day: always to the finish, never under a speed, no tree or rock nearer to the line than half of the run.
Pieces of 48 m are made one after the other, a few rows for each frame, in memory that is used again. Each one is a single drawing call.

**Light:** four hours with their own sky, haze and shadows: blue morning, golden evening, night with torches, snowfall. Sun ahead and low, so that shadows come to the player and snow shines on
its edges. A sea of clouds hides the end of the slope; peaks stand over it. The free ride goes from morning to night.

## Who slides

| | On | Way |
| --- | --- | --- |
| Noisette, a marmot, bobble hat | skis | bites best in the bends |
| Nox, a fox, hood and mirror goggles (the cooler one) | snowboard | wide bends, spins fastest, lands both ways |
| Grand-Louis, a bear, scarf | sledge | heavy: fastest straight on, sends snowmen flying |
| Mamie Fondue, a granny | the tray of the canteen | turns round and round, slides sideways, holds hardly at all, scores more |

## Three modes, a part each

| Part | Content |
| --- | --- |
| `descente` | Twelve runs, one new idea each. Three stars: arrive, the time, the gates. Stars open the next runs. The best run comes back as a ghost |
| `libre` | As far as one can, with the snowball behind: it grows with all it meets (trees, snowmen, a chalet). It is faster with each kilometre, without a limit that a skier could beat: a robot that only follows the line rides 3 to 4 minutes at the easy level, about 2 at the medium one, 1 to 1½ at the hard one. Goals of a session: three at a time |
| `jour` | One run made from the date, the same for all. The first try counts; the next ones are training |

Green: Les Moufles (carve), Les Bosquets (trees). Blue: Le Toboggan (bumps), Saute-Route (jump over a road), Les Chamois (a herd that crosses), Les Flambeaux (night).
Red: La Patinoire (ice), Le Pont du Gel (bridge), Le Tunnel. Black: Le Mur (steep, moguls), La Tempête (gusts), La Grande Escampette (all of it).
One run lasts 60 to 115 s. A session of 3 to 15 minutes: a few runs, a goal, a new run opened.

## Wide screens and the view from above

The scene has the whole screen of a tablet held flat; at the station the skier stands at the left and the card at the right. In 2D the slope is seen from above, with the same rules, the same
runs and the same score.

## Limits

Game 38.7 of 40 kB, its parts 3.6 to 4.4 of 15, nothing more in the shared 3D. 22 to 28 calls of 40, 50,000 to 66,000 triangles with the still pictures, of 100,000. Less than 1.8 opaque pixels for each pixel of the screen (`cost.test.ts`): the skier is drawn first, then the near snow, the peaks last. The renderer is the one of the pinball, for its pixels that follow the device.
Without the shadow map, trees and hero have soft discs.

**Taken from others:** the anchor of the thumb and the camera at limited speed come from the kart (`degringolade`, `controls.ts`, `eye.ts`), copied by their smallest part. To be shared later in
`src/gl3d/` with them: a ground made of pieces in reused memory, which the kart could use too. The design system and sentropic have no brick for a scene; the shell gives the page its controls.
