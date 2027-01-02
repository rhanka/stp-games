# Par les cornes / By the Horns

An arcade race for five on skis and snowboards, seen from behind, in 3D. "Prendre le taureau par les cornes" is to take the bull by the horns: here the
horns are on the peaks, over the leaps, on the helmets, and at the top of the picture, where they are the gauge. Id `par-les-cornes`. For 11-14 and 15 and
over. It is not the children's ski game (`poudre-d-escampette`): it shares neither its code nor what it keeps.

**The pleasure, in one sentence:** push at the right moment, fly too far, dare one more turn, and come down in front of the others.

## One thumb

| | Thumb | Keys |
| --- | --- | --- |
| Low and fast | keep it down | hold Space, or ↓ |
| Turn | slide left or right | ← → |
| Push | let go: on a bump, at a lip, at the top of a wall | let go of Space |
| Blast | on the snow, flick up | on the snow, ↑ |
| Spin, flip | in the air, slide sideways, or up and down | a fresh press of ← → ↑ ↓ |
| Grab | in the air, keep it still | Space |

W A S D by their place on the keyboard do the same as the arrows. `hand.ts` guards the change from snow to air: the thumb starts again from where it is, the
end of a move that began on the snow is swallowed, and a key already down says nothing in the air until it is pressed again. A blast asks for a fresh gesture
each time; the same move begun in the air, even at once after the lip, is a front flip, and a blast won on the snow goes on over a lip. A gesture that begins and ends between two steps, on a slow screen, is played for a short time.

## One law

Legs that open while the snow curves up under the board give speed. It is the pump of a U, the rhythm of the bumps and the spring of a take-off. `race.ts` is
pure, seeded, and steps at 60 Hz; the rivals obey the same lines as the person. Its first comment lists every help, for all riders alike: gravity of the
flight, the gust before a void, the written way back into the U, the figure that finishes by itself, the rescue. `minds.ts` lists what helps or slows a
rival, with its caps. A rescue is counted apart from a clean flight.

## The horns

Three rings. A race begins with one lit: the first blast is free. A ring is 1.7 s of blast; full horns are 4.2 s. Or, in a long
flight, a board held for nearly half a second spends them on the big figure of the rider; a short grab never does. Each landed figure fills them, and always
gives a little speed at once. The same figure twice is worth less, another one right after is worth more.

## The run: la Corne bleue

1,960 m, about one minute. A black slope under three hoops of ice; a leap over the mouth of a glacier; a fork; a field of bumps; bends of ice; a last leap
over the village. At the fork the great U is straight ahead; the tunnel of ice is a door on the left. In the very first race a net closes the tunnel, so that
everybody rides the U once; at every level, that race has the slowest rivals and the kindest landings. Both ways take about the same time.

`ribbon.ts` is the mathematics of a run (a line, its cross section, lips, bumps, voids, gusts); `corneBleue.ts` is the run. The rules and the picture read the
same tables, so a board never floats.

## Who rides

| | | Strong | Weak |
| --- | --- | --- | --- |
| Sacha | board | a bit of everything | |
| Tonnerre / Thunder | skis | straight on, heavy shoulder | figures, turns |
| Plume / Quill | board | flies, turns | light: pushed by all |
| Banquise / Floe | board | nobody moves them | turns, figures |
| Tuba | skis | figures | waits too long |

Differences stay under a tenth. Each one also has a temper of their own (`TEMPERS`) when the computer rides: what they do at a lip, at the fork, next to a shoulder.

## Levels

Tranquille, Vif, Féroce (`levels.ts`): how well the rivals ride, from how far ahead they wait, and how much at most. At the first level
the board also comes round by itself just before the snow, even under a thumb that still slides. Figures make the winner. Steering alone wins
now and then at the first level and reaches the podium at the second. `balance.test.ts` measures it with thumbs that see late, tremble and forget
(`testHands.ts`), through the real hand.

## The picture

| | |
| --- | --- |
| `descent/ridge.ts`, `decor.ts` | strips of 32 m near the eye and 64 m far away, one call each, made one a frame, ahead |
| `descent/far.ts`, `paint.ts` | the peaks, the sea of clouds and the moon: one painted band. `node scripts/cornes-horizon.mjs` paints it again |
| `descent/crew.ts`, `tailor.ts` | five recipes that dress two rigs, and a light rider of 1,200 triangles for the distance |
| `descent/play.ts` | camera, poses, powder, light of a blast; the tracks and the soft discs of all riders are one sheet and one call |
| `poster.css`, `art/` | morning and evening prints of the chase, with a separate composition for a phone held upright |
| `shell/theme/pictures/box-par-les-cornes.webp`, `picture.ts` | the shelf print and the drawing kept in case the box fails to load |
| `descent/render.ts` | five steps of quality; the low one has the light riders, a wider net, one thing in three beside the run, fewer flakes |

At most 24 calls and 65,000 triangles at the middle quality. Reduced motion: a steady camera, no shake, no powder, no light at the sides, no beat in the horns.
The race can begin before the models: simple riders in two colours stand in.

### Before the race

The shelf and the download page share a square print. `shell/theme/posters.css` keeps it behind the larger picture while the game opens.
The four larger WebPs travel with the game for offline play under the [picture budgets](PICTURES.md#2-files).
The portrait composition (832 × 1280) keeps the skis and wings near the centre for narrow phones and the extra snow at the sides
for tablets. Only the print matching the screen and light is shown. No rider model, animation or drawing loop is needed to show the start.

The riders were posed with the near board and ski rigs, the colours and accessories from `crew.ts` and the scarf from `play.ts`.
Blender rendered the group for a painted slope with the two inward peaks, a gate, pennants, tracks and powder.
Sacha turns towards us, Tonnerre cuts the other way and Plume flies above Tuba and Banquise. On a phone held upright the rivals climb
the frame towards the gate. The wide print has room at the sides to show more sky above Sacha when the shell adds a best time.

## What the device keeps

The number of finished races and the best time at each level, through the page (`memory.ts`). The first number opens the tunnel and ends the words of help after three races.
A damaged text keeps the fields that are certain; a text of a later version, or that is not ours, is left letter for letter and the race is not recorded.
