# Music and sounds

Web Audio plays the scores and synthesizes the effects on the device. The engine, the package `@sentropic/sound` behind `src/audio/door.ts`, loads when a round starts with sound enabled, then it loads the score for that round. The app keeps the engine and scores for offline play. Games may also use [recorded instruments](#recorded-instruments), and a named list of games may use [recorded loops](#recorded-loops) as their music. `src/shell/sound/` connects the engine to the rounds.

| File | Holds |
| --- | --- |
| `worlds/*.ts` | The music, as data: a file for each piece, 2.5 kB at most as transferred (`LIMITS.music` in `src/pwa/packs.ts`) |
| `@sentropic/sound/score`, `@sentropic/sound/notes` | The score format: texts to notes |
| Inside `@sentropic/sound`: `player` | Plays a world beat by beat, and follows the game |
| `@sentropic/sound/synthesis`, `@sentropic/sound/instruments` (inside it: `samples`, `random`), `effects.ts` | The samples of the notes and of the effects |
| `held.ts` | The samples of the sounds that last: a motor, tyres that slide, wind, rain, waves, a ball of steel on wood, on a rail of metal and under water |
| `pitched.ts` | Recorded instrument banks, pitch shifting, note release and synthesized fallback |
| `recorded.ts`, `recorded-loops.ts` | A recorded loop as a music: the player and its chain, and the measured loop points of each piece, made by `scripts/music/loops.mjs` |
| `public/music/*.mp3` | The recorded pieces, one file per piece, fetched when a round that plays it opens |
| `@sentropic/sound/engine` | The whole of it, for the effects and the worlds that it is given: a world, its tension, pause, end, effects |
| `door.ts` | The engine with the effects, the worlds and the recorded loops of this site, for the shell. The engine is the package `@sentropic/sound`: to change it, change the package first |
| Inside `@sentropic/sound`: `mixer` | Volumes, compressor, ceiling, fades that leave nothing behind |
| `@sentropic/sound/testing` | An audio context in plain numbers, for the tests |
| `games/<id>/look.ts` | The world of each game |
| `shell/sound/settings.ts` | What the player chose |
| `shell/sound/sound.ts` | Loads the engine, and decides when it can be heard: gestures, pauses, hidden page, calls |
| `shell/sound/round.ts` | Follows a session: opening, tension, pause, end |
| `shell/sound/SoundControls.tsx` | The button, and the choice of Music and Effects |

## What a game has

The music of a game is `music` in its `look.ts` ([GAME_CONTRACT.md](GAME_CONTRACT.md)). A game without it is silent, and shows no button for the
sound, unless `look.ts` says `effects: true`: the game then has only the sounds that it asks for, for instance when they are a tune by themselves. The code of the game declares nothing.
A place of a game can have its own, `musicAt: { marche: 'fanfare' }`: the game then says where its round takes place, in `place`. With `musicFrom: '11-14'`, the places' own music is heard only from that band of age up — the younger bands keep `music`, and no chosen age hears `musicAt`. Two more optional members make the sound follow it more closely:

- `tension`, in the `GameInstance`, is a signal from 0 to 1. The music adds instruments as it rises, and the lively worlds go a little
  faster. Examples: the step of the story in the pinball, the rows crossed in Petit Saut and, for some seconds, its giant. It can also come down again. Without it, the music varies by itself.
- `ctx.sound?.('capture')` plays an effect: `tap`, `move`, `capture`, `card`, `hop`, `pickup`, `error`, `flip`, `bump`, `step`, `pop`, `warn`, `dive`, `splash`, `whistle`,
  `bell`, `gust`, `low`, `middle`, `high`, `thud`, `spring`, `crank`, `creak`, `puff`, `rubber`, `wood`, `brass`, `glass`. A second argument
  gives the seconds to wait, for a piece that is still on its way. A third one, `note`, plays an ordinary effect higher, for something that goes up step by step:
  from 0, its usual note, to 10, two octaves over it, on a scale of five notes in the key of the music. A number outside is brought back to the nearest end. Without
  it nothing changes. A fourth one, `force`, says how hard a thing is hit, from 0, a touch, 18 dB lower, to 1; without it, or when it is no number, the effect has its whole level. Every effect doubles something visible: nothing is told by the sound alone.
  In the first half second of the engine, an effect that is not made yet is left out: making it would hold the frame that asks for it.
  For `ctx.sound?.('piano-note', after, pitch)`, the third argument is a MIDI pitch.
- `ctx.hold?.('motor', level, rate)` keeps up a sound that lasts, `motor`, `tyres`, `wind`, `rain`, `waves`, `rolling`, `rail` or `seabed`: say in each `update` how loud it is, from 0 to 1, and its pitch, 1 as made. There is nothing
  to stop: without news for a third of a second it dies away, and a pause, a hidden page or the end of the round ends it. It has the volume of the effects. The samples are made when a game first asks.
  A sound that is heard for minutes stays far under the music (`held.test.ts`), moves with what is seen, and goes back when nothing changes: the motor of Gomme brûlée is loud only while the machine pulls.

Keep these calls together, away from the rules: `sounds.ts` in the pinball and in Petit Saut reads what a step has brought and plays one sound at most, the
strongest. A board plays its `BoardEvent`s with `soundsOf` (`src/gl3d/board/sounds.ts`), one line in the game, when the piece touches the board.
Play an effect from `input` or `update`, never from `render`: on a slow device some pictures are left out, and the sound follows the game, not the picture.
Do not play the end of the round: the shell does. The seconds that a session runs unseen make no sound, and neither does a tutorial.

An effect with something to say (`duck`, in `effects.ts`: a success, an error, a warning, a stage) lowers the music for half a second, less and less when it comes often.

An effect that comes again and again gets softer, down to a third of its level, and is itself again after some seconds. The bumpers go through the notes of a
small tune, so that a long rally is not one note repeated.

| Games | World | Effects |
| --- | --- | --- |
| Échecs, Dames | Jardin d’hiver | A piece set down, taken, promoted; a square where nothing can start |
| Aligne 4 | Jardin d’hiver | A disc that lands in its cell |
| Petit Saut | Saute-ruisseau, la danse; Poudreuse in the village, Le boogie du trésor at the harbour, Poussière rouge in the valley, La fanfare des lampions at the market, Sable et lianes in the desert, Les néons on the roofs, set on the beat of the signs | Hop, kite that takes the hero, lantern, closed way, end; giant that grows, comes down, sends toys away, is small again |
| Flipper des histoires | La fanfare des lampions; from 11-14 up, the recorded piece of each table ([Recorded loops](#recorded-loops)) | Flippers, bumpers, targets, goals, steps of the story, ball lost; in Vingt mille lieues sous les mers, the dive in the salon and the arms pushed back; in Le Tour du monde en 80 jours, the whistle of the train and the gong; in L’Odyssée, the winds that come out of their bag, and the water when the ship has put its ball down; in Les Neuf Mondes, the iron of the anvil and the water when a coil of the serpent is pushed back |
| Reversi | Jardin d’hiver | A disc set down, with those that it turns |
| Dix par boîte | La petite horloge | Marbles or a box put down, something taken back or a box opened, ten marbles packed, the right number, a wrong one or a touch refused |
| Écris, et hop ! | La petite horloge | Not yet |
| Démineur | La petite horloge | A meadow opened, a mark, a touch without effect, a hedgehog that wakes up |
| Sudoku | La petite horloge | A digit, a pencil mark or a digit taken back, a repeated digit that is shown or a touch without effect, the grid complete |
| Jardin des nombres | La petite horloge | A tile added, a path taken back, a total too high or a tile too far, a flower |
| Le mot mystère | La petite horloge | A letter found, a petal that falls, a letter already tried; a tile placed or taken back |
| Labyrinthe | La petite horloge | A flower of the evening, moths that stir, the firefly caught, a garden finished |
| Quart de tour | La petite horloge | A row that takes the finger, then clicks into place; a face of each colour, a piece found or a lesson learnt; another piece than the one asked for |
| Bond par bond | Saute-ruisseau | A card, one leap for the whole way, the right stone, another one, a crossing |
| À sa place ! | Au coin du feu | A thing taken, put down, put back; a page understood; for a mistake, the same short touch as for any button |
| Solitaire | Au coin du feu | A card that moves, one that joins its family, no place, everything visible |
| Paires | Au coin du feu | A card that turns, a pair |
| Tuiles jumelles | Au coin du feu | A tile picked, a pair when it meets, tiles that come back, a shuffle, a blocked tile |
| Cascade | Au coin du feu | A piece that lands, symbols that go, a chain or a level, a pile near the top, a full well |
| Astéroïdes | Saute-ruisseau | A comet that cracks, a crystal or a surprise, a row brought home, a thief that comes, a blow or a loss, a sector finished |
| Briques | Saute-ruisseau | The paddle, a brick, a ball lost, a garden finished |
| Bulles | Saute-ruisseau | A group that leaves, one that falls, a reef that comes down, a reef finished or begun again |
| Envahisseurs | Saute-ruisseau | A ship that goes home, a power caught, a danger near, a lantern lost, a firework, a giant or a wave finished |
| Serpent | Saute-ruisseau | A fruit, a half turn that is refused, the snake that stops |
| Verger | Saute-ruisseau | A fruit chosen, fruits gathered, one chain or power for each swap, a swap refused, fruits mixed |
| Poudre d’escampette | La fanfare des lampions | A jump, a trick landed, a fall, a push out of a bend, a gate passed or missed, the ball that comes close, the finish |
| Gomme brûlée | La fanfare des lampions in Paris and Paris 1900, Le boogie du trésor in Cartoon Paris, Sable et lianes on the beach and in the jungle, Poudreuse at the mountain pass | The countdown, a touch of another kart or of the edge, a lantern, a bonus or a dash, a trick or an empty hand, a lap |

What each effect says. A game takes two to five of them, for what the player does or has to notice, never for each step of a long movement: an automatic
finish or an opened meadow is one sound. In the games that teach (`meta.educational`, and all those of letters and numbers), a mistake is a
`tap`, or the `card` of a petal that falls: short and neutral, never `error`. A mistake that the player has chosen not to see is not heard either.
In a game of action, `createCues` (`src/core/cues.ts`) keeps the strongest of the things that happen together. What comes by itself, or all the time, is
silent: a rocket, a rail, a light of the maze, the other karts, the end of a chain.

| Effect | Sound | Says |
| --- | --- | --- |
| `tap` | A light knock, the shortest | Something is touched, or a touch changes nothing |
| `move` | One wooden piece set down | A piece, a tile, a digit or a mark is in its place |
| `capture` | Two pieces that meet | A piece is taken |
| `card` | A short rustle | A card turns or moves, tiles are shuffled, grass opens, a pencil writes, something is taken back |
| `hop` | A small glide up | Something jumps |
| `pickup` | Two rising notes | A success: a pair, a card in its family, a right answer, a lantern |
| `error` | Two low, round notes | Not there, or not now; in a game of action, something is lost |
| `flip` | A dull knock, the softest | A flipper, a paddle |
| `bump` | A note that changes each time | A brick, a comet that cracks |
| `rubber`, `wood` | A dull bounce, a hard knock, a little higher or lower each time | The ball of steel meets a sling or a flipper; a wall, a target, a barrel (pinball) |
| `brass`, `glass` | A small bell, a thin high note, which change each time in the key of the music | A bumper; a jellyfish, a lantern, a giant of ice (pinball) |
| `step` | Three rising notes | A stage is reached |
| `pop` | A drop of water that ends on a note, which changes each time | Something light goes away: a bubble, fruits, a ship |
| `warn` | The same note twice, in the middle | A danger that can be seen comes near |
| `dive` | A note that sinks, then three bubbles in tune | The ball goes down in the ship (pinball) |
| `splash` | A short stir of water | An arm lets go (pinball) |
| `whistle` | Two calls of three notes, in a breath of steam | The train takes the ball (pinball) |
| `bell` | One low note that lasts | The gong is struck (pinball) |
| `gust` | A breath of air that swells, goes from low to high and dies away | The bag of the winds is hit (pinball) |
| `spring` | A coil that lets go, on a note that rises | A spring throws the hero up |
| `crank` | Five small teeth of metal, closer and higher | A key winds a toy |
| `creak` | Old wood that bends, faster and faster | Something large is about to strike, and is seen |
| `puff` | A short breath that falls | A flame is blown out |

## The worlds

All are original compositions, written for this project directly in the score format. No existing work, theme or recording was
transcribed or imitated. The second table has the lively ones, each written for one game or one kind of games. Three of them have a calmer
version, `<id>-calme`, slower and without cymbals, made by `calm.ts` from the same file.

| World | Id | Character | Source |
| --- | --- | --- | --- |
| Saute-ruisseau | `ruisseau` | Plucked tune that hops, G major, 112 | Original, stp-games |
| La fanfare des lampions | `fanfare` | Horns and marimba, light street-band drums, F major, 126 | Original, stp-games |
| Jardin d’hiver | `jardin` | Slow piano over a pad, D major, 66 | Original, stp-games |
| La petite horloge | `horloge` | Two regular voices that answer each other, C major, in three, 92 | Original, stp-games |
| Au coin du feu | `coin-du-feu` | Slow waltz, piano and harp, B flat major, 80 | Original, stp-games |

| World | Id | Character | Source |
| --- | --- | --- | --- |
| Les néons | `neons` | Electro funk at night: saw lead, slap bass, four on the floor, E minor, 150 | Original, stp-games |
| Sable et lianes | `rivage` | Surf guitar, brass, steel drum and hand drums, D major, 156 | Original, stp-games |
| Poussière rouge | `canyon` | Rock shuffle: hot guitar, organ, walking bass, A blues, 142, calm 112 | Original, stp-games |
| Saute-ruisseau, la danse | `sautille` | The tunes of Saute-ruisseau with a walking bass, claps and a break, G major, 124 | Original, stp-games |
| Le boogie du trésor | `abordage` | Rock and roll boogie on twelve bars: guitar, brass, organ, D blues, 158, calm 126 | Original, stp-games |
| Poudreuse | `poudreuse` | For a descent on skis: fast and bright, zigzag tune, G major, 166, calm 126 | Original, stp-games |
| Minuit à l’atelier | `atelier` | Swing for machines: reed, marimba, brass, walking bass, a hammer on the first and third beats, D dorian, 120, the pace of the machines of the game | Original, stp-games |
| La lampe et la tempête | `phare` | Jig of the sea in a storm: reeds, pipe, guitar, horn, nine tracks that enter one after the other, B minor, 168 in three, felt as two steps | Original, stp-games |

A work of the past is also welcome when its composer died more than a hundred years ago. Write it from the notes themselves, never from
a modern edition or a recording, and give its title, composer and dates in the table.

## Recorded instruments

Games may use individual recorded instrument samples under CC BY or CC0. Keep their source, creator, licence and any edits with the assets, and show the credit in French and English in the game or the site's credits. Use scores for the music itself. Pluie de touches uses Bengt Nilsson’s Headroom Piano, with the original SFZ mapping by kinwie, under CC BY 4.0. [Piano sample provenance](../public/instrument-samples/headroom/PROVENANCE.md)

- Set `GameInstance.instrument` to the pitched effect ID to load its bank when the round runs with effects enabled. The rich piano bank requires reported device memory above 4 GB, more than four logical processors, and a reported `4g` effective connection with data saving explicitly off. It also requires Wi-Fi, Ethernet, or a primary pointer that supports fine pointing and hover. Other devices use the light bank.
- `ctx.note?.('piano-note', midiPitch)` strikes a note and returns a damper function when the note plays. Call that function on key release, or when the sustain pedal comes up. The engine synthesizes a piano note while its recording is unavailable. Both use the effects volume, compressor and ceiling.
- `GameInstance.pause()` runs before the session releases held inputs. Use it to lift the pedal and damp any remaining notes. The bank stays decoded across pauses and rounds on the same game page. Leaving the game page cancels outstanding downloads and releases the decoded buffers.

## Recorded loops

Scores stay the rule for the music of the site: they cost a few kilobytes, they follow the round (tension, pulse, end figures), and the package plays them. A recorded loop is allowed only for a named list of pieces, each the music of one place of one game, named in `look.ts` like any world. Today the list is the five tables of the pinball that have an original piece played by recorded instruments; a table without a piece keeps the fanfare. The pieces are ours, under CC BY-NC 4.0; the instruments they are played by are credited with them.

A recorded loop is not a score, and the package `@sentropic/sound` plays scores only, so `src/audio/recorded.ts` owns what a recording needs and `door.ts` joins it to the engine. What the package would need for this file to go upstream and the chain to be shared again:

- A recorded kind of piece in `Sounds.pieces`: a file fetched and decoded when the round opens, played with `loop` and exact `loopStart`/`loopEnd`, with the failure of the file leaving the round to its fallback world.
- The music bus for it: the same music take as a score player — the music volume, `mixer.duck` under the effects that duck, the shared compressor and ceiling, and the hush when the next music opens. Today `recorded.ts` mirrors the private mixer's numbers (compressor, headroom, ceiling, fades, dip) in its own chain to `destination`, and `door.ts` lowers it for the effects that duck, with the same share and the same dip time; the engine lessens a repeated duck by a heat it keeps private, which the door cannot see.
- An end for a recording: today a short fade (0.4 s, as the fade of a score figure), then the effect the engine already plays when there is no music. A recorded end phrase per figure would be a package decision.
- A pause rule for a recording: today the place in the loop is kept exactly (a score resumes at the start of the bar that was heard; a recording has no bar grid). Tension has no meaning for a recording and is ignored.
- The loading and offline contract with `src/pwa`: fetched when the round opens, kept once heard, and a weight limit in `src/pwa/packs.ts`.

The format of the files is MP3 at 112 kbit/s **without a Xing/LAME tag** (`-write_xing 0`). An encoder adds silence — measured on these pieces: 1105 samples of lead-in and padding up to the end of the last frame — and browsers trim that silence differently when a gapless tag is present, so the decoded buffer would differ between browsers and no loop point could be exact in all of them. Without the tag no decoder trims anything: every browser decodes the same frames, hence the same samples at the same places, and the encoder's silence is baked into the file, outside the loop. `scripts/music/loops.mjs` renders the masters of the compose pipeline, encodes the files, decodes them again, finds the loop points in that decoded buffer by cross-correlation with the master (never assumed from the encoder), measures the seam and the loudness, and writes `src/audio/recorded-loops.ts`. The player starts the source at `loopStart`, so the lead-in silence is never heard. Formats without any padding were measured and refused: FLAC needs 5.8 MB at least for the five pieces (20.7 MB at full rate) and the release archive refuses above 30.4 MiB with 29.93 MiB used; Vorbis and Opus are gapless by specification but Safari does not decode them. MP3 at 112 kbit/s gives about 2.5 MB for the five, and every browser of the list decodes it; 96k and 128k were compared by measure (`music-kit/measure.mjs` and the decode error against the master) and 112k keeps the quality per byte.

The level of each piece is set by measure: `src/audio/recorded-levels.test.ts` plays the fanfare through the engine and each master through the chain of `recorded.ts`, both in the package's test context with the same meter, and the gain of each piece in `recorded-loops.ts` is the number that brings it to the fanfare (within 0.1 dB at the last measure). A pause keeps the place in the loop; a hidden page, a call, a cut, the mute and a change of music behave as they do for the worlds; the end is a short fade and then the effect the engine plays without music; there is no tension.

## How the music follows a round

- The round opens with a short introduction, then the sections of `form` follow each other for ever. Each time through, `turns` moves
  the key. No eight bars come back identical within ten minutes.
- Every change waits for the next beat. The notes are written about a quarter of a second ahead, so the wait is one beat at most, plus that.
- The last lap: when the tension reaches `rise.from`, a short step begins at the next bar, once in a round. Its last chord leads to a higher key, where
  the form goes on until the end.
- A pause is a fade of 0.24 s, then nothing: no note, no timer, no node left in the graph, and the audio hardware rests 0.4 s after the touch.
  The music goes on from the start of the bar that was heard.
- To go from 2D to 3D and back is the same round: the music does not notice. A round that starts again starts its music again.
- A win, a loss and any other end have their own figure. The loss is gentle and ends on the major chord, as the others do. With the music
  off and the effects on, two short effects take their place.
- A round stopped by the educational mode, or left, fades out.
- An update of the app waits for the catalogue: it never cuts a round, nor its music.

## A game on the beat

Things of a game can act on the beat of its music. The game leads, and the music follows: the rules never read the music.

- The game counts beats on its own clock, at the tempo of its music, and gives them in `pulse` (`tempo`, and `now()` in beats). With the sound off, after a
  pause or on a slow device, the same seed gives the same round.
- The music starts, and goes on after a pause, with the next beat of the game, at the same place in the bar. Then each beat is at most 3% longer or shorter, to
  stay with the game. A gap of more than 0.15 beat comes from a page that was stuck: the music jumps once. With a `pulse`, the tension no longer changes the tempo.
- A clock that is not a number, or a tempo that is not between half and twice that of the music, is not followed: the music goes on at its own tempo.
- The time that the device takes to be heard is counted, as the browser gives it (`outputLatency`, else `baseLatency`).
- `ctx.beat?.()` says which beat is heard now, for a drawing only: a light that beats, a sign that sways. It is null when no music is heard, so the drawing
  has its own way without it.

Measured on 24 December 2026, Chromium without a screen on a computer, Les néons at 150: the median from the picture that shows a beat to
the sound of that beat is 4 to 7 ms, also with the processor slowed 4 times and after pauses. When the page is blocked (250 ms each 2 s, 700 ms each 4 s), the music is on
the nearest beat again at the next one, and on the beat of the bar at its next bar: until then it can be one beat away. Not measured: a real phone, a real loudspeaker, Bluetooth, which
adds a delay that browsers do not always tell.

## When it is heard

- Nothing is created or loaded before a round starts, which is always a gesture of the player.
- The music starts when the state of the context is `running`, whatever the promise of `resume()` says: on an iPhone, it may never answer. The state is
  read when the promise answers, when the context tells a change, every quarter of a second during the five seconds after a gesture, then again at the next gesture.
- A hidden, frozen or closed page is silent at once, without the fade, and pauses the round, in every game, with the sound or without it. No game goes on
  unseen: against the computer too, it waits.
- A call, or anything else that takes the sound away, stops the context: its state is no longer `running` (`interrupted` on an iPhone), and
  `navigator.audioSession`, where it exists, says the same. The round is then paused, also when the first note had not come yet. The system may start the
  context again by itself after the call: it is put back to rest. Only "Reprendre" brings the music back.
- While the voice of the page speaks, and for 2 s after it, the round is not paused for that: see [VOICE.md](VOICE.md).
- With all the sound off there is no context, so a page that stays visible during a call knows nothing of it: that round goes on, in silence.
- When the engine cannot be loaded, or without Web Audio, the round goes on in silence. The next round, or the next return from a pause, tries again.

## What the player chooses

- The sound is on at the first visit (`DEFAULTS` in `settings.ts`, the only place that says so), and soft (`LEVELS` in `sound.ts`): around -30 dB under full scale, the effects a little above the music. A tablet at half volume then
  stays under a conversation. The device has its own volume, so there is no slider: music and effects are on or off.
- One round button at the top of the page of a game, before the first note, turns everything off, or on again as it was. "Musique" and "Bruitages" are apart in
  "Réglages" on that page, and in the sheet of the pause, right under "Reprendre". The bar of a round has no button of its own: Pause is already there,
  silent at once, and the choices are one touch further.
- The choices stay on the device, in the `localStorage` entry `stp-games.sound`: `{ version: 1, muted, music, effects, voice }`, four booleans.
  `voice` came with 0.24.4: without it the [voice](VOICE.md) is on, and an older version reads the rest.
- Silence is never lost. An entry that cannot be read, or whose `version` is not 1, means silence, and stays as it is on the device until the player chooses.
  Another tab can add silence, never take it away. When the storage is cleared elsewhere, the open tab writes its choice again.
- Where the browser has `navigator.audioSession` (Safari), the sound is declared `ambient`: it respects the silent switch of the phone
  and mixes with the music of the player. Other browsers do not tell a page that the phone is silent.
- A page cannot know that a screen reader is speaking. The tutorial therefore makes no sound at all.

## Add a world

1. Create `src/audio/worlds/<name>.ts`, which exports a `Piece`, the type of a music in `@sentropic/sound/score`. The smallest existing one, `hearth.ts`, is a good start; `canyon.ts` for a lively one.
2. Add its line to `src/audio/worlds/index.ts`, then name it in the `look.ts` of the games that play it.
3. Copy one `*.render.test.ts` with the new id. `worlds.test.ts` finds the world by itself.
4. Adjust `gain` until the level test passes: `AUDIO_REPORT=levels.txt npx vitest run src/audio/worlds` writes the measures.
   `AUDIO_FILES=<folder> AUDIO_ONLY=<id> npx vitest run src/audio/worlds/record` writes two WAV files: forty seconds of a game that gets lively, has its last lap and is won,
   then the whole form at half tension. Measure the second one with `ffmpeg -i <file> -af ebur128 -f null -`: every piece is at -20 LUFS, give or take 1.
5. Add a line to the table above, with the source. Then listen to it, on a phone too: the tests cannot tell whether it is pleasant.

### The score format

```ts
sections: {
  tune: {
    chords: 'F | Bb C | F',                          // bars split by |, chords share their bar equally
    lines: { melody: 'C4e F4 A4q. G4e F4q | ...' },  // every bar exactly full
  },
},
```

- A note is a pitch and a length: `w` 4 beats, `h` 2, `q` 1, `e` a half, `t` a third, `s` a quarter. A dot adds half. A length stays until the
  next one. `r` is a rest, `[C4 E4]q` two notes together, `!` right after the pitch an accent: `C4!e`.
- Chords: `C`, `Cm`, `C7`, `Cm7`, `Cmaj7`, `Csus4`, `Cadd9`.
- `melody` and `answer` are played by the tracks that each step of `form` names. Any other name in `lines` is a track.
- An accompaniment track has a `pattern` in place of written notes: `1 3 5 7 8 10 12` count from the root of the chord, `a b c d` are its tones
  from the lowest one above `low`. A drum has a `beat`: `X` strong, `x` normal, `o` soft, `.` nothing. `fill` replaces the last bar.
- `4` and `6` are the fourth and the sixth above the root, which no chord has: for a bass or a boogie. A part written for a track, `bass: 'A2q C#3 E3 F#3 | …'` in `lines`,
  takes the place of its pattern in that section. So does `plays`, which gives a section its own patterns and beats, without the `fill`: breaks, choruses, rolls.
- `swing` moves the second eighth of a beat, or the second sixteenth of a half beat with `tight`. A shuffle then has eight signs in a bar, not twelve.
- `echo: [0.75, 0.3]` plays each note of a track once more, three quarters of a beat later, at 0.3 of its strength, on the other side. `push: 0.5`, on a kick, halves at each hit the tracks
  that have `yields`, for a fifth of a second: the chords breathe with the drum.
- `mode`: `major`, `minor`, `dorian` or `blues`, a major key with its low third and low seventh. A minor piece may end its round in the major key of the same notes.
- `rise` is the last lap: the tension that calls it, its step, the semitones added, the place in the form where the music goes on.
- A figure has no drum, but those written in its `plays`. Ninety notes at most: it is written at once.
- `from` is the tension at which a track enters. `lift`, on a step, adds to the tension, so that the music also breathes by itself.
- `aloft` is for a game that keeps full tension for a moment apart, such as the flight of the road sign in Petit Saut: `true` is heard only then,
  `false` is silent then.

### What the tests check

Full bars, range of the instruments in every key, notes and chords in the key, sections that end on the first or the fifth chord, figures
that end at home, no long note a semitone above its chord, no two written voices a semitone apart on a beat, no repetition within ten minutes. Each world is
then rendered to samples, whole at full tension: even level, no silent second, nothing cut by the ceiling. The compressor of the test
context follows the specification with a simpler detector, so its levels are close to those of a browser, not equal.

## Cost on a phone

Each sound is computed once, in slices of a few milliseconds, then played as a buffer: a note costs one source and one gain.
The echo of the room is part of the sample. One compressor serves everything. A world holds about fifty samples, and the previous ones are forgotten.
The audio hardware rests during a pause, and twelve seconds after the end of a round. On a desktop computer, a world is made in 60 to 130 ms, its longest sample in 26 ms; one
picture is drawn between two slices. The effects are made first, then the music, and never inside a frame of the game.

Measured in the pinball, in Chromium, with the flippers pressed from the start and the processor slowed by the browser (December 2026, one run of 12 s each):

| | 4 times, 3D | 6 times, 3D | 4 times, 2D | 6 times, 2D |
| --- | --- | --- | --- | --- |
| Sounds made inside a frame | 0 | 0 | 0 | 0 |
| Script of a frame, median and 95 % (ms) | 1.6, 2.3 | 2.7, 4.4 | 1.8, 3.3 | 3.3, 5.9 |
| Longest making between two frames, a note of the music (ms) | 33 | 42 | 40 | 64 |
| All the sounds are made, after the start of the round (s) | 4.1 | 6.7 | 3.3 | 4.9 |

The longest effect takes 13 ms at 4 times and 11 ms at 6 times, and all of them are ready 0.4 s and 0.6 s after the start of a round in 2D. The longest notes can still delay a
frame or two during these first seconds. The load on a real phone is not measured yet.

**To do: thinner slices.** A slice ends between two sounds, never inside one, so a long note is one piece. Seen in the Labyrinthe de lucioles on 24 December 2026, in Chromium with a graphics card and the
processor slowed 6 times: seven programs of 80 to 95 ms in the two seconds after the start, over 100 ms in some rounds, and more than 90 % of their time is the making of samples. `make` would have to
stop inside a sound, for instance after each harmonic, for `inSlices` in the package `@sentropic/sound` to let a picture through.

`e2e/sound.spec.ts` listens to rounds in a browser: level of the music, silence of the pause, of a hidden page and of a call, change of view, no connection, a context whose
promise never answers. `src/shell/sound/page.test.ts` hides, freezes, leaves and cuts a round of every game.
