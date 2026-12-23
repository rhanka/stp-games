# Music and sounds

Everything heard is computed on the device with Web Audio: no audio file, no dependency, no network call. The code is in `src/audio/`,
loaded apart after the first tap of a round with the sound on. `src/shell/sound/` connects it to the rounds.

| File | Holds |
| --- | --- |
| `worlds/*.ts` | The music, as data |
| `score.ts`, `notes.ts` | The score format: texts to notes |
| `player.ts` | Plays a world beat by beat, and follows the game |
| `synthesis.ts`, `instruments.ts`, `effects.ts` | The samples of the notes and of the effects |
| `mixer.ts` | Volumes, compressor, ceiling, stop without a click |
| `testing.ts` | An audio context in plain numbers, for the tests |
| `shell/sound/sound.ts` | Loads the engine, mutes it, stops it with the page |
| `shell/sound/round.ts` | Follows a session: opening, tension, pause, end, effects |

## What a game declares

```ts
music: { mood: 'dynamic' },                          // 'dynamic', 'thoughtful' or 'calm'
music: { mood: 'thoughtful', world: 'horloge' },     // a world by its id
```

Nothing is mandatory. Without `music`, the first line that fits the categories of the game decides:

| Category | Mood | World |
| --- | --- | --- |
| Adresse | dynamic | Saute-ruisseau |
| Calcul | thoughtful | La petite horloge |
| Cartes, Mémoire | calm | Au coin du feu |
| Réflexion | thoughtful | Jardin d’hiver |
| None | calm | Au coin du feu |

Two optional members make the sound follow a game more closely:

- `tension`, in the `GameInstance`, is a signal from 0 to 1. The music adds instruments as it rises, and the lively worlds go a little
  faster. Example: the lap in `src/games/course/`, the pieces left in `src/games/echecs/`. Without it, the music varies by itself.
- `ctx.sound?.('capture')` plays an effect: `tap`, `move`, `capture`, `card`, `hop`, `pickup`, `error`, `win`. Call it when its cause
  becomes visible, never for something that is only heard. `soundOf`, in `src/gl3d/board/sounds.ts`, gives the effect of a list of `BoardEvent`.

A game without any call still answers: a light tap when an input changes the status, and a pickup when the score rises in a lively game.
Do not play the end of the round: the shell does.

## The worlds

All five are original compositions, written for this project directly in the score format. No existing work, theme or recording was
transcribed or imitated.

| World | Id | Mood | Character | Source |
| --- | --- | --- | --- | --- |
| Saute-ruisseau | `ruisseau` | dynamic | Plucked tune that hops, G major, 112 | Original, stp-games |
| La fanfare des lampions | `fanfare` | dynamic | Horns and marimba, light street-band drums, F major, 126 | Original, stp-games |
| Jardin d’hiver | `jardin` | thoughtful | Slow piano over a pad, D major, 66 | Original, stp-games |
| La petite horloge | `horloge` | thoughtful | Two regular voices that answer each other, C major, in three, 92 | Original, stp-games |
| Au coin du feu | `coin-du-feu` | calm | Slow waltz, piano and harp, B flat major, 80 | Original, stp-games |

A work of the past is also welcome when its composer died more than a hundred years ago. Write it from the notes themselves, never from
a modern edition or a recording, and give its title, composer and dates in the table.

## How the music follows a round

- The round opens with a short introduction, then the sections of `form` follow each other for ever. Each time through, `turns` moves
  the key. No eight bars come back identical within ten minutes.
- Every change waits for the next beat. The notes are written about a quarter of a second ahead, so the wait is one beat at most, plus that.
- In a pause, only the tracks marked `murmur` go on, quietly, for eight bars. Then the music sleeps until the player comes back.
- A win, a loss and any other end have their own figure. The loss is gentle and ends on the major chord, as the others do.
- A round stopped by the educational mode, or left, fades out.

## Comfort

- Nothing is created, loaded or played before a tap, a click or a key of the player.
- One button of the bar cuts everything in one tap. It is also in the pause panel and, with both volumes, at the end of the catalogue.
- The choices stay on the device, in the `localStorage` entry `stp-games.sound`: `{ version: 1, muted, music, effects }`.
- A hidden, frozen or closed page stops at once. The music comes back with the next tap, not by itself.
- Where the browser has `navigator.audioSession` (Safari), the sound is declared `ambient`: it respects the silent switch of the phone
  and mixes with the music of the player. Other browsers do not tell a page that the phone is silent.
- A page cannot know that a screen reader is speaking. The tutorial therefore has no music at all, only effects.

## Add a world

1. Create `src/audio/worlds/<name>.ts`, which exports a `World`. The smallest existing one, `hearth.ts`, is a good start.
2. Add it to `WORLDS` in `src/audio/worlds/index.ts`. The first world of a mood is the default of that mood.
3. Copy one `*.render.test.ts` with the new id. `worlds.test.ts` finds the world by itself.
4. Adjust `gain` until the level test passes: `AUDIO_REPORT=levels.txt npx vitest run src/audio/worlds` writes the measures.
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
- `from` is the tension at which a track enters. `lift`, on a step, adds to the tension, so that the music also breathes by itself.

### What the tests check

Full bars, range of the instruments in every key, notes and chords in the key, sections that end on the first or the fifth chord, figures
that end at home, no long note a semitone above its chord, no two written voices a semitone apart on a beat, no repetition within ten minutes. Each world is
then rendered to samples, whole at full tension: even level, no silent second, nothing cut by the ceiling. The compressor of the test
context follows the specification with a simpler detector, so its levels are close to those of a browser, not equal.

## Cost on a phone

Each sound is computed once, in slices of a few milliseconds, then played as a buffer: a note costs one source and one gain.
The echo is part of the sample. One compressor serves everything. A world holds about fifty samples, and the previous ones are forgotten.
The audio hardware rests twelve seconds after the last round. The load on a real phone is not measured yet.
