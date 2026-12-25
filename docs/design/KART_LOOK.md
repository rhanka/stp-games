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

**One road, one best time**: looks of the same road in the same direction share its best times and its ghost; another road, or the same streets the other way round, has its own.

A place comes from `src/cities`: data for the streets, and a theme for the look. `src/games/degringolade/world.ts` joins it to the race; each file of `parts/` is one place in one light, 15 kB at most.
The city draws the road, its barriers and all that stands beside it: 65,000 triangles at `high`, 40,000 at `medium`, 20,000 at `low`, 25 calls. This holds in every frame, unless one piece alone is too heavy, also while models are still made: one that stands in for another counts with its own weight (`shown` in `city.ts`). When nothing lighter is ready, the furthest pieces keep only their road and their ground for some frames. If even that is too much, the furthest go and the one under the kart stays: this happens in no place that a player can choose, over laps at three speeds and three levels. A piece that took a lighter model keeps it for 30 frames, so that it does not go back and forth. Limit: on a computer that does one task in a frame, a piece can still show a better model for a few frames, sometimes one, and lose it when others need the room; counted over three laps and one slow one at `low`, 156 times in the jungle, 60 on the pass, 16 at most elsewhere. The city keeps 40 models; for a moment there may be more, when none can be given back, and the graphics card frees a dropped one when its slot is used again. 1,700 of the triangles are kept for the lights and the wet road: `city.test.ts` measures that this is enough on the places and themes that a player can choose; it is not proved for others. The 25 calls are held by the number of pieces: 21 at most, fewer when monuments and a wet road take their calls. Heaviest frame measured in Paris at `high`, 25 December 2026: 63,613 for « today », 1,387 under the limit; 63,972 for « cyberpunk », the heaviest of the four themes. All these numbers come from the draft run `try/ville-7-mesure` (51762384552, commit `34a186b4`), which has the `city.ts` of this version and two test files that only print them. The race draws kerbs, arrows, pads, ramps and the gantry 5 cm over that road (`road3d.ts`), then
the machines and what lies on the road: 35,000, 20,000 and 15,000 triangles, 15 calls. A line has bends of 20 m of radius at least, both ways, and no more than 300 m without one. The road is exactly the published one of the place, with nothing made round here (`published` in `track.ts`, held to the centimetre by `track.test.ts`): once a race is online its road does not change, since best times and traces are kept on the devices. A theme never changes the line, a width or a grip: one time is worth the other.

**What we take, and what is ours.** The owner's favourite racers of the genre were studied for their principles. In ten lines:

1. Taken: vehicles have weight, long springs, and jumps that one waits for. 2. Taken: a wide road through one strong place at a time, so that each circuit has a name in the head.
3. Taken: rivals close together from the first bend to the last. 4. Taken: a row of boxes each fifteen seconds or so, and calm between two rows.
5. Taken: one power for each pilot, a garage, and series of races. 6. Different: the power is **earned by slides**, not by waiting. 7. Different: seven gadgets that do not resemble each other, a hit that costs
less than a second, and two seconds of peace after it. 8. Different: improvements are **won by racing**; nothing is bought, nothing runs out, a race can always be played again.
9. **Ours: real places.** The streets of a real district, at several times and in several moods; and a long jump over a crossing, where the place allows it.
10. **Recognized at first sight**: the place itself, the line of light at the tail of each kart, bodies cut like folded sheet metal, and dry absurd objects (a grand piano on the road).

**Machines.** Low, wide, open wheels on visible arms: they steer, and each one jumps on its spring. A nose like a blade, side pods, a wing, two exhausts whose flame has the colour of the boost, headlights, one line of light at the
back in the colour of the pilot: that line is how one knows who is ahead. Four bodies: *Lame*, *Frelon*, *Bulldog*, *Comète*.

**Pilots.** Seen from the back, told apart by one outline, in helmet or goggles, small eyes or none. **Nox**, a lynx, ears through the helmet; **Vesper**, sixteen, full helmet and a long braid; **Bison**, horns, says nothing; **Moka**, a
raccoon with aviator goggles and a ringed tail; **Suie**, a crow with a crest, never impressed; **Rémi**, sixteen, headphones over a cap; **Croc**, a ridge of spikes and too many teeth.

**Powers**, one for each pilot, on the button of the gadget when the hands are empty: Nox goes through everything, Vesper's slides charge twice as fast, Bison throws aside whom he touches, Moka takes the gadget of the one ahead, Suie takes
off over the pack, Rémi's bass makes the near ones wobble, Croc is pulled to the one he bites.

**Gadgets.** Dry, not cute: a spare tyre, a mattress, an extinguisher, a black umbrella, a boxing glove on a folding arm, a shaken can, and a grand piano for who is last.

**Titles proposed**: *Gomme brûlée* (Burnt Rubber), *Tête-à-queue* (Spin-Out), *Nuit blanche* (Up All Night). The first one is preferred: it says speed, it is dry, and it makes one smile.
