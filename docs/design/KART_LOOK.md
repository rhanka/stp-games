# Dégringolade ! The art direction of the race

Written on 23 December 2026. It wins over [KART_DIRECTION.md](KART_DIRECTION.md) and its three pictures for all that is seen. The owner's words: too childish, not fast enough, too crowded.
**For players of ten to adults, teenagers first. Three rules: speed, one clear road, three colours and one accent.**

**The world.** Races through strong places that one knows or dreams of, the first one by night. Machines are serious; the people in them are dry; the gadgets are absurd.

| | Rule | Number |
| --- | --- | --- |
| Road | dark, plain, one tone; a light line on each side, dashes in the middle, arrows of light on the outside of each bend | 15 m wide, 8 karts; nothing loose on it but what one can take or must avoid |
| Sides | large, simple blocks, far from the edge; lamps, arches and barriers near it, that whip past | a lamp each 24 m, an arch each 120 m |
| Colour | three main colours and one accent for each circuit; the accent means "look here": arrows, pads, boxes | see below |
| Camera | low and near; the kart whole, in the lower third; it opens and goes down in a boost | 6.8 m behind, 2.5 m up, 66° then 80° |
| Speed | dashes of the road that pass each second say what the eye feels | 100, 140 and 175 km/h real, 200 and more in a boost |
| Screen | place, lap, gadget. The steering mark is faint, under the thumb only | under 8 % of the picture |

| Circuit | Light | Bends | Accent |
| --- | --- | --- | --- |
| **City**, a real district, at night first | neon and wet road, then other times and moods of the same streets | squares, wide avenues | hot coral |
| **Beach** | full sun, turquoise and white | long, fast, open on the sea | orange |
| **Jungle** | shade, shafts of gold, mist | tight, one after the other | yellow |

## The place behind the race

The race owns the rules, and a place gives what is seen around them. A real city comes from `src/cities`: `createCity` takes the track, `drawCity` replaces `drawCourse` and draws the road too; the race adds its kerbs, arrows, pads, ramps
and gantry 3 cm above it. Any other place comes by the `Scenery` of `src/games/degringolade/scenery.ts`. `VILLE` in `ville3d.ts` is the short example, to be replaced.

1. **The line** is a `Circuit` of `track.ts`: points `[x, height, z, half width]` in metres, in the order of the lap, closed; x to the right, z towards the back. Radius of 20 m at least, half width of 6 to 9 m.
2. The race adds ramps, pads, boxes, nuts and dangers as shares of the lap. It builds `track`: `placeAt(out, track, s, d, y)` gives the point at `s` metres along, `d` metres to the right, `y` metres up.
3. **The race draws** the road between its barriers, kerbs, barriers, arrows, pads, and the gantry of the start; the place gives their paints (`road`). It ends at `sideAt(track, s, side) + 1.3` metres from the line.
4. **`build(track, from, to, far)`** gives all that stands outside the barriers, or 7 m and more over the road, from `from` to `to` metres: buildings, lamps, trees, signs, people who stand still. One model, one call.
5. A piece is 72 m long; about 8 are in the picture: 2 near, the others `far`. **At most 14,000 triangles near, 4,000 far**; the race itself needs 20,000 of the 60,000.
6. **`mirror(track, from, to)`** gives what shines in it, upside down under the road, and `wet` how much of it one sees, from 0 to 1. The race then draws the road over it, clear in part. Only for the near pieces.
7. **`horizon(track)`** gives what is seen from everywhere: hills, skyline, a landmark, clouds. One model, 6,000 triangles.
8. **`mood`** is the sky, the sun, the haze and the light on the machines. The machines must stand out from the road: a rim light behind them, always.
9. **`live(r3, track, s, clock)`** is called at each frame: discs of light for signs and lamps, what waves or flies. At most 60 discs, 3 calls, and nothing created.
10. A `Brick` is a ready `Model` (the mason of the kit), or a function that draws with the renderer. The same track and the same piece always give the same thing. 15 kB compressed for one place, its data included.

**What we take, and what is ours.** The owner's favourite racers of the genre were studied for their principles. In ten lines:

1. Taken: vehicles have weight, long springs, and jumps that one waits for. 2. Taken: a wide road through one strong place at a time, so that each circuit has a name in the head.
3. Taken: rivals close together from the first bend to the last. 4. Taken: a row of boxes each fifteen seconds or so, and calm between two rows.
5. Taken: one power for each pilot, a garage, and series of races. 6. Different: the power is **earned by slides**, not by waiting. 7. Different: seven gadgets that do not resemble each other, a hit that costs
less than a second, and two seconds of peace after it. 8. Different: improvements are **won by racing**; nothing is bought, nothing runs out, a race can always be played again.
9. **Ours: real places.** The streets of a real district, at several times and in several moods; and once a lap something enormous throws the seven karts through the sky where the place allows it.
10. **Recognized at first sight**: the place itself, the line of light at the tail of each kart, bodies cut like folded sheet metal, and dry absurd objects (a grand piano on the road).

**Machines.** Low, wide, open wheels on visible arms: they steer, and each one jumps on its spring. A nose like a blade, side pods, a wing, two exhausts whose flame has the colour of the boost, headlights, one line of light at the
back in the colour of the pilot: that line is how one knows who is ahead. Four bodies: *Lame*, *Frelon*, *Bulldog*, *Comète*.

**Pilots.** Seen from the back, told apart by one outline, in helmet or goggles, small eyes or none. **Nox**, a lynx, ears through the helmet; **Vesper**, sixteen, full helmet and a long braid; **Bison**, horns, says nothing; **Moka**, a
raccoon with aviator goggles and a ringed tail; **Suie**, a crow with a crest, never impressed; **Rémi**, sixteen, headphones over a cap; **Croc**, a ridge of spikes and too many teeth.

**Powers**, one for each pilot, on the button of the gadget when the hands are empty: Nox goes through everything, Vesper's slides charge twice as fast, Bison throws aside whom he touches, Moka takes the gadget of the one ahead, Suie takes
off over the pack, Rémi's bass makes the near ones wobble, Croc is pulled to the one he bites.

**Gadgets.** Dry, not cute: a spare tyre, a mattress, an extinguisher, a black umbrella, a boxing glove on a folding arm, a shaken can, and a grand piano for who is last.

**Titles proposed**: *Gomme brûlée* (Burnt Rubber), *Tête-à-queue* (Spin-Out), *Nuit blanche* (Up All Night). The first one is preferred: it says speed, it is dry, and it makes one smile.
