# Dégringolade !

The direction of the racing game that replaces `src/games/course/`. Two leads worked apart: *Brinquebale !* ([KART.md](KART.md)) and *Tintamarre !*. This document chooses, and is the one to build
from. The build plan is in [KART_PLAN.md](KART_PLAN.md), the page for the owner, in French, in [KART_SCENARIO_FR.md](KART_SCENARIO_FR.md).

How to read the numbers. **(m)** is measured by the reference model in [kart/model](kart/model): 420 lines of rules, fixed step of 1/60 s, seeded, driven by scripted thumbs. `node
docs/design/kart/model/measure.mjs` prints those of sections 4, 6, 10 and 11 again in twenty seconds; those on Tintamarre and on a notch at 48 px come from the same model with two or three constants changed.
**(e)** is an estimate. No person has played this yet: every sentence about fun is a bet, and the plan says how to lose
it cheaply.

## 1. The promise

> **Dévale une ville en pente avec tout ce qui en tombe à tes trousses.**
> Race down a town that leans, with everything that falls from it on your heels.

One minute, one way, down. No laps, no climb, no flat. What falls behind you catches up with you; what you throw ahead runs ahead. The slope is the engine of the cars, of the gadgets and of the jokes.

**The story in three lines.** The town at the top of the hill moves house, today, all of it. The boat waits in the harbour. Nobody has a lorry, so a bathtub, an armchair, a crate and a pressure cooker
have been put on wheels; and somebody has left the piano on the landing without a brake.

## 2. Tintamarre, criticised

It is a rich document, and its best idea is right: a gadget must be a thing bolted on the car, with a spring, that rivals can see. The rest does not hold together.

1. **Its handling cannot exist.** At top speed (29 m/s) its middle car turns at 1.85 × 0.78 = 1.44 rad/s: a circle of 20 m, which needs 42 m/s² of side force. The next line of the same table gives a
   grip of 14 m/s²: a circle of 60 m, on a road 8.4 m wide with hairpins. One of the two lines is wrong, and the document does not know which: nothing was simulated.
2. **Its road is narrower than a child's delay.** At 24 m/s, 0.4 s is 9.6 m: more than the width of the road before the thumb has even begun to answer. With its width, its grip and our thumbs on our
   street, the child of six hits the side every 4.8 s, the careful adult every 7.6 s (m). A bumper that saves you every five seconds is not a help, it is a rail that hurts.
3. **Its camera repeats the fault it denounces.** It blames 8.6 m for rivals who fill the lens, then puts its own at 5.8 m. On our canvas of 336 × 494, a field of 62° upright is 44.5° across: 4.7 m of
   world at the car, which therefore takes a third of the picture. The road is wider than the picture until 4.5 m in front of the bumper. The rivals are then made transparent: the cure of a cause that
   it created.
4. **The two gestures of the thumb are 6 px apart.** Full steering is at 42 px, the slide at 48. Our average thumb then starts 1.1 slides per descent that it did not want; with a gap of 14 px and a
   short hold, 0.04 to 0.13 (m). Then a flick up fires and a flick down brakes, with the very thumb that steers: to fire in a slide is to leave the slide.
5. **"No mystery box" is a mystery box.** You break a paper animal and a table draws one of 16 gadgets by your place in the race. The document prints the percentages. What a child sees is chance.
6. **Nothing holds the cast together.** A squirrel who cooks, an octopus captain, a robot, a magpie, a kettle train: each could be in any game. No rule says why they are on the same road, so no joke
   can grow from it. The gadgets have the same illness: soap bubble, gong, rocket, magnet, pigeon.
7. **Its quantity hides the absence of a first evening.** 16 gadgets, 6 places, 6 modes, 128 pairs, a story in chapters, about 14 days of engine work by its own prices, before one bend is proved to be
   pleasant. The first 30 seconds already use nine different mechanisms.
8. **It closes the door it wants to open.** Rollback between browsers over a peer connection is not our decision (one server, WebSocket), and a pigeon that swaps two places cannot be predicted by the
   phone that is behind.

Brinquebale has the better world but three faults of the same size, that Neon's critique and its own measures show: five gestures on one thumb, a tower that hides the road (and carries 1 thing on
average), and **0.7 s** between a regular player and an expert over three laps. Its own traces also show where it goes to sleep: the climb and the long flat bend.

## 3. The choice

**Brinquebale is the game. It becomes a descent.** Its rule is kept word for word, *everything you carry can fall, everything that falls does something*, because it is the only one of the two worlds
where the physics is the joke. But a loop fights that rule: half of a loop goes up or stays flat, and there nothing rolls. Take the loop away and the same rule works during the whole minute, for the
cars, the gadgets and the audience.

| Kept | From | Because it makes the promise stronger |
| --- | --- | --- |
| Everything carried can fall, everything that falls acts | Brinquebale | it is the promise |
| Flaque, Norbert, Brindille, Mémé Boulon; furniture on wheels | Brinquebale | silhouettes read at 40 px, one shared reason to be there: moving day |
| Three things shown on three lanes, no draw | Brinquebale | one sees, one chooses, at 24 m/s; no chance to explain |
| The giant elastic of the start; *tire et lâche* | Brinquebale | the first gesture is already the slide: pull, let go, fly |
| Le Déménagement | both (each found it alone) | the same street played the other way round: slow wins |
| The mitt on a folding arm, screwed on the bonnet | Tintamarre | the only gadget that pushes; the recoil is physics that a child tells afterwards |
| Crates that burst into rolling melons | Tintamarre | on a slope, one crate is an event for the whole field |
| Water, chrome, awnings, a harbour in the sun | Tintamarre | a sea at the end of the street is a goal that one sees from the first second |
| A golden moment to let go, low load, big button, no text in the middle | Neon's critique | a ceiling for the expert, a clear screen for the child |

| Refused | From | Because |
| --- | --- | --- |
| Laps, climbs, places that change at lap 2 | both | nothing rolls uphill; the street is long enough to change by itself |
| The tower on the roof in the race; "weight helps the slide" | Brinquebale | hides the road; an invented rule that nobody would guess |
| Flick, tap, hop on the ground, brake | both | the driving thumb keeps three gestures |
| Dotted lines, numbers and big words in the middle of the picture; the camera that steps aside | Brinquebale | they hide what one must read |
| Random gadget by rank, place-swapping, invisible slowing of the leader | Tintamarre, present game | chance and cheating, even when kind |
| 16 gadgets, parts to combine, six cups, chapters | both | five things that act on each other are worth more than sixteen that act alone |
| Cars made transparent, low camera, speed lines | Tintamarre | solved by the camera (section 8) |
| Two cars tied by an elastic, in version 1 | Brinquebale | two beginners tied gain nothing (its own measure); it comes back online, where each has a screen |

**What neither had: eyes in the back.** In a chase the player sees four backs, and the danger comes from behind, where he cannot look. So each driver keeps a pair of eyes turned towards us: the goldfish
swims round and stares through the glass, a mouse peeps out of the back of the coat, the huge violet lady holds a round mirror, a chick lives in grandmother's bun. **These eyes are the warning of the
game.** They widen, and they look at the side from which something comes. The one thing a child looks at, a face, is also the one thing he must read. No arrow, no mirror in a corner, no text.

## 4. The handling

### Three gestures and one button

| | Gesture | Effect |
| --- | --- | --- |
| Driving thumb, anywhere in the lower two thirds | **pull** to a side, 0 to 42 px | the car goes that way: the thumb shows a direction across the street (30° at most), not an angle of the wheel |
| | **pull past the notch**, 56 px for 0.05 s (small click, the ring turns lemon) | slide: the nose bites 11° into the bend. In the air: one pirouette |
| | **let go** (or come back under 20 px) | the nose snaps back into the street, and the car is kicked by what the slide has charged |
| Big round button, 76 px, bottom right (bottom left for left-handers) | tap | uses the thing on the rack. The button shows a picture of that thing; without a thing it is the horn |

The anchor follows the thumb beyond 64 px, so a change of side never crosses a dead zone. A slide by mistake costs nothing that can be measured (m). Keyboard: arrows steer, `Space` held slides, `Enter` uses. There is no
brake: at the end of its grip the car slows by itself (up to 27 %), so a bend is never lost, only slower.

### The numbers

| | Value | Why |
| --- | --- | --- |
| Speed in a straight / in a hairpin on the wheels / in a golden kick | 24 to 26 / 16 to 19 / 30 to 33 m/s (m) | 24 m/s crosses the picture in the time a child understands; the kick must be seen |
| Road | 11 m and 1 m of verge, hay and awnings as sides | a child's delay is 9.6 m along the street, never across it |
| Street | 1,461 m, 136 m down, slope 3 to 15 %, 12 bends of 18 to 42 m | one minute; a bend every five seconds |
| Side hold, wheels / slide / in a kick | 16 to 17 / 38 to 42 / ×1.4 m/s² | the faster, the wider; but a prize never throws the winner into the hay |
| Gravity | 20 m/s² | twice the real one: jumps that snap (a mattress: 1.8 m up, 0.85 s in the air) (m) |
| Slide charge: small / **golden** / tired | 0.35 to 0.78 s / **0.78 to 1.04 s** / later | +0.8 m/s 0.35 s / **+5.5 m/s 1.9 s** / +1 m/s 0.4 s. Late is never punished, only less |
| The flame | each golden kick in a row adds 7 % of top speed, three at most; hay or a hit puts it out | what an expert protects, and what the others see behind his car |
| Pirouette | one turn in 0.46 s; landed: +2.4 m/s; not finished: sits down, −28 % | a mattress in your way becomes a prize |
| Slipstream | 0.8 s within 13 m behind a car, or behind the piano | +0.8 m/s |
| Sides | give back 35 % of the speed across, take 12 to 42 % along, turn the nose towards the street | no car is ever stuck |

| Level | Speed | The wheels take by themselves | |
| --- | --- | --- | --- |
| Tranquille | ×0.84 | 65 % of the bend | nobody is asked to slide |
| Normal | ×1 | 45 % | the thumb decides |
| Fou | ×1.14 | 30 % | opened by a win in Normal |

The same help for everybody in the race, because the level belongs to the race: this is what a server needs. The computer never has a faster or slower car. It changes its **thumb**: more careful when it
leads the player by 30 m, sharper when it trails by 30 m.

### The thumbs that measured it

| Thumb | Sees late by | Misses by | Slides | Lets go |
| --- | --- | --- | --- | --- |
| Child of six | 0.40 s | 12 px, three positions of the thumb only | one bend in three | anywhere, ±0.35 s |
| Careful | 0.30 s | 5 px | never | |
| Average | 0.28 s | 6 px | four bends in five | ±0.24 s |
| Expert | 0.20 s | 2.5 px | all, twice in a hairpin | ±0.05 s |

One car alone, 24 descents (m):

| | No hand | Child | Careful | Average | Expert |
| --- | --- | --- | --- | --- | --- |
| Tranquille | 85.6 s | **76.2 s** | 76.0 s | | |
| Normal | 79.2 s | | 68.9 s | **59.9 s** | **55.9 s** |
| Golden slides / hay, Normal | 0 / 5.3 | | 0 / 2.6 | 2.5 / 1.3 | 12.2 / 4.0 |

Races of four with all the things, 40 per line (m):

| The player is | Level | Time | 1st / 2nd / 3rd / 4th | The lead changes | Somebody within 25 m |
| --- | --- | --- | --- | --- | --- |
| a child of six | Tranquille | 77.9 s | **35** / 18 / 23 / 25 % | 4.7 times | 85 % of the time |
| no hand | Tranquille | 86.5 s | 0 / 0 / 0 / 100 % | 5.0 | 36 % |
| careful | Normal | 71.7 s | 0 / 0 / 53 / 48 % | 3.6 | 86 % |
| average | Normal | 62.7 s | **45** / 28 / 28 / 0 % | 4.1 | 82 % |
| expert | Normal | 56.9 s | **90** / 8 / 3 / 0 % | 2.6 | 44 % |
| expert | Fou | 53.7 s | 45 / 45 / 10 / 0 % | 2.6 | 70 % |

What they say:

- **Average to expert: 4.0 s alone, 5.8 s in a race, on one minute**: 100 to 145 m of street. Careful to expert: 13 to 15 s. Brinquebale had 0.7 s on 75. The aim was 6 to 8 s alone: `partial`. The
  missing part is in the golden window; the plan keeps it as the first thing to tune with real thumbs.
- A child of six wins one race in three and is last one time in four, by himself: with no hand on the screen he is always last. That is the difference with the present game.
- A careful adult never wins in Normal. The game therefore proposes *Tranquille* after two last places; it never changes the level by itself.
- The four cars are within 1.2 s of each other for an average thumb, 0.8 s for an expert: the choice is a taste, not a calculation.

## 5. The first thirty seconds

Times of the average thumb on the real street (m), after a start of about four seconds. In the very first descent only, the three lanes of the first stall show the same cheese: nobody misses the lesson.

| s | Sees | Does | Feels |
| --- | --- | --- | --- |
| −4 | Four backs, four pairs of eyes, one elastic across the street. Beyond, the whole town falls down to a blue sea and a small red boat. A thumb print: *Tire…* | puts the thumb down | "they look at me" |
| −2 | The band stretches towards us, the wheels creak, the goldfish is flat against the glass | pulls down | tension in the whole picture |
| 0 | The band becomes thin and white for a third of a second: *…et lâche !* | lets go | release at that moment: 16 m/s at once; else 12; nobody at the thumb after four seconds: the band lets go by itself |
| 0 to 2.6 | *Place du Haut*. The street tips over, the hats fly back | rests the thumb | speed without fear |
| 3 | The first stall: a cheese held out on each lane | goes to one | *clonk*, it sits behind the seat; the big button now shows a cheese and breathes |
| 5.2 | *Le Coude du tailleur*: chevrons on the hay, a lemon arc painted on the road | pulls past the notch | the nose bites; one note rises |
| 6 | The ring and the two back wheels turn gold | lets go | *TCHAC*, thrown out of the bend; the flame is lit |
| 6.5 | *Les Marches*, Norbert 12 m ahead, in the middle | taps the big button | the cheese leaves faster than us, three mice jump three ways, the armchair turns round once |
| 7.5 | The second stall: cheese, umbrella, foam | chooses, for the first time | "I saw what I took" |
| 8.4 | First hairpin, wide; the sea crosses the picture from left to right | slides, longer | the bend is a playground |
| 11.5 | Between the two hairpins, Brindille lets a mattress go; it slides down towards us | goes round, or on it on purpose | "one may *want* the traps" |
| 13.5 | Second hairpin; the fish swims round: its eyes grow, on the right | goes left | a cheese passes on the right where we were: "he warned me!" |
| 15.4 | *Rue du Marché*, 170 m of straight at 11 %: awnings, a stall, crates; one bursts, three melons roll **with** us | throws, dodges | all of it together, now that each part is known; the street is in the race too |
| 18 | Two metres up over the market, the harbour in front | pushes past the notch | one pirouette, a kick at the landing |
| 23 to 30 | The covered market, then the bakery bends, left, right, left, close together | three slides in a row | the flame grows to three |
| 33 | The landing. A man in overalls has let go of a rope. The eyes become enormous | looks at the eyes | **the piano**. It goes past everybody, playing, in the steepest street of the town |

And the end, at 57 s: planks that clatter, the pier, no brake: every car flies off the end into the water beside the boat. *PLOUF*. The order of the splashes is the podium; the four float, dripping, and
turn round to look at us for the first time. *Encore !* is under the thumb.

## 6. The things

What makes a gadget good here: it is a body with a weight, it obeys the slope, it acts on the other bodies, it can be seen coming, it can come back. Forces are those of the model.

| | What it is | What it does | What makes it funny, or fail | Answer to it | Cost of a hit (m) |
| --- | --- | --- | --- | --- | --- |
| **La Meule** | cheese wheel, 45 kg, 0.8 m | leaves at our speed + 9 m/s; two thirds of the slope pull it, like a real rolling disc (31 m/s at 10 %, 40 at 15 %); bounces 50 %; the hit is an exchange of momentum | opens crates; flies when it meets a mattress; comes back from the hay | change lane when the eyes look; a thing on the rack takes it; umbrella | 0.60 s |
| **Le Matelas** | spring mattress, 20 kg | dropped behind, slides down slowly; throws up at 8.6 m/s everything that rolls on it, cars, cheese, melons, piano: 1.8 m, 0.85 s | whoever lands it with a pirouette *gains* by it | aim at it | 0.57 s |
| **La Mousse** | bath foam, poured behind | runs down the street at 0.7 m/s, grows from 5 to 11 m in 4 s; wheels keep a tenth of their side hold; what rolls loses 85 % of its friction and goes faster | the cheese that you send through your own foam is the fastest thing of the game | go round, or straight through without steering | nothing on a straight, the slide in a bend |
| **Le Parapluie** | red and cream umbrella, opens behind for 4 s | everything that hits it is sent back at 90 % with your name on it; halves a fall | two umbrellas: the melon goes from one to the other | wait; the foam goes under | |
| **Le Gant** | oven mitt, quilted, on a folding arm screwed on the bonnet | 10 m in a quarter of a second; 1,100 kg·m/s on the first car or thing: the crate goes 6.9 m/s ahead and 6 aside, the bathtub 2.5 and 2.2; 30 % come back into your own car | in the hay it throws *you* back by 5 m/s; on the piano it sends the piano | not to be in front of it; umbrella | 0.60 s |
| **Le Piano** | nobody's; 260 kg | wakes when the first car leaves the landing; runs faster than everybody in the Grande Pente (27 m/s against 26); a hit pushes you forward | can be pushed with the mitt, bounced on a mattress, followed for its slipstream | the eyes; the gutter on the other side | 0.54 s |
| **Les Melons** | eleven crates on the street, three melons each, 9 kg | roll down with the race; under a wheel: a hop of 0.3 m | a crate opened by a cheese, by a mitt, by a clumsy one | none needed | none |

**The chain.** Bodies push bodies: in one race, 6 to 10 times a thing hits another thing, 5 or 6 crates burst, and 10 to 19 events are the third link or more of a chain (m). Nobody writes them in advance. A chain
in which the player holds one end gets a small counter at the top right, `×3`, never a word in the middle.

**The rack.** Two things at most, low behind the seat, never higher than the driver. The last one taken is the one used. A hit from behind makes that thing fall instead of stopping you: it goes on
rolling, for those behind. This is what "carrying" is worth, one sees it, no rule needs to be read.

**A hit is short and gives.** Half a second lost, no more; from behind it even pushes you forward; then 1.3 s when nothing can hit you, during which the car blinks its lamp (no flash of the picture).
In a race the average player is hit 1.9 times, the child in Tranquille 2.3 times (m). Nobody is ever stopped.

**Bounded.** 28 things at most, crates included; the oldest melon leaves first. In front of the player, from 8 m behind to 60 m ahead: 1.6 on average, 5 or fewer 95 % of the time, 12 at the very most (m).

## 7. Who drives

Nine tenths of the time one sees backs. Each driver is therefore drawn from behind first, with one big readable mass, one moving part that shows the physics, and its **eyes in the back**.

| | Seen from behind | The eyes | The body answers to the driving | Loses something when hit |
| --- | --- | --- | --- | --- |
| **Flaque**, goldfish, very polite, always in a hurry | mint bathtub with cream feet, a round bowl on the back, orange tail in it | he swims round and looks through the glass, which makes him huge | the water leans in bends, splashes at landings; soap bubbles leave the tub in a slide | the plug; the shower runs a second |
| **Norbert**, three mice in one coat | pink buttoned armchair, yellow coat, one hat for three | the middle one opens the back of the coat | the coat swells with speed; in a slide the top mouse holds the hat | three mice go three ways, run after the armchair, jump in |
| **Brindille**, tiny voice, enormous | a vegetable crate, apple green, on which sits a violet fur ball with two small horns | a round mirror on a stick, her eyes fill it | the crate bends and creaks; the fur lies down in a kick | the crate opens like a flower and closes again |
| **Mémé Boulon**, badger, inventor, 74 | tomato red pressure cooker, brass valve, a pink spiral of hair | a chick lives in the bun | the valve sings higher as the slide charges; whistles gold | the lid jumps up and falls back in place |

| Car | Weight | Best at | Heard in | (m) average / expert |
| --- | --- | --- | --- | --- |
| La baignoire | 330 kg | pushing; hardly feels the mitt; slow after a hit | water | 59.5 / 55.7 s |
| Le fauteuil | 200 kg | turning, soft | springs | 60.4 / 56.2 s |
| Le cageot | 120 kg | leaving fast, turning; flies far when hit | wood | 60.7 / 56.0 s |
| La cocotte | 180 kg | charging a slide 20 % faster | whistle | 60.0 / 55.4 s |

Any driver takes any car: sixteen pairs, one weight and one voice each. The seat does not change the rules; it changes who laughs.

**Live reactions, the same table for all four, cheap to draw** (a scale, a turn, a position; no new shape): turns the head to who passes; ducks under an awning; lies back in a kick; hair, water, coat and
valve on one spring each; shakes a fist (a fin, a hat, a mirror, a ladle) at the one who hit him, and nods to the one who missed. Parts that leave in a hit stay on a rubber string and come back in 0.6 s.

## 8. The picture

**Camera.** 9 m behind, 4.4 m up, 58° upright (41° across): the car takes 23 % of the width, the whole road is in the picture from 4.6 m ahead of the bumper. It looks down the street, so the slope opens
the horizon by itself. **The rule of the balcony:** no house stands on the outside of a bend that ends a straight. The harbour, the sea and the boat, that is, the goal, are then at the top of the picture in every
straight; the first pictures without this rule showed a wall of houses. It turns at most 1.6 rad/s, leans by 3° in a slide, opens to 64° in a golden kick,
never steps aside, and goes up to 6.5 m in *Le Déménagement*. With reduced motion: no lean, no opening, no shake.

**Colours.** They are those of the game, not of the page; the light and dark themes of the site change the frame, not the town.

| Role | Colour |
| --- | --- |
| Road, warm and light, so that everything is read on it | apricot cobbles `#f6b877`, seams `#e79a5c` |
| Sides | hay `#ffcf3f`, kerbs cream `#fff4dc` and tomato `#ff4a3d` |
| Houses: one plain colour each, never two neighbours alike | candy `#ff5fa8`, lemon `#ffd12e`, mint `#14c7b0`, violet `#8a4bff`, azure `#2e9bff`, roofs tomato |
| The goal | sea `#1fb6e8`, the boat red and white |
| Sky | turquoise `#37c3f2` to pale lemon `#fff0b8` at the horizon |
| Help: lanes, golden moment, kick | lemon to white, always with a shape (ring, arc, flame) |
| Danger | tomato and cream stripes, always with the eyes |
| Shade, eyes, wheels | ink violet `#2b1a4f`, never black |

**What may be on the screen at once, on 336 × 494 px.**

| | At most | Where |
| --- | --- | --- |
| Our car and driver | 78 px wide, 90 high | bottom third, middle |
| Rivals | 3 | |
| Loose things | 6 drawn in full, beyond that small | on the road |
| Sparks, bubbles, splinters | 40 | never above the middle of the picture |
| Place in the race, or things on the roof | one figure, 54 px | top left |
| Way to the boat | a thin line with four heads, 6 px | left edge |
| Chain counter, or one word (*Plouf !*, *Lâche !*) | one of the two, 28 px, one second | top right; top middle at the start and the end only |
| Clock of the boat, only in *Le Déménagement*, once the first one is in | 52 px, a ring that empties | top right |
| Thumb ring | 128 px, half transparent | under the thumb |
| Big button | 76 px | bottom right |

No text, number or arrow between 25 and 75 % of the height while the cars move. No minimap, no timer, no speed.

**Budget.** 40,000 triangles, 60,000 as the wall; 25 draw calls. The three pictures below are drawn with shapes that have the triangles of the engine, at places
of the real street of the model.

| The start, 23,600 triangles | A race, the mitt, 35,300 | Le Déménagement, 16,700 |
| --- | --- | --- |
| ![Four backs with eyes, one elastic, the street and the boat](kart/start.jpg) | ![Flaque pushes the armchair with the mitt: three mice fly; his eyes have seen the cheese on the left](kart/race.jpg) | ![Brindille and her tower on the quay: the lamp falls, somebody has lost a pink chair](kart/removal.jpg) |

What they do not show: they come from a renderer of our own that imitates the lights of `premium-render`, not from the engine; the boat and the flying mice are drawn larger than they are, as they will be in the
game; and a picture says nothing about the frame rate.

## 9. The sounds

Asked with `ctx.sound?.(…)`, each one doubles something visible; the game is complete without them. The music is the *fanfare* of the site, and the tension signal rises with the slope: +1 in the Grande
Pente, +2 on the pier.

| Moment | Sound | New |
| --- | --- | --- |
| Elastic pulled / let go | a groan that goes down, a *dzoing* | `stretch` |
| Slide | one held note that climbs; at the golden moment it becomes a chord, then falls: **the slide can be played by ear** | `slide` |
| Kick | cork and trumpet | `kick` |
| Something rolls behind us | a rumble on its side, louder as it comes: the ear says what the eyes in the back say | `roll` |
| Hit, crate, clash | wood, tin, wool or porcelain, by weight | `crash` |
| Mattress | *boïng*, higher when the thing is lighter | `bounce` |
| Piano | one wrong chord per bounce, then a scale as it goes by | `roll`, lower |
| Horn (button without a thing) | duck, bicycle bell, bagpipe, whistle | `horn` |
| Finish | *plouf*, in the order of arrival, four notes that make a chord | `splash` |

## 10. Not only a race

**Le Déménagement (version 1).** The same street, no stall, the camera higher. Six pieces of furniture on each roof, on springs: a pendulum upside down that leans in bends, jumps on ramps and falls. What
falls stays on the road for a while, **and anybody may drive over it and take it**: the pile goes up to nine. When the first one is in, the boat whistles, and leaves twelve seconds later. Who brings the
most has won; equal: who came first. Measured, 40 removals per line:

| | Brings | Loses | Picks up | Time | Misses the boat |
| --- | --- | --- | --- | --- | --- |
| Child of six, Tranquille | **4.8** | 2.5 | 1.3 | 82.9 s | never |
| Careful, Normal | **5.2** | 5.1 | 4.3 | 74.5 s | never |
| Average, who slides | 1.4 | 5.5 | 0.8 | 67.3 s | never |
| Expert, who slides everywhere | 0.7 | 5.4 | 0.1 | 60.3 s | never |

The best driver of the race is the worst mover. A child of six who drives gently beats a father who shows off, by physics, without a hidden hand: this is the mode for a family on a sofa.

**Later, same street, same rules, other question:** *La Boule* (you are the cheese: one minute to knock down the most, the cars are the skittles); *Copilote* (one phone, two people: one drives, the other
holds the button, the horn and the umbrella); *Le Piano court après tout le monde* (the last one touched is out, and rides on the piano); *Deux à l'élastique*, online, each on his own screen.

## 11. Ready for a server

`step(race, commands)` takes one command per seat, `{ pull: -100..100, use }`, two bytes, or `null` for the computer. No seat is special: the first car, the player's car and the computer's obey the same
lines. The whole state is 78 numbers in an ordinary race (m), under 400 bytes, seeded, printed and compared: the same race twice gives the same state (m). One step costs 8 µs with four thumbs on this
desktop (m). The server runs these rules, the phone runs its own car ahead; nothing in a gadget needs to know the future, and no gadget exchanges two places. Level and street belong to the race; ring size,
left hand and colours to the seat.

## 12. The riskiest point

**The golden moment on a real phone.** All of the mastery, and most of the pleasure, is in the quarter of a second between 0.78 and 1.04 s of a slide, read in the corner of the eye, on glass, with a
touch delay that nobody has measured on the owner's phone (`unknown`). If it is not felt, there are 4 s between players and no reason to come back. The plan therefore puts the bare street, one car and the
slide on that phone **first**, in grey, before a single character is drawn, and gives the change of size of the window as the first cure.

Second: the eyes in the back are an idea, not a fact. The pictures show that they are read at 360 px; whether they are *obeyed* at 24 m/s only a player can say. If not, the thing that comes also throws its
shadow ahead of us on the road, which costs nothing.

*Not covered here: how the phone's own frame time behaves with this load, whether the names are free as trade marks (`unverified`: one web search each, no game found), and the ratings of the present
game.*
