# Brinquebale!

**Superseded by [KART_DIRECTION.md](KART_DIRECTION.md)**, which keeps this world and turns the loop into a descent. Kept for its measures and its ideas for later versions.

Design of the racing game that replaces `src/games/course/`. The three key frames are in [kart-frames.html](kart-frames.html).

How to read the numbers. **(m)** is measured by a simulation written for this document: 510 lines of physics, fixed step of 1/60 s, computer thumbs that make one gesture at a
time, late and imprecise. **(e)** is an estimate. Nobody has played this game yet: every sentence about fun is a bet, and section 11 says how to lose it cheaply.

The world has one rule, and every idea below comes from it:

> *Tout ce qu'on porte peut tomber. Tout ce qui tombe fait quelque chose.*
> Everything you carry can fall. Everything that falls does something.

## 1. What is wrong today

The worst first. Files are in `src/games/course/`.

1. **Nothing the player does is needed.** The default level drives alone: `help: 1` (`rules.ts:53`, `assisted`, `rules.ts:249-259`). Our own test finishes a race with random taps
   (`play.e2e.ts:13`). A game that plays itself has no reason to be played.
2. **The tricks have no body.** Square wheels and brass band pick a victim in a list and set a timer (`rules.ts:200-210`, `233-241`). Nothing travels, so nothing can be seen coming,
   dodged, sent back or missed. This is the "ultra nul" of the owner in one line of code.
3. **Contact is not physics.** `separate` (`rules.ts:333-353`) moves two karts apart until they stop overlapping. No momentum, no weight, no change of speed: a crash feels like two
   stickers that slide on each other.
4. **The world is flat.** The track is x and z only (`track.ts`, `tracks.ts`). No slope, no ramp, no fall. The "hop" is a timer of 0.9 s (`rules.ts:22`) and the kart is only drawn higher.
5. **The camera hides the game.** At 8.6 m, 23° and 58° (`view3d.ts:24`), our kart covers about 36 % of the width and hides the road it must read; a neighbour covers a third of the screen.
6. **The characters show their backs.** They are still stacks of balls (`view3d.ts:305-415`), without face during the race, without suspension, tilt or reaction. Nobody can be loved from behind.
7. **Five drivers, one car.** `PilotId` changes the picture and nothing else (`createRace`, `rules.ts:157-182`). The choice before the race is a colour.
8. **The colours are washed with the page.** Ground, road and sky are mixed with the background of the site, from 12 to 76 % (`palette.ts:53-58`). "Peps" cannot survive that.
9. **Between two lanterns, nothing.** Four rows a lap (`tracks.ts:29`), five bonuses drawn by chance (`rules.ts:185-190`), and a hidden elastic that slows whoever wins (`rules.ts:303-305`).
   Three laps of the same empty loop, one mode, no story, no sound at all in the repository.
10. **The thumb hides behind buttons.** Four pads take 80 of the 528 units of height (`layout.ts:3-10`), slide is a button and not a gesture, and the picture sits in a box in the page.

What to keep: steering that never sends anyone the wrong way, a race under three minutes, the seeded random generator, the exact tests of the rules.

## 2. The promise

> **Pull, let go, and watch the whole street fall down in rhythm: a race of furniture on wheels where the pile on your roof is your bag, your weapon and your problem.**

One verb for the whole game, *tire et lâche*: the start, the slide, the elastic hook and the elastic that ties two players are the same gesture.

The first thirty seconds, from the tap on "Jouer". No menu before the first race: the car is lent, the choice comes after.

| s | Sees | Does | Feels |
| --- | --- | --- | --- |
| 0 | Key frame 1. Five cars pulled back in one giant elastic, facing us. The bowl of Flaque slops. Behind, something huge under a patched cloth | nothing | "who are these people?" |
| 1 | The camera flies over the grid and lands behind our bathtub. A white ring breathes under the thumb: *Tire…* | puts the thumb down and pulls | the band groans lower and lower |
| 3 | "2", "1". The towers lean backwards. Norbert's hat falls off and he puts it back | holds | tension; the phone is a slingshot |
| 4 | The band is thin and white. *… et lâche!* | lets go | release: 8 to 16 m/s at once, 80 to 85 m in four seconds (m) |
| 5 | The street tips down. Wind lines, bunting that whips past | thumb rests: the car holds a gentle road by itself | speed without fear |
| 7 | A stall with three objects on three lanes: umbrella, mattress, cheese. A shopkeeper holds them out | pulls left: cheese | it *clonks* onto the roof and wobbles |
| 9 | First bend, chevrons on the wall. The road paints a wide lemon arc | pulls far | the car bites, slides, sings one note, then a second |
| 11 | Two dots of three are lit | lets go | kick, a chord, the nose snaps straight |
| 13 | Norbert is 10 m ahead, a line of white dots from our roof to his back | taps | the cheese rolls out, curves, *PATATRAS*: three mice, one coat, one hat, four directions |
| 15 | The armchair spins empty. The mice run after it, jump in, salute | laughs, we hope | "it was three mice!" |
| 17 | A plank on trestles | nothing, or flicks up in the air | two metres high; a flick makes a somersault and a boost |
| 20 | Brindille, in front, drives into a sheet hung across the street and drags it like a veil | follows behind her | the first one opens the way; the slipstream pulls us |
| 23 | An alarm clock lands on our roof: *3… 2…* | flicks up at zero | it rings, everybody hops except us |
| 26 | Bakery bend. Foam in the middle, a cheese rolling back down | goes outside | saved by reading the road |
| 30 | The *Rue Qui Penche*, steep, the sea at the bottom. Everything that fell so far rolls next to us | | "again" |

## 3. The handling

### One thumb, five gestures

The thumb lands anywhere on the lower two thirds. There is no button.

| Gesture | Effect | Why it is safe to learn |
| --- | --- | --- |
| Pull to a side, up to 55 % of the course (about 34 px) | steer | the car keeps to a gentle road when the thumb is up |
| Pull further, 0.07 s | **slide**; the notches fill | the arc on the road shows where it goes |
| Let go, or cross to the other side | the nose snaps straight, boost | the same release as the start |
| Tap, under 0.15 s and 10 px | throw what is on top of the tower | the top object is the next one: no inventory |
| Flick up, over 40 px in 0.15 s | hop on the ground, stunt in the air, shake off a hit | always the same meaning: "up!" |

Keyboard: arrows steer, `Space` held slides, up arrow hops, `Enter` throws. Both ways of playing give the same three values to the rules: pull, flick, tap.

*Nearest known games: Thumb Drift and Sling Drift also steer with one finger. There, the slide is the whole game; here the same finger also throws, jumps and starts, and what is on the roof answers
to each of these gestures.*

### The numbers

Gravity 20 m/s². Road 12 m wide plus 1.5 m of verge on each side, where the top speed is 72 %.

| Car | Weight kg | Top m/s | 0 to 90 % s | Radius, grip m | Radius, slide m | Notches s | Hop s, m | Tower | What the hand feels |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Le Cageot | 120 | 21.2 | 1.30 | 22.1 | 14.1 | 0.41, 0.86, 1.45 | 0.63, 1.03 | 2 | nervous, everybody pushes it |
| Le Cygne | 135 | 22.7 | 1.52 | 24.1 | 15.1 | 0.45, 0.95, 1.60 | 0.65, 0.91 | 2 | glides: falls at 70 % of the weight |
| Le Fauteuil | 165 | 21.1 | 1.43 | 20.1 | 12.6 | 0.47, 1.00, 1.68 | 0.55, 0.79 | 3 | turns on a plate |
| La Cocotte | 180 | 22.6 | 1.67 | 25.1 | 15.6 | 0.33, 0.70, 1.19 | 0.57, 0.82 | 2 | pressure rises fast: short slides pay |
| Le Tourne-Disque | 190 | 21.95 | 1.58 | 24.1 | 14.6 | 0.41, 0.86, 1.45 | 0.53, 0.74 | 3 | the reference |
| Le Lit | 215 | 23.4 | 1.83 | 27.1 | 16.1 | 0.45, 0.95, 1.60 | 0.73, 1.38 | 3 | springs: jumps over what others dodge |
| La Fusée | 240 | 26.15 | 2.42 | 30.1 | 18.1 | 0.50, 1.06, 1.78 | 0.53, 0.71 | 2 | a train on straights, a cupboard in bends |
| Le Buffet | 290 | 24.25 | 2.25 | 27.1 | 16.1 | 0.47, 1.00, 1.68 | 0.50, 0.63 | 5 | carries a house |
| La Baignoire | 330 | 25.1 | 2.50 | 28.1 | 16.6 | 0.47, 1.00, 1.68 | 0.48, 0.58 | 3 | nobody pushes it |

All measured. Balance: 252 races, every field of five cars out of nine twice, equal drivers. The mean place runs from 2.84 to 3.15, where 3 is perfect and the error is about 0.12.

- **Slide.** Side grip falls from 10 to 3.4 per second, the car points 20 to 24° inside its path and keeps 91 to 100 % of its top speed (97 % for the reference) (m). In a 90° bend, slide against careful grip:
  +2.2 m at a radius of 16 m, +3.7 m at 19 and 24 m, nothing at 32 m (m). Against a thumb that does nothing: 20 to 26 m and one wall.
- **Boost.** 0.60, 1.05 or 1.60 s, a kick of 2.2, 3.4 or 4.6 m/s, top speed x1.27. Three seconds later: +4.4, +7.5, +11.1 m; highest speed 27.9 m/s for the reference (m).
- **Jump.** The test ramp: 0.9 s in the air, 2.0 m high, 19 m long; the Fusée 25 m (m). A stunt that is finished on landing gives a boost; one that is not gives a sit-down.
- **Landing.** The faster the fall, the more the tower swings; the wheels spread, the dust goes round, the camera drops 12 cm and comes back in 0.2 s.
- **Collision.** Momentum of two discs, bounce 0.3. Pushed at 4 m/s from the side, the Cageot moves 0.65 m when the Baignoire does it, the Baignoire 0.23 m when the Cageot does it (m).
- **Walls** are awnings, bales and hedges: they give back. At 10, 25 and 45° they cost 4.8, 6.9 and 8.1 m (m), never a stop.
- **Slopes.** Reference car: 24.2 m/s at -9 %, 21.9 on the flat, 19.9 at +8 % (m).
- **A hit.** No control for 0.4 to 1.1 s according to the change of speed, then 1.5 s of safety. A flick cuts what remains to 45 %. For the reference car with an empty roof, a cheese from behind costs 9.4 m without answer
  and 1.0 m with a flick (m).

| Level | Speed | Thumb up | Tower holds | Measured |
| --- | --- | --- | --- | --- |
| Tranquille | x0.78 | the car takes every bend | x1.6 | a child who never touches the glass finishes in 110 s, 4.9th of 5, the whole field within 11 s |
| Normal | x1 | it takes gentle bends | x1 | against four regular thumbs: novice 4.8th, regular 2.6th, expert 2.0nd |
| Fou | x1.18 | it helps a little | x0.95 | expert against experts: 2.8th |

There is no hidden elastic. Those behind come back by three things that can be seen: the slipstream (3 to 13 m behind, +9 %, and a small boost on leaving it), the sheets across the street, which cost the
first car 14 %, the second 5 % and the others nothing, and the stalls (section 5). Result: 3.8 changes of leader a race, last car home 6.8 s after the first (m, 252 races).

### Something to do every three seconds

Eight races per kind of thumb on the 545 m lap. A gesture counts when it changes the race: lane, dodge, slide, release, throw, hop, stunt, shake off.

| Thumb | Gestures a race | Half of the gaps under | 90 % under | Longest | Race time beyond 3 s after a gesture |
| --- | --- | --- | --- | --- | --- |
| Novice | 60 | 0.97 s | 3.33 s | 14.1 s | 14.3 % |
| Regular | 89 | 0.72 s | 1.98 s | 6.4 s | 4.3 % |
| Expert | 93 | 0.78 s | 1.52 s | 3.8 s | 0.9 % |

Being busy is not enough, so a second test: at each second of five races, copy the world, take the thumb away for three seconds, and compare the positions five seconds later. It costs 3 m or more in 63 % of the
cases for the novice, 65 % for the regular thumb, 78 % for the expert; the median is 5.0, 6.8 and 9.8 m.

What this says, and does not: the target is met for regular and expert thumbs, **partial for novices**. The quiet spots are the long bend round the fountain and the climb of the sheets; each gets one more
thing to read (jets of water, a plank). Three laps alone take 98.4 s with no hand, 82.1 novice, 75.4 regular, 74.7 expert: between regular and expert the ceiling is **low**. Shortcuts, stunts in
series and the tower must raise it.

## 4. The physics that make people laugh

**The tower.** What you pick up stands on the roof, in the order you took it. It is an upside-down pendulum that the driver holds; with more things it swings slower and gives up earlier.

| Things | 1 | 2 | 3 | 5 | 8 |
| --- | --- | --- | --- | --- | --- |
| Swing, rad/s | 9.0 | 7.0 | 5.5 | 4.0 | 3.1 |
| Gives up at | 66° | 49° | 38° | 31° | 26° |
| Lost in a full slide | 0 | 0 | 0 | 0 | 1 |
| Lost in an S of two slides | 0 | 0 | 1 | 1 | 2 |

*(m)* One or two things never fall by driving. With three you choose your line. With eight you hold your breath.

What falls is not a penalty that disappears. It drops on the road behind you with its real behaviour: your lost cheese rolls down the street and hits somebody, your lost foam opens. This is why hits make chains.
Twenty races of five cars, counting a link only when a thing or a car touched by the chain touches another one, and leaving out walls and repeats: **7.1 chains a race have three links or more, 1.85 have five or
more, and 5.2 touch three cars or more** (m). The screen counts them and the music plays them.

**The tower has a weak point, found by measure.** With the first rules, throwing at once was right: a race car carried 0.7 to 1.3 things on average, so the tower was hardly seen. Drivers who keep their things finished
half a place lower (100 races). Hence the rule *le poids aide*: each thing carried, up to four, makes the notches fill 45 % faster. Then keeping and throwing are equal, 3.00 against 3.00, and keepers carry
1.9 things (m). The other tables of this document were measured without this rule: they must be measured again with it. A race tower stays small; the eight-storey one belongs to *Le Déménagement*.

*Nearest known games: stackers such as Wobbly Cargo punish the fall. Here the fall is an event for everybody else.*

**Simulated or faked.** Anything that can change a place in the race is simulated, for everybody, by the same code. All the rest is a picture.

| Simulated: the same on every phone | Faked: each phone draws its own |
| --- | --- |
| Position, speed, spin, height, slide and hits of the cars | Suspension: each wheel is a spring of 9 Hz fed by slope, turn and hits; the body squashes 12 % on landing |
| The swing of the tower and what falls from it | The swing of each object of the pile, one after the other, 60 ms apart |
| Cheese, piano, clock, wardrobe, mattress, toast: discs with a height, weight, bounce, rolling loss | Their spin, the notes of the piano, crumbs, feathers, splashes, tiles, pigeons, washing |
| Foam, caramel, wave: moving zones | Bubbles, strings of caramel, water |
| Ropes: one force on both ends | The curve of the rope |
| Sheets and stalls: who took, who opened | The cloth: 8 by 12 points |
| | **Parts on strings:** at a hit, the car bursts into 6 to 10 pieces tied by elastics, which fly 1.5 m and clack back in 0.5 s. Nothing breaks for good, nobody is hurt, and it is the signature of the game |

**The same for everybody online.** The step uses only `+ - * /` and square root, which are exact everywhere, with our own sine. The same seed and the same thumbs gave the same bits twice (m, Node 22 only; Safari and
Firefox *unverified*). So phones exchange thumbs, not worlds: pull on 7 bits, three flags. When a late thumb arrives, the phone goes back up to 8 steps and replays. The state is 299 numbers;
a step with 5 cars and 40 bodies takes 28 to 53 microseconds on this workstation, phone *unverified*. Note for the owner: [the contract](../GAME_CONTRACT.md) forbids any network call today, so playing online needs a decision.

## 5. The gadgets

**No mystery box.** Gadgets are objects of an attic sale. Seven stalls a lap each hold out three things on three lanes; you see them from 34 m, you drive through the one you want. What rivals carry is on their
roofs, in the open, and the top one is the next to be thrown. No draw, no slot machine, nothing that looks like gambling.
*Nearest known game: Mario Kart gives a hidden object by chance and by rank. Here everything is in sight, for you and for those who chase you.*

1. **La Meule** (wheel of cheese). A 45 kg disc thrown 9 m/s faster than the car; steer while you tap and it curves. It rolls downhill, tires, falls flat and becomes a bump. *Answer:* hop over it, or flick to shake off.
   *Fails:* thrown uphill, it slows, stops, thinks, and comes back. *Picture and sound:* it leaves a trail of crumbs that pigeons follow; a rumble that rises with speed, then a coin spinning to rest.
2. **Le Matelas** (mattress on springs). Dropped behind; whoever drives on it flies 2.0 m high for 0.92 s and lands without a scratch. *Answer:* a stunt in the air turns the trap into a gift. *Fails:* it lifts your rival over the
   foam and the piano. *Sound:* a spring that goes up by a fifth at each guest.
3. **La Mousse** (foam). A zone of 5 by 7 m where grip falls by nine tenths. *Answer:* go round, or cross it straight with the thumb up. *Fails:* a cheese dropped in it no longer slows down and comes out like a cannonball.
   *Picture:* everyone comes out with a beard and a hat of foam. *Sound:* everything is muffled and squeaks.
4. **Le Ventilateur** (fan). Three seconds of push; the wind goes 15 m back in a cone and pushes light and tall things most. *Answer:* a low tower, a heavy car, or leaving the cone. *Fails:* the washing of the whole street
   ends up on your own windscreen. *Sound:* an engine that sings "aaaa" with the wobble of a voice in front of a fan.
5. **L'Élastique** (hook). Caught on the car ahead, within 32 m: the same force pulls you forward and it back; past it, you are thrown. *Answer:* hop within half a second, or slide so that the other swings into the bales. *Fails:*
   hooked to the Baignoire uphill, you become its trailer. *Sound:* one string, whose note is its tension.
6. **Le Parapluie** (umbrella). Four seconds: what comes from ahead bounces off, and it slows your fall. *Answer:* the fan turns it inside out and you sit down. *Fails:* it sends the cheese back to your team-mate. *Sound:* a "flop",
   then a drum for each thing parried.
7. **Le Piano.** 260 kg on casters, let go behind you: it rolls down the slope by itself, plays the notes of the paving, and nobody pushes it. *Answer:* step aside, or bump it gently to choose the key. *Fails:* uphill, it
   follows you. *Sound:* always in the key of the music, a big chord at each hit.
8. **L'Aimant** (magnet). Takes the top object of the nearest car within 18 m, through the air. *Answer:* keep something silly on top. *Fails:* it catches an alarm clock at one second. *Picture:* spoons and hats fly along.
9. **Le Ballon.** Tied to the car ahead: lighter, slower by 14 %, half the grip in bends, longer jumps. *Answer:* two flicks burst it. *Fails:* it helps the target over the pond. *Sound:* a squeak, then "pfrrrt", the balloon flies round the street.
10. **Le Caramel.** A sticky zone; two cars that cross it one after the other are tied by a string for 1.8 s. *Answer:* jump it. *Fails:* the string pulls the last one forward. *Picture:* strings of light from wheel to wheel.
11. **Le Réveil** (alarm clock). Lands on a car, rides three seconds, rings: within 10 m everything hops, the thrower and the furniture included. *Answer:* hop on "zero". *Fails:* it bounces off an umbrella and comes home.
    *Sound:* tick on the beat, one bar of silence, DRING.
12. **La Vague** (bathtub emptied). A wave as wide as the street, down the slope, that washes foam and caramel away. *Answer:* jump it, or surf it if you go the same way. *Fails:* it cleans the trap you had set.
13. **L'Armoire** (wardrobe). Falls flat behind you: 120 kg for the first one, a ramp for all the others. *Answer:* pass beside; be second. *Fails:* you lap and hit your own. *Picture:* a moth, and somebody else's coat.
14. **Le Polochon** (bolster). A swing to both sides at 3.4 m. *Answer:* hop. *Fails:* two bolsters at once: both spin like tops. *Picture:* 200 feathers that stay on the road until the end.
15. **Les Caddies.** Six shopping trolleys hook onto you for four seconds: faster, 200 kg heavier, and a tail that whips in bends. *Answer:* stay in front of them, not beside. *Fails:* the tail overtakes you.
16. **Le Grille-pain** (toaster). *Clac:* you jump, and two slices fall behind. *Answer:* catch the slice, it is a small boost. *Fails:* under a low bridge.

**Measured strength.** Straight level street, equal top speeds, 6 s after the throw; metres for the target against the same race without the gadget.

| Gadget | User | Target, no answer | Target who answers | Shakes it off | Light car; heavy car | Seen as |
| --- | --- | --- | --- | --- | --- | --- |
| Meule | 0 | -10.1 | 0.0 | -5.1 | -11.1; -8.9 | 0.72 s without control, 1 thing lost |
| Matelas | 0 | -5.8 | +0.4 | | -5.5; -6.4 | 0.92 s in the air, 2.0 m high |
| Mousse, in a bend of 30 m | 0 | -17.0 | +2.4 | | -16.3; -18.9 | 0.98 s of ice, one wall |
| Ventilateur | +13.4 | -6.5 | -7.5 | | -9.2; -4.9 | pushed back |
| Élastique | +10.3 | -7.5 | -2.5 | | -10.9; -5.1 | 1.28 s below 85 % of its speed |
| Parapluie | saves 17.6 | | | | | the cheese goes back at 45 m/s |
| Piano | 0 | -9.0 | -0.4 | -7.8 | -12.7; -11.2 | 0.62 s without control |
| Ballon | 0 | -10.2 | +2.1 | | -10.1; -10.6 | floats |
| Caramel | 0 | -11.0 | -5.3 | | -10.1; -13.6 | stuck |
| Réveil | -3.2 | -7.9 | 0.0 | | -8.7; -8.0 | 1.3 m up, 1 thing lost |
| Vague | 0 | -6.7 | 0.0 | | -8.1; -6.0 | |
| Armoire | 0 | -11.4 | -0.4 | -7.4 | -13.4; -11.6 | then a ramp |
| Polochon | 0 | -7.8 | -0.4 | -5.3 | -8.7; -9.4 | 0.47 s without control |
| Caddies | +19.3 | -5.8 | +0.1 | -3.1 | -5.2; -8.3 | |
| Grille-pain | +6.7 with a stunt | 0 | | | | |
| Aimant | takes one thing | 0 | | | | |

Three values are wrong and known: stepping out of the fan does not help (narrow the cone by half); the parried cheese is too fast (cap at 30 m/s); the trolleys give too much (3 s instead of 4). The foam row is
the worst place to meet it, not the usual case.

**Chance by rank.** There is no draw: the stallholders bring out bigger things as cars go by. The first two find the small tier, the next two the middle one, the last the big one. Same rule for all, visible on the stall.

| Tier | Who, usually | Things, in turn | Counter of the tier |
| --- | --- | --- | --- |
| Small | 1st, 2nd | Parapluie, Matelas, Meule; later Caramel, Grille-pain | hop, stunt |
| Middle | 3rd, 4th | Mousse, Élastique, Meule; later Polochon, Aimant, Ballon, Armoire | read the road, unhook |
| Big | 5th | Ventilateur, Élastique; later Caddies, Réveil, Vague, Piano | umbrella (not the fan), step aside |

The first six are measured in this order; the "later" ones are a proposal. Drivers take 4.2 hits a race (m), one every 19 s.

## 6. Not only a race

| Mode | Rule | Why it exists |
| --- | --- | --- |
| **La Grande Brinquebale** | Three laps, five cars. First home wins, and each thing still on the roof at the line takes half a second off (e). | The pleasure of speed; the tower matters until the last metre. |
| **Le Déménagement** (key frame 3) | One lap with eight things on your roof, before the door of the new house closes at 45 s: what arrives counts, not when. What falls belongs to whoever picks it up. | Slow is a strategy, so a six-year-old beats an adult. Measured: careful driving arrives with 5.5 things in 28.6 s, expert slides with 4.1 in 26.2 s, no hand with 2. |
| **Deux à l'élastique** | Two cars, one elastic of 6 m between them; the time is that of the second one home. The one ahead pulls, the one behind steers and throws. | A parent and a small child finish *together*. Measured: with a partner who does nothing, both are home in 80.0 s instead of 98.1; with a novice, 76.4 instead of 81.0. |
| **Le Plateau** | Five cars on the tray of a waiter who is trying to stay upright: it tilts to the side where the weight is. Last one on the tray wins the round; five rounds of 40 s at most. | The arena, where weight is the subject: the Baignoire tips the tray, the Cageot hangs on. |
| **Chat perché** | One car wears the cat's ears and must touch another. You are safe on anything high, for four seconds, and then it folds under you. | The playground game every child already knows; jumps get a use. |
| **Patatrac** | A street full of furniture, one single throw: the longest chain wins. Then the film runs backwards and everything tidies itself. | Two minutes alone, no driving, the purest form of the rule of the world. |
| **Le Gobe-Tout** | All together against the giant vacuum cleaner of the Commissaire: feed it mattresses until it chokes. When it sneezes, everything it ate comes out, over the whole street. | Co-operative boss; the losers of the race are the best at it. |
| **Terrain vague** | No clock, no rank: ramps, a pond, a slide, all gadgets, and thirty things to find by curiosity. | For the four-year-old, and for the last ten minutes before dinner. It teaches every gesture. |

*Nearest known game for the pair: co-operative racers put two players in one car, one drives and one throws. Here each keeps a car, and the bond is a real spring: a good driver makes a sling of the weaker one.*
The first test of the pair says also that two novices gain nothing from it: 83.5 s tied, 81.6 apart (m).

## 7. The cast

Shapes are those of the shared 3D layer: `lathe`, `lump`, `tube`, `plate`, `ball`. Heights with the driver seated. Voices are made by code: noises, never words. "Believes" is what each one is sure the Machine is (section 8).

**Flaque**, goldfish. *Build:* glass ball of 56 cm on a brass collar, orange fish of 30 cm in it, water at 60 % that tilts against every turn, two brass arms with white gloves. *Wants* the sea, which he has seen on a biscuit tin.
*Quirk:* forgets who is winning. *Walk:* rolls his bowl, the fish running inside. *Win:* leaps from the bowl, drinks the cup, falls back in. *Loss:* the water drops to his eyes. *Voice:* bubbles in thirds. *Links:* Boulon
changes his water; adores Câline, who must never hug the bowl. *Believes:* an aquarium. *Drives* La Baignoire.

**Norbert, "un adulte"**, three mice in one coat. *Build:* coat as a `lathe` of 1 m, head of 25 cm with a moustache and a hat, a second face between two buttons. *Wants* to be allowed to stay up. *Quirk:* the middle one gives
opinions through the buttonhole. *Walk:* the top arrives before the legs. *Win:* hat in the air, a mouse under it. *Loss:* the coat sits down, the mice stand beside it. *Voice:* a low mumble, then a squeak that is told off.
*Links:* the Commissaire asks for his papers; Drapon knows and says nothing. *Believes:* an office. *Drives* Le Fauteuil.

**Brindille**, the largest driver in the smallest car. *Build:* `lump` of 78 cm and one of 60 cm, violet fur in 26 tufts, two lemon horns, knees outside. *Wants* not to disturb. *Quirk:* apologises to the furniture she breaks.
*Walk:* on tiptoe, the ground shakes. *Win:* lifts the podium with everybody on it. *Loss:* pats the winner, who sinks. *Voice:* a tuba that whispers. *Links:* carries Pompon on her head; afraid of Ampoule's clicks.
*Believes:* a hiding place. *Drives* Le Cageot.

**Mémé Boulon**, badger, mechanic. *Build:* cream head, dark stripes, round red glasses, a pink bun of 60 cm wound with a `tube`, with a spanner and a pencil in it. *Wants* to find what she sold by mistake. *Quirk:* repairs while driving,
including other people's cars. *Walk:* short steps, clinking. *Win:* pulls a cake out of the bun. *Loss:* pulls out a larger spanner. *Voice:* "tk tk tk" and a kettle. *Links:* grandmother of half the street; was once in love with
Tonton Guibolle. *Believes:* nothing, she knows, but nobody asks her. *Drives* La Cocotte.

**Câline**, cactus. *Build:* ribbed `lathe` of 1.27 m, arms already open, 44 thorns, a pink flower. *Wants* a hug. *Quirk:* everything thrown at her stays planted on her until the end. *Walk:* hops in her pot. *Win:* hugs
the cup, which leaks. *Loss:* hugs herself. *Voice:* an accordion that breathes in. *Links:* Drapon has holes thanks to her; Flaque is her penfriend. *Believes:* a hugging machine. *Drives* Le Cygne.

**Drapon**, ghost in a flowered sheet. *Build:* wavy `lathe` of 1.2 m, three colours of flowers, two red shoes. *Wants* to frighten somebody, once. *Quirk:* after a splash he must hang on a line for one second. *Walk:* the sheet
glides, the shoes run to catch up. *Win:* swells like a sail. *Loss:* folds himself in four. *Voice:* "ouh" on a saw. *Links:* went to school with the mice; is ironed by Mémé Boulon. *Believes:* a haunted castle. *Drives* Le Lit.

**Pompon**, ball of wool. *Build:* sphere of 38 cm with nine turns of yarn, enormous pupils, yellow boots. *Wants* to see everything from up high. *Quirk:* unwinds when frightened: the thread shows the road he took.
*Walk:* bounces. *Win:* becomes a scarf for all five. *Loss:* one single knot. *Voice:* a kitten through a kazoo. *Links:* lives on Brindille; the mice stole a metre of him. *Believes:* a cat. *Drives* La Fusée, too fast.

**Girouette**, weathercock. *Build:* flat `plate` of iron, 90 cm, on a spike, a tail of five feathers. *Wants* to go one way. *Quirk:* turns by herself towards the next danger: she is a warning system for whoever looks at her.
*Walk:* pivots on the spike. *Win:* spins until she is a blur. *Loss:* points at the winner. *Voice:* rusty hinge, then a perfect "cocorico". *Links:* rules over the pigeons; quarrels with the Commissaire about who sees
more. *Believes:* the wind factory. *Drives* Le Cygne.

**Tonton Guibolle**, all legs. *Build:* body of 40 cm, legs of 1.6 m as `tube`, knees above his head, tiny cap. *Wants* to dance once more. *Quirk:* brakes with his feet, smoke and sparks. *Walk:* two steps cross the street.
*Win:* splits, and cannot come back up. *Loss:* ties his legs in a bow. *Voice:* double bass. *Links:* partner of Mémé Boulon in 1974; his knees shelter Pompon from the rain. *Believes:* a dance floor. *Drives* Le Tourne-Disque.

**Ampoule**, light bulb. *Build:* glass `lathe` of 45 cm, brass screw as a collar, filament that draws her mouth. *Wants* one good idea. *Quirk:* lights up a second before each surprise of the track. *Walk:* small hops, clicking.
*Win:* warm full light. *Loss:* a tired orange. No flicker: the light always changes in more than 0.4 s. *Voice:* a glass harmonica. *Links:* Boulon's apprentice; reads to Drapon, who fears the dark. *Believes:*
a giant lamp. *Drives* La Cocotte.

**Major Frisotte**, moustache. *Build:* body of 50 cm, moustache of 1.7 m as two `tube` spirals wider than his car. *Wants* to be announced. *Quirk:* the moustache shows his mood: horizontal, vertical, in a knot. *Walk:* on parade, alone.
*Win:* the moustache plays the trumpet. *Loss:* it covers his eyes. *Voice:* brass band of one. *Links:* commands Pompon, who does not know; admires Tonton Guibolle's legs. *Believes:* a throne. *Drives* Le Buffet.

**Le Commissaire Impec**, peacock. *Build:* the only grey person of the game, upright `lathe` of 1.3 m, white gloves, a tail tied with a ribbon. *Wants* every thing in its box. *Quirk:* picks up what falls and files it.
*Walk:* on lines only. *Win:* one nod. *Loss:* one feather out of place, orange, which he hides. *Voice:* a typewriter. *Links:* sees through Norbert; Girouette is his cousin. *Believes:* that it is broken, and that it is his
fault (he is right). *Drives* La Fusée, vacuum cleaner in tow.

**First four:** Flaque, Norbert, Brindille, Mémé Boulon. Silhouettes at 40 px: a circle on a tub, a hat on a coat, a mountain on a crate, a whipped cream on a pot.

**Parts to combine**, found in the attic, always visible on the car. Three slots, two good points and one bad each (e, not simulated).

| Slot | Parts |
| --- | --- |
| Wheels | *Roulettes de fauteuil*: slide radius -6 %, top -2 %. *Roues de landau*: hop +20 %, side push +15 %. *Bobines de fil*: they leave a line that gives others a slipstream. *Boîtes de conserve*: verge costs half, noisy |
| Pusher | *Hélice de plafond*: push +8 %, tower -1. *Soufflet de forge*: third notch +0.2 s, first notch longer. *Mollets*: no pusher at all; uphill loses half as much |
| Roof | *Porte-bagages*: tower +1, swings slower. *Filet à provisions*: the first thing lost comes back. *Nid*: a pigeon throws a crumb at whoever is behind you, no effect, much pride |

## 8. The world and the scenario

**Brinquebale** is a town built on a slope, where everything has always leaned. **The story:** on the day of the great attic sale, Mémé Boulon tidies too well and sells, for a cake, the pieces of *Le Grand Machin*, the huge thing under a
patched cloth on the square. A label says: *Ne pas faire tourner à vide*, do not run empty. Nobody remembers what it is, so everybody is sure. The race decides who carries the pieces back, and who will be allowed to pull the lever.

**What is at stake** is never the end of the world: only who is right. **What changes from cup to cup:** the place, the piece won (it stays on the square and can be played with), one new family of gadgets, and one drawer of the Commissaire,
who confiscates more and more: first the bunting, then the benches, then the colours of a whole street, which come back when you win.

Told in three or four still pictures between races, clear to a child who cannot read: each picture is a scene of the game with the camera at rest, one thing that moves, and one line of text at most.

| Cup | Place | Pictures between the races |
| --- | --- | --- |
| 1. *Le Vide-Grenier* | La Rue Qui Penche | Boulon sells the crank for a cake. She eats it. She reads the label. She looks at us, crumbs on her nose. |
| 2. *Le Bouchon* | La Plage | The second piece plugs a hole in the sand. They pull it. The sea leaves. Flaque, suitcase in hand, arrives just then. |
| 3. *La Louche* | La Cuisine du Volcan | The volcano is an oven and the piece turns the caramel. Taking it out was not a good idea. |
| 4. *L'Aiguillage* | Le Dépôt des Trains | The Commissaire files the pieces, by size, on a train. The mice have a ticket each, for one adult. |
| 5. *Le Linge* | Le Ciel à Lessive | The last piece holds the washing lines of the town, and the storm likes sheets. Drapon is mistaken for one. |
| 6. *Le Grand Machin* | Le Grenier de Nuit, then the square | We find a photograph: the square, thirty years ago, and a small peacock in colours, laughing. A feather in the gears stopped it; he has cleaned the town ever since to find it. |

**The end.** The cloth falls. It is a carousel. All our cars, the bathtub, the armchair, the bed, were its seats. It does not run empty: it starts only when all twelve are on it, the grey one included. His ribbon comes undone and his tail opens
in every colour of the palette. Then it becomes the menu of the game: you choose a car by stopping the carousel.
*Nearest known games: racing cups end on a podium. Here winning everything opens a ride where nobody is first.*

| Place | One gameplay idea | Shortcut | Surprise during the race |
| --- | --- | --- | --- |
| **La Rue Qui Penche**, lap of 545 m, 13 m of height, three ramps | everything that falls rolls down to the fountain | through the bakery, if the previous car has opened both doors | lap 2: the piano movers sneeze. Lap 3: the fountain overflows and the bottom of the street becomes a pond to jump |
| **La Plage** | the tide: wet sand is fast, dry sand is slow, and the line between them moves | the back of a sleeping whale, awake one time in three, warned by her breathing | lap 3: the plug is pulled, and the sea bed becomes the road |
| **La Cuisine du Volcan** | rotating pans carry you if you brake, throw you if you slide | through the oven, when the cake is not in it | lap 2: the crêpe is tossed, with whoever is on it. It lands the other way round |
| **Le Dépôt des Trains** | the road moves: flat wagons that you change by jumping | the points: the first car to hit the lever chooses for the others | lap 3: the train leaves with the finish line |
| **Le Ciel à Lessive** | sheets are trampolines; the wind bends every jump | along the washing line, on two wheels | lap 2: rain, wet sheets give half; lap 3: rainbow, usable |
| **Le Grenier de Nuit** | light is grip: the dark floor creaks and slows you | wardrobes: enter one, come out of another, in the coat of somebody else | each lap, one wardrobe opens on another of the five places |

## 9. The look

**Shapes.** Fat, turned, soft: nothing thinner than 4 cm, every edge bevelled, walls that lean by 2 to 4°. One silhouette and at most three colours per thing. Eyes are big, white, and look where the driver wants to go: from behind,
the head turns to a rival it is about to pass, so that faces are seen during the race.

**Palette.** Never mixed with the page of the site.

| | | | |
| --- | --- | --- | --- |
| tomate `#ff4a3d` | orange `#ff8a1f` | citron `#ffd12e` | pomme `#6fd44a` |
| menthe `#14c7b0` | azur `#2e9bff` | roi `#3b4ce0` | violet `#8a4bff` |
| bonbon `#ff5fa8` | crème `#fff4dc` | pavé `#ffbf86` | encre `#2b1a4f` |

Ink replaces black everywhere: tyres, pupils, lettering. Shadows are violet, never grey. The road is always the calmest surface of the picture; what can be taken is lemon, what hurts has tomato on it. Grey belongs to the Commissaire
alone. Letters are white or lemon with a rim of ink: 15.4 and 10.6 to 1 (m).

**Materials and light.** Those of the shared direction: linear light, one soft shadow map, contact darkening, Khronos neutral curve; `enamel` for cars, `cloth`, `fur`, `brass`, a new `glass` for the bowl. One new mood, `fete`: key light from the
side 2.75, 2.42, 1.92, sky 0.50, 0.60, 0.86, saturation 1.2, haze peach from 16 m. The three frames were computed with these values.

**Camera.** 10.5 m behind, 4.6 m high, field 54° opening to 60° in a boost; it rolls 2° against the slide and looks 6 m ahead. Our car takes 26 to 29 % of the width, the whole road fits from 21 m on. In a chain
longer than three links that we started, it slides 1.5 m to the side for a second so that the result is seen; speed stays the same. **Reduced motion:** no roll, no field change, no side step, no speed lines.
No flashes: no large surface changes its brightness more than twice a second.

**Speed** is told by things: bunting whips, the driver's cheeks and hat go back, dust, two painted ribbons behind the slide, lines on the edges of the picture only.

**Screens, 360 x 640, the picture everywhere, thumb zone at the bottom.** Race: rank top left (62 x 46), the pile below it, chain counter top right, nothing in the middle. Start: the carousel, one big button. Result: the five cars stopped as they are,
towers standing or not, "Encore" 56 px high, "Changer de mode" 48 px. The pause is a tap on the rank with a 44 px target.

**Lettering.** No font to download: capitals drawn by code as thick rounded strokes on a grid 14 high, 37 glyphs in the prototype, tilted and arched one by one. Sentences use the system rounded font.

### The three key frames

1. **La grille.** Camera low in the street, 15 m in front of the line, field 47°. Two in front, Brindille whose crate disappears under her and Flaque with a wheel of cheese larger than his bowl; Norbert in the middle, upright; Boulon and Drapon behind.
   The lemon and tomato band goes round them and out by both lower corners: the picture itself is a slingshot. At the end of the street, the patched cloth and its question mark. Two pigeons on the line have not understood.
2. **La casse.** The player seen from behind, thumb to the right, two notches of three. Read from the cheese: (1) wheel, (2) armchair and three flying mice, (3) mattress, with Brindille at the top of her jump, delighted, kettle
   still in hand, (4) the alarm clock that she woke, (5) the piano that it made jump. The dotted line is drawn by the game for one second after a chain. The camera is about 3 m nearer than in play.
3. **Le Déménagement.** End of the day. The height of the portrait is the subject: eight things, among them a clock, a bird in its cage and a globe, with Pompon under his parasol on top, all of it leaning out of the bend. Norbert looks up. The bubble says "Tout va bien." Under the wheels, the needle of the tower
   is in the red. On the right the magnet of Drapon already has the lamp.

These frames come from a small renderer written for this document, with the light model and the shapes of the shared 3D layer. They hold 109,000 to 213,000 triangles: **above** the shared budget of 60,000, 100,000 at most.
The game must simplify houses, flowers and distant cars to get there (section 11).

## 10. Music and sound

**La casse joue juste: every crash is in tune.** The engine of the music gives the current chord; each hit takes one of its notes and falls on the next sixteenth, 57 ms away on average at 132 beats a minute. A single hit is a wood block. A chain of
five is a drum fill that ends on the first beat. The picture never waits: only the ring of the sound is moved, the dry click is immediate.
*Nearest known games: rhythm games ask the player to follow the music. Here the music follows the accidents.*

- **The band is the race.** Each car is an instrument: bathtub trombone, armchair accordion, crate banjo, pressure cooker whistle and shakers, bed saw, dresser double bass. The nearer a rival, the louder its line: you hear who comes from behind, and
  from which side.
- **Tempo:** 132 in the race, 148 on the last lap; *Le Déménagement* is a waltz on tiptoe whose third beat waits for the tower; the menu is the barrel organ of the carousel, with one more voice for each piece found.
- **The slide sings.** One note that rises a third at each notch; letting go resolves it. A player can boost with closed eyes.
- **All made by code:** WebAudio, oscillators and noise, no file to download, nothing to license. Off until the first touch, one button for music and one for noises, remembered. Everything the sound says is also seen.

## 11. The plan

**First version: one place, four drivers, six gadgets, two modes.** La Rue Qui Penche; Flaque, Norbert, Brindille, Mémé Boulon with their four cars; Meule, Matelas, Mousse, Élastique, Parapluie, Ventilateur, and the piano as the surprise of the
town; the race and *Le Déménagement*. The story is cup 1: four pictures.

The order puts the riskiest question first, and each step ends with something that can stop the work.

| | Build | Go on only if |
| --- | --- | --- |
| 1 | The thumb. Grey boxes, one bend, one ramp, the physics of the prototype with *le poids aide* | on real phones, fewer than 1 gesture in 10 is misread (slide for steer, tap for flick) |
| 2 | The street with its height, the tower, cheese and mattress, hits with parts on strings | people laugh at boxes |
| 3 | Four rivals, stalls, the six gadgets, the piano | the values of sections 3 to 5 come out again |
| 4 | The four drivers, their cars, faces, reactions; mood `fete` | 60 frames a second on a mid-range phone; each driver is named at 40 px |
| 5 | Sound: slide, hits in tune, the band | a listener hears that somebody is behind |
| 6 | Start grid, results, *Le Déménagement*, the four pictures, the first thirty seconds | the test below |

Then, by pleasure per price: *Deux à l'élastique*, *Terrain vague*, La Plage with four drivers, *Patatrac*, and only then online.

**Engine work asked for.** Sizes are estimates, except the physics.

| Work | Price | Without it |
| --- | --- | --- |
| Deterministic physics, `rules/` of the game | 510 lines, 9.2 KB compressed before minification (m); under 0.06 ms a step here (m) | no game |
| Road as a ribbon with height, kerbs, slopes | 200 lines, 6,000 triangles | flat, as today |
| Picture on the whole screen, one gesture area | 80 lines in the shell, and a decision on the page around the game | the game stays a stamp |
| Shared light, shadows, materials, haze | already planned; plus `glass` and the mood `fete`, 40 lines | pale |
| Moving parts of a model: springs, look-at, squash | 150 lines | statues |
| Particles: dust, bubbles, crumbs, water, 300 at most | 150 lines, one draw call, 0.5 ms | dry |
| Detail by distance: three sizes of house, driver and car | 120 lines, more modelling | half the frame rate |
| WebAudio: clock, chords, eight voices | 400 lines, 6 KB | half of the laughs |
| Two fingers, for two on one phone | 60 lines in `core` | the elastic pair needs two phones, so online |
| Online: signalling, thumbs, replay | 700 lines, a server, a change of the contract | alone, or two on one phone |

Budget of the first version (e): 45 KB of compressed code with models made by code, 60,000 triangles, 60 draw calls.

**Is it fun? A test with real people.** Eight children from 5 to 12 and four adults, on their own phones, ten minutes each, no explanation, one observer who writes. Nothing is sent by the game: the counts are read on a hidden screen of the phone.

| Measure | Good | Stop and think |
| --- | --- | --- |
| Time to the first slide with a boost | under 40 s for 9 of 12 | over 90 s |
| Gestures misread | under 10 % | over 20 % |
| Laughs or shouts per race | 3 or more | under 1 |
| Asks for another race without being asked | 8 of 12 | under 5 |
| Longest time without a gesture | under 5 s on lap 2 | over 10 s |
| Things carried, on average | 1.5 or more | under 1: the tower is not alive |

Questions, in this order: *Tell me what happened.* (Do they tell a story or a rank?) *Who do you want to be next time, and why?* *What made you lose, and what will you do?* (If the answer is "luck", the gadget is badly shown.) *Draw one of them.*
The drawing says whether the silhouettes work.

## 12. The three boldest ideas, and what to cut

1. **What you carry is alive.** Bag, weapon, weight and weak point are one visible, wobbling pile, and whatever falls from it acts on the others.
2. **Two cars on one elastic.** A small child who cannot drive yet crosses the line with a parent, by physics and not by pity: 18 s earlier than alone (m).
3. **The crash plays in tune.** Chains of accidents become the drum fills of the music.

**Risks, the worst first.** (a) One thumb carries five gestures: nobody has tried it on glass, and if slide and steer are confused all the rest falls. (b) The tower is small in a race, even with its rule. (c) A chain is short to read
on 360 px. (d) A low ceiling for experts. (e) Triangles.

**Cut first, in this order:** online play; landscape; the last three places; the parts to combine; the four gadgets that need their own rule (Aimant, Ballon, Caramel, Caddies); the pictures of cups 2 to 5.
**Never cut:** the start in the elastic, the tower, the parts on strings, the faces.

## Method and limits

- The simulation is not committed (scratch). Same rules for all: only the thumbs differ. *Novice* reacts in 0.42 s with 22 % of error, *regular* 0.28 s and 10 %, *expert* 0.20 s and 4 %. These thumbs are models: they are never bored and never laugh.
- Races on La Rue Qui Penche: balance 252, chains 20, three seconds 24, pair 24, house move 40 laps. Gadget values come from one throw in one situation: they compare gadgets, they do not foresee a race.
- Races use the first six gadgets only. The other ten are measured one by one; the parts to combine, *Le Plateau*, *Chat perché*, *Patatrac* and *Le Gobe-Tout* are not simulated.
- The key frames were looked at as pictures, each with its letters, at 360 and 720 px wide. The page around them was not opened in a browser: *unverified*.
- Prior art: names of known games appear only to say how we differ; the smaller ones are known from search results, no page was opened. "Brinquebale" gave no game in one web search; trademarks are *unverified*.
