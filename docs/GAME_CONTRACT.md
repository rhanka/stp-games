# Game contract (v0)

One SPA hosts many small games. Stack: TypeScript strict, Preact, `@preact/signals`, WebGL2, Vite, Vitest, npm.
No game engine, no other runtime dependency, no Python.

## Layout and ownership

| Path | Owner |
| --- | --- |
| `src/core/` | foundation lane: contract types, loop, input, session, random generator |
| `src/gl/` | foundation lane: shared WebGL2 renderer |
| `src/gl3d/` | 3D lane: shared low-poly renderer, cameras and picking; `board/` is shared by the board games |
| `src/boards/` | board family lane: the common engine of the games on squares, holes and points, [BOARD_FAMILY.md](BOARD_FAMILY.md) |
| `src/voice/` | foundation lane: the voice of the games that speak, [VOICE.md](VOICE.md) |
| `src/shell/` | foundation lane: catalogue, game page, pause, theme |
| `src/pwa/`, `public/` | installable lane: installation, offline support, icons |
| `src/games/<id>/` | exactly one game lane |

A game lane writes only in its own directory. If the core lacks something, it reports the gap; it does not patch the core.
The build finds the games by their folders (`src/shell/build/code.ts`), so adding one never edits a shared file: what its checks have to know goes in its own
`look.ts`, `play.e2e.ts` and `checks.json` ([duration](VISUAL_QA.md#duration), [known defects](ERGONOMICS.md#known-defects)), and what is true of this game only in its own tests.
The build also runs each game, in Node, to make its card and its picture: importing a game must not need a browser.
A game must not import another game.

## Interface (`src/core/contract.ts`)

```ts
export type Action = 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary';
export type ViewKey = 'left' | 'right' | 'up' | 'down' | 'base' | 'switch';
export type ShownView = '2d' | '3d' | 'both'; // both: during the change
/** For the view of a game, not for its rules. */
export type ViewEvent =
  | { phase: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number } // the middle of two fingers, logical units
  | { key: ViewKey; phase: 'down' | 'up' };
export type InputEvent =
  | { type: 'action'; action: Action; phase: 'down' | 'up' }
  | { type: 'pointer'; phase: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number; finger?: 0 | 1 } // logical units
  | { type: 'swipe'; direction: 'up' | 'down' | 'left' | 'right' };

export type PadSlot = 0 | 1 | 2 | 3;
export type PadButton = 0 | 1 | 7;
export type PadEdge = { readonly button: PadButton; readonly phase: 'down' | 'up' };
export interface PadState {
  readonly axis: number;                                 // integer -100..100, dead zone 0.15, D-pad 14/15 override
  readonly held: Readonly<Record<PadButton, boolean>>;
  readonly edges: readonly PadEdge[];                    // ordered press/release edges since previous 60 Hz step
  readonly reset?: true;                                 // cancellation on pause, disconnect, replacement or exit
}
export type PadFrame = readonly [PadState | null, PadState | null, PadState | null, PadState | null];

export interface GameMeta {
  id: string;                       // equals the directory name
  title: string;                    // in the language of the page, like every text; an original name, never a brand
  summary: string;                  // one sentence
  learning: string;                 // educational intent
  rules: Words[];                   // short rules; Words: src/core/words.ts, see Help
  credits?: readonly { text: string; href: string }[]; // attribution links shown on the game page
  players: 1 | 2 | '1-2' | '1-4';   // '1-4': all together, on one device
  view: { width: number; height: number }; // logical size, portrait friendly
  wide?: { height: number };        // on a screen held flat the box is the whole stage, this high; needs `fit` and `field`: see Wide screens
  upright?: { width: number; height?: number }; // on a screen held upright the box is the usable stage, this wide, at least this high (under it, `meta.view`); needs `fit` and `field`: see Wide screens
  around?: true;                    // in 2D too, an upright screen shows the place around the box: the canvas covers it, as with a scene
  options?: GameOption[];
  categories?: readonly Category[]; // src/core/categories.ts
  educational?: boolean;            // teaches while playing; false when missing
  weight?: 'light' | 'large';       // light when missing; see LOADING.md
  parts?: { option: string; first?: string; only?: readonly string[]; levels?: false }; // each choice of this option, or those of `only`, has a file parts/<value>.ts; see LOADING.md
  energy?: Energy;                  // src/core/energy.ts; by category when missing
  endless?: boolean;                // losing is the only end; the game then says when it is at rest
  fingers?: 2;                      // a second finger plays too; one is always enough
  hands?: 'one';                    // one hand plays: a key ends the touch of a finger that is down; see CORE_API.md, Input
  draft?: true;                     // not finished: opens only by its direct link, and no list shows it
  tutorial?: TutorialStep[];        // three to six steps; without it, "Comment jouer" shows the rules
}

export interface Rect { x: number; y: number; width: number; height: number }

/** One step of the tutorial, played in the real game. */
export interface TutorialStep {
  text: string;                     // one sentence, 60 characters at most in French
  keys?: string;                    // the same gesture with the keyboard, same limits, on a wide screen that was not touched last
  start?: TutorialScene;            // new game for this step; without it, the current game goes on
  target?: Rect;                    // what to point at, in logical units of the 2D view
  action?: string;                  // completes the step when the game reports it with `ctx.did`
}

export interface TutorialScene {
  seed?: number;                    // default 1
  options?: Record<string, string>; // the others keep their default
  prepared?: string;                // position, in a format chosen by the game
}

export interface GameOption {
  id: string;
  label: string;
  choices: { value: string; label: string; energy?: Energy; ages?: readonly Age[] }[]; // energy: when this choice changes that of the game; ages: a look made for them
  default: string;
  when?: { option: string; value: string }; // shown only while another option has this value
  rungs?: true;                    // a ladder: each choice is a level, named by its number, a little stronger than the one before
  was?: Readonly<Record<string, string>>; // values of an earlier release, and the choice that each one is today
}

export interface GameContext {
  random(): number;                 // seeded; never use Math.random
  options: Readonly<Record<string, string>>;
  prepared?: string;                // position to start from: a tutorial, a round to resume, the picture of the catalogue
  progress?: string;                // what the game kept from earlier rounds; '' the first time
  did?(action: string): void;       // tutorial only: names what the player has just achieved
  sound?(effect: SoundEffect, after?: number, note?: number, force?: number): void; // `note` is a scale step from 0 to 10 for ordinary effects or a MIDI pitch for a pitched effect
  note?(instrument: PitchedEffect, pitch: number): (() => void) | undefined; // strikes a MIDI note and returns its damper when played
  hold?(sound: HeldSound, level: number, rate?: number): void; // to call in each `update`: a sound that lasts, how loud it is now, from 0 to 1, and its pitch. It dies away once the calls stop: MUSIC.md
  beat?(): MusicBeat | null;        // for a drawing only: null when no music is heard (off, not started, refused by the browser, paused). No rule may read it
}

/** `place` is in beats from the start of the bar: 0 on its first beat, 1.5 between the second and the third, `beats` while the first beat of the next bar is late. */
export interface MusicBeat { readonly tempo: number; readonly beats: number; readonly place: number }
/** The clock of the game, in beats: whole on the beat, 0 on the first of a bar. */
export interface GamePulse { readonly tempo: number; now(): number }

export type Outcome = { result: 'won' | 'lost' | 'draw' | 'finished'; score?: number; message: string };

/** The box of a game now, in logical units. */
export interface GameShape {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;                   // the whole stage of a screen held flat; false: the box is `meta.view`
  readonly upright?: boolean;               // the usable stage of a screen held upright, under the message; absent: the box is `meta.view`
  readonly pixels?: number;                 // CSS pixels per unit, for such an upright box
  readonly over: { readonly left: number; readonly right: number }; // how far down the pieces of the page go in the two upper corners
}

/** A game that goes from 3D to 2D and back inside the round. It always has a `render3d`. */
export interface GameView {
  readonly shown: ReadonlySignal<ShownView>;
  readonly moved: ReadonlySignal<boolean>;  // away from the base view: the shell offers to come back
  turn(event: ViewEvent): void;
  show(view: '2d' | '3d'): void;            // at once, for instance when 3D cannot start
  late?: ReadonlySignal<{ phase: 'coming' | 'failed'; held: boolean } | null>; // a flat view in later.ts that is not there yet; `held`: the round waits for it
  ask?(): void;                             // asks for it again
}

export interface GameInstance {
  status: ReadonlySignal<string>;           // shown and announced (aria-live)
  score: ReadonlySignal<number | null>;
  outcome: ReadonlySignal<Outcome | null>;  // non-null ends the round
  stars?: ReadonlySignal<number>;           // stars earned in this round (0 to 3), recorded as soon as awarded for a game with parts
  hint?: ReadonlySignal<string>;            // help of the moment, 60 characters at most, '' for none
  written?: ReadonlySignal<boolean>;         // true while the scene writes itself what the status says: the page shows the hint alone
  task?(): Spoken;                          // for a `voice`: what is to be done now, said when the player asks; never an answer that the game does not show
  tension?: ReadonlySignal<number>;         // from 0, the start, to 1, the last moments: the music grows with it
  pulse?: GamePulse;                        // things of the game act on a beat: the music is set on it, at this tempo, which is the one of the music
  instrument?: PitchedEffect;               // load this sampled instrument when the round starts with effects enabled
  place?: string;                           // where this round takes place, for a place that has its own music: `musicAt` in look.ts
  fit?(shape: GameShape): void;             // for `meta.wide` and `meta.upright`: before the first picture and after each change of shape
  field?(): readonly number[];              // for `meta.wide` and `meta.upright`: outline of what is played, convex, x and y in turn; not the scenery nor the buttons
  input(event: InputEvent): void;
  gamepads?(frame: PadFrame): void;         // opt-in four-controller stream, delivered before each 60 Hz `update`
  pause?(): void;                            // before the session releases held input
  update(dt: number): void;                 // seconds, fixed step 1/60
  atRest?(): boolean;                       // endless game: true while a round can stop without cutting a gesture
  render(r: Renderer): void;                // draws only, no state change
  sceneRenderer?: typeof SceneRenderer;      // a part can supply the renderer of its round
  render3d?(r3: Renderer3D): void;          // optional 3D scene under `render`, same rules
  target3d?(target: Rect): Rect | null;     // where the `target` of a tutorial step is now, seen in 3D or for another part; null: as it is
  chapter?: ReadonlySignal<Chapter>;        // a round told in steps, { name, count }: shown by the shell in the place of the name of the game
  view?: GameView;                          // only for a view that changes inside the round
  turn?: ReadonlySignal<0 | 1>;             // who plays, for two players in turn: 0 is the side that starts. Shown by the shell
  robot?: 0 | 1;                            // the one of the two that the computer plays, if any
  tokens?: readonly [PlayerToken, PlayerToken]; // the two of `turn` as this look draws them, in the place of the pawns of the site
  saves?: ReadonlySignal<string>;           // the round, in the format of `ctx.prepared`; '' until there is something to keep
  progress?: ReadonlySignal<string>;        // what outlives the round, 2 kB at most
  panel?: ComponentType<PanelProps>;        // texts and controls over the scene, or under it on an upright screen. Only src/narrative/ gives one
  dispose(): void;
}

/** Plays the round shown on the picture of a game. Nothing happens any more once the round has ended. */
export interface CoverRound {
  press(action: Action): void;
  tap(x: number, y: number): void;  // logical units
  wait(seconds: number): void;      // runs the fixed steps
}

export interface GameCover {
  seed?: number;
  options?: Readonly<Record<string, string>>; // others keep their default
  prepared?: string;                // position shown, given to `create` as `ctx.prepared`
  area?: { x: number; y: number; size: number }; // square of the view to show; default: the largest one, centred
  play?(round: CoverRound): void;   // default: a few inputs that suit most games
  box?(kit: BoxKit): void;          // draws the box, in solid things; default: the 2D view, as a board on a table
}

export interface GameModule {
  meta: GameMeta;
  create(ctx: GameContext): GameInstance;
  forAge?(age: Age | undefined, loaded: GameModule): GameModule; // stable presentation and options for each part
  selection?: {                             // with a chooser in selection.ts, loaded after the start page
    options: readonly string[];             // the options that the chooser sets, left out of the settings of the round
    rememberSelection?(options: RoundOptions): boolean; // false: the round starts with these options, and none becomes the choice of later rounds; absent: all do
  };
  cover?: GameCover;
  scene?: typeof SceneRenderer;             // with a `render3d`: the shared 3D renderer, from src/gl3d/renderer.ts, or one of docs/3D_GAMES.md for a slow device
  kept?(progress: string): string;          // what the page of the game says of the progress kept; '' for nothing
  voice?: { create: typeof createVoice; start: Spoken }; // optional: says the task aloud, { fr, en } of one or two sentences. See VOICE.md
  gamepads?: { max: 2 | 3 | 4; create(session: GamepadSession): GamepadChannel }; // opt-in local controllers: its import puts src/core/gamepads.ts with the game, never the shell
}
```

An alternate age presentation can declare `meta.transientRound: true` when its rounds always begin anew. The page then leaves saved rounds and progress alone. Results of a game made of parts are kept by part and level.

`src/games/<id>/index.ts` default-exports a `GameModule`. Pure rules live in `rules.ts` (no DOM, no GL), tested in `rules.test.ts`.

### The look of a game

`src/games/<id>/look.ts` says what the shell shows of the game around its own code. Only the build reads it, and copies it on the card of the game: a few bytes in what the player downloads. Every field is optional, and so is the file; the build names, in a warning, a game without this file, without a band or without `since`.

```ts
import type { GameLook } from '../../core/look';

export const look: GameLook = {
  ages: ['7-10', '11-14', '15'],   // the bands of age it suits, side by side; every game says them: docs/AGES.md
  since: '0.2.17',                 // the version it arrives in: the latest games are on the shelf "Nouveautés"
  on: '2026-12-23',                // the day, about: its box says "Nouveau" for a month at most
  band: '#255a30',                 // the band of its box, on which white reads at 7:1 or more; without it, a colour of the house, always the same
  place: 'garden',                 // without it, the table of the living room
  figure: true,                    // the things of its box stand on its start page: for a game without three levels, whose characters stand there
  music: 'ruisseau',               // docs/MUSIC.md; without it, the game is silent and shows no button for the sound; `effects: true` in its place for a game that has only sounds
  musicAt: { marche: 'fanfare' },  // only for places of the game with a music of their own
  musicFrom: '11-14',              // optional: musicAt is heard from this band of age up, the younger ones keep music; without a chosen age, musicAt is heard
};
```

### The box of a game

`cover.box` draws what the player sees on the shelf. The kit is in `src/core/box.ts`: `room` (ground, far colour, eye, night), `block`, `ball`, `turned`, `cut`, `rod`, `group`, `behind` (what only the box has, such as a sun far away: the `figure` of `look.ts` is without it), and `view`, the 2D view of the game.

```ts
cover: {
  box({ room, block, ball, group }) {
    room({ ground: '#4a90a4', far: '#2a5f78' });
    block([0, 0.5, 0], [1, 1, 1], '#c98a4b', 0.06);
    group({ at: [0.7, 1.2, 0], turn: [0, 20, 0] }, () => ball([0, 0, 0], 0.4, { color: '#e8483c', gloss: 0.6 }));
    block([-0.9, 0.05, 0.5], [0.6, 0.06, 0.8], { color: '#fff6e0', print: (r) => r.circle(50, 60, 20, [0.9, 0.2, 0.2, 1]) });
  },
},
```

- Write it in `box.ts` beside `index.ts`, as an exported function of any name, given to `cover.box`: a file of this name is left out of what the player downloads.
- One subject, large, that says the game: two or three things, not the whole table. Three colours at most, and a ground that no neighbour on the shelf has.
- It must be read at 104 px wide. The name of the game is written under it, not on it.
- Look at it beside painted boxes with `npm run boxes` ([CATALOGUE.md](CATALOGUE.md)), and keep it under 1 kB.

## Renderer (`src/gl/`)

Batched 2D in logical units, origin top left: `clear`, `rect` (optional corner radius, rotation), `circle`, `line`, `poly` (convex),
`text` (glyph atlas built from system fonts, or from the two fonts of the games theme with the weights `title` and `label`), plus `r.theme`, the colours read from the design system CSS variables.
`opacity` applies to the calls that follow, until the end of the frame.
It handles device pixel ratio, resize and WebGL context loss.
Games take colours from `r.theme`; a colour must never be the only way to tell two pieces apart.

## Shell and rounds

- The shell owns start, pause, restart, exit, the seed, and automatic pause when the page is hidden.
- Use `pause()` to clear held musical controls, including a sustain pedal. Use the damper from `ctx.note` to release a struck note. The shell keeps the selected instrument bank across pauses and releases it when the round ends or closes. [Music and sounds guide](MUSIC.md#recorded-instruments)
- It emits `round-start` and `round-end` (game id, timestamps, active play time) to a `SessionPolicy`, and tells it about the active
  time while the round runs. The policy can refuse a new round, or stop the current one. A game never sees any of this.
  The policies of the site are in `src/shell/roundPolicy.ts`; they are the [educational mode](LEARNING_MODE.md) and the [time limits](TIME_LIMITS.md).
- A game that `saves` is resumed: the shell keeps its latest position in the local profile space (`src/shell/saved.ts`), and the page of the game offers "Reprendre". A round that ends leaves nothing
  to resume. `progress` stays until the player erases it. Nothing of this leaves the device.
- Keep `stp-games.saved` readable by v0.2.173. In `stp-games.levels`, `profiles.default.games` keeps the full progress for Bridges and Jars of Sand,
  won rungs, and rounds v0.2.173 cannot resume. Changes reread both entries and write levels before saved. Reads combine each game's wins across
  both entries and prefer the round in saved. Storage events only reread. Unreleased saves migrate when their game is written.
  Refused changes can stay in memory for the visit. Writes retain readable games in damaged entries and leave higher versions untouched.
  Erasing a game removes it from both entries. A win from a tab with an open round, or from a v0.2.173 tab, can restore earlier progress. The parents page clears only learning data.
  Pinball stars stay in `stp-games.result-stars` and are hidden in v0.2.173.
- A game with a `panel` fills the screen with its picture. The panel runs each control through `act`, which works as an input: nothing outside the round.
- A game whose only end is a defeat declares `meta.endless`, and `atRest` tells when its round can be stopped without cutting a gesture.
- Nothing leaves the device: no network call at runtime except the shell and the service worker fetching the files of the site, no advert, tracker, account, chat or external font.

### Local storage spaces

`src/core/storage.ts` owns the browser storage accessors and entry names. Add a new persistent entry there with its scope. Names below omit the `stp-games.` prefix.

| Scope and storage | Entries |
| --- | --- |
| Profile, local | `saved`, `levels`, `results`, `result-stars`, `learning`, `opinions`, `ratings`, `catalogue`, `age`, `voice` (which introductions were heard) |
| Profile, local, game entries | `cube`, `echecs`, `degringolade`, `degringolade.choices`, `ecris-et-hop`, `petit-saut`, `petit-saut.2`, `petit-saut.2.spare`, `poudre-d-escampette` |
| Profile, local, grid games | `le-code-des-coquillages`, `les-bassins`, `les-toits-en-vue`, `tableau-cache`, `un-chat-par-jardin`, `une-cabane-par-arbre` |
| Profile, local, tile games | `bloc-qui-roule`, `bonne-nuit-la-maison`, `caisses-au-quai`, `dernier-pion`, `la-barque-coincee`, `sur-la-glace` |
| Profile, session | `place` (catalogue search, filters and scroll in this tab) |
| Device, local | `language`, `sound`, `image.<game>`, `view`, `3d-quality`, `account`, `voice-playback`, `slot.<id>` (slot marker), `play-count`, `flipper.play-entitlement.v1` (offline Play unlock) |
| Device, session | `reloaded`, `active-slot` (debug selection in this tab) |

The original space uses the release's names and byte formats. An added space prefixes its profile entry names with `stp-games.slot.<id>.`, where the ID is random. The selection stays in the tab and is read once per document. A switch asks the old document to save as on `pagehide`, closes the round and reloads the same address with the route intact. Other tabs keep their selection, and listeners on profile entries match the names for their own slot. Removal drops the slot marker before deleting that slot's entries. Each open debug tab can clear its own session entries when it sees the marker disappear.

The original `learning` entry holds the parent's code, educational mode settings and time-limit settings for the device. Adding a space starts `play-count` with the original space's counters. All tabs then share the daily counts, breaks and wait after wrong codes, including tabs at the ordinary address. Each `learning` entry keeps the profile's own play history, stock, gifts and educational progress. Erasing a profile leaves the device counts in place. The account panel is available in the original space. Added spaces have neither account access nor an opinions panel.

The storage test checks source syntax, including static strings and simple `const` aliases within a file. It does not resolve computed values from function calls, mutations, alias chains through objects or imports from other files, or code constructed at runtime. Review those cases when touching storage.

At `?debug=spaces`, the lazy module exposes `window.profileSpaces` with `current`, `list()`, `create()`, `switch(id)` and `remove(id)`. The empty ID denotes the original space. An added slot can be removed. The selection is ignored at ordinary addresses.

## Files of a game

- A game loads nothing by itself: no `import()`, `fetch`, worker, font or file address. The shell loads all its code before its page is
  complete, so a round and a tutorial never wait for a file and never lose one. `src/pwa/lazy.test.ts` checks it.
- Most games are `light`: 40 kB compressed at most, kept offline with the app. Above, declare `weight: 'large'`: the player then
  downloads the game when they want it. The build stops on a game that exceeds its limit;
  one game has a limit of its own, declared in `src/pwa/packs.ts`. See [LOADING.md](LOADING.md).
- A game with a choice of worlds, stories or tables keeps each one in a **part**: `meta.parts` names the option, and each of its choices has a file
  `parts/<value>.ts` whose default export the round receives as `ctx.part`. The game itself imports none of them, except types. The shell loads
  the part when the player chooses it, and starts the round once it is there. 15 kB compressed at most for each one, beside the 40 kB of the game.

## Looks, for other ages

The same round can have another look: other characters, another place and other words, for instance for players of 11 to 15 years. It is a choice of the player, never a guess about their age.
A choice may say the ages it was made for, `ages: ['11-14', '15']`: when the player has chosen one of them on the first page, the page of the game proposes the first such look instead of `default`.
The player can still choose the other one: that choice lasts for the visit, in memory only. A level never says ages.
A kept round goes on in its own look, or in the one that the player has chosen since: a position is the same in every look. A round kept before the game had looks goes on in the first one, whatever the age and whatever was chosen earlier in the visit, until the player chooses another one on its page.

- An option `decor`, "Décor", with one choice for each look; the first one is the look of the game, and its default. `meta.parts = { option: 'decor', only: [...] }` names the others.
- Each other look is a part, `parts/<value>.ts`: nobody pays for a look that they did not choose. It is data and drawings: the rules, the sizes that count for a touch or a catch, and the
  score are those of the game, and a test plays the same round in both.
- A game whose parts are already something else, such as lessons, names its looks with `meta.skins = { option: 'decor', only: [...] }`: the same files, `parts/<value>.ts`, and the round receives the look as `ctx.skin`,
  beside `ctx.part`. A round never waits for such a look: when it is not there, the round starts in the first look, the page says so and asks for the look again, and the next round has it once it has come. The lesson is in the chosen look too, if it is there.
- Its names, its characters and its drawings are original. They keep the reading rules of the game: outlines that differ without their colours, and the same contrasts.

- A look in 3D can be a theme, a file of data: a palette, a light and the figures, as lists of parts. No colour is written elsewhere, the light too names those of the palette, and
  `src/gl3d/theme.ts` draws it. `scripts/look/theme.test.ts` measures it with the camera of the game: contrast of the outlines on each square, shapes that differ, triangles, weight. `src/games/echecs/themes/emo.json` is the example.

`src/games/labyrinthe` is the example: `skin.ts` says what a look gives, `night.ts` is the night forest, `figures.ts` draws a character from one list of parts in 2D and in 3D.

## Texts, in two languages

All the texts of a game are in its `texts.ts`, in French and in English, and nowhere else in its code:

```ts
import { spoken } from '../../core/i18n';

export const fr = { title: 'Serpent', eaten: (count: number) => `Pommes : ${count}` };
export const en: typeof fr = { title: 'Hungry Snake', eaten: (count) => `Apples: ${count}` };
export const texts = spoken({ fr, en });
```

- The language never changes while the page lives: another choice in the settings loads it again. So `texts` can be read once, at the top of a module.
- `id`, values of the options, results and saved things are the same in both languages. Only what is read changes.
- French writes a space before `:`, `;`, `!` and `?`, English does not: a sign belongs to the text, never to the code that puts two texts together.
- A game whose words are read or written has the option `langue`, whose default is `language`: the words follow the page until the player chooses.
- English is simple, says "you", and prefers a spelling that Canada and Great Britain share. Its titles and the names of its options and choices are never longer than the longest French ones.
- Scores use `formatNumber` (`src/core/i18n.ts`): narrow no-break space in French, comma in English. Dates and sizes use `Intl` with `locale()`.
- `src/shell/bothLanguages.test.ts` plays the first moments of every game in both languages: no text missing, none left in the other one as far as its lists of words can tell, a message of two lines at most.
  It limits the length of titles, options and choices, not that of rules and summaries. A title that is the same in both languages is in `src/shell/sameTitles.ts`.
  `e2e/language.spec.ts` measures the words of the page, and `e2e/words.spec.ts` those of the start of a round, on a screen of 320 x 568, not those drawn in the scene, nor the help, the pause and the end.

## Help

- "Comment jouer", on the game page and in the pause panel, plays `meta.tutorial` in the real game, or shows the rules when there
  is none. It is never forced, one gesture leaves it, it is not a round for the `SessionPolicy`, and nothing is stored.
- Help texts belong to the shell: `hint` for a round, `tutorial` for the explanation. A game does not draw them in its canvas.
- A touch screen never speaks of the keyboard. A text that names keys is a pair, `[touch, keys]` (`Words`, in `src/core/words.ts`): `worded(pair)`
  gives the words of the last kind of input, touch by default on a touch screen. Call it at each step, since the player can change. In
  `meta.rules`, `['', 'Au clavier : …']` is a rule for the keyboard only. `src/shell/helpWords.test.ts` looks for keys in all that a touch screen shows.
- No line starts with `:`, `;`, `!` or `?`: write normal spaces, the page makes them non-breaking. A game that cuts a text into lines in its canvas calls `tied` first.
  No other source holds a no-break space.
- The French says "tu". `helpWords.test.ts` checks it, the signs and the keys for every game, with `frenchFaults` of `src/core/testing.ts`: a game needs no check of its own.

## Quality bar

- Playable by touch alone and by keyboard alone, at 360 x 640 and on desktop. Touch targets at least 44 CSS px.
- A game that one hand plays, with a finger or with the keys, declares `meta.hands: 'one'`. Leave it out only when a finger and a key do two things at
  the same time on purpose, such as steering and shooting.
- A touch that began before the turn of another player, another sector or another customer does nothing after it. At most, against the computer, it
  shows its aim again when it slides. `e2e/hands-*.unit.ts` plays every game with a finger and keys together, and looks for an action or a drawing
  of a touch that is over: a key in a game of one hand, a change of `turn` in a game for two.
- Respects `prefers-reduced-motion`. No flashing, violence, gambling mechanics, or pressure to keep playing.
- Everything heard is also seen or written, so that a round without the sound misses nothing. See [MUSIC.md](MUSIC.md).
- Original names, art, sounds and layouts. Individual recorded instrument samples may use CC BY or CC0 with provenance and a bilingual credit. [Recorded instruments](MUSIC.md#recorded-instruments)
- No third-party brand in code or UI.
- Computer opponents answer within 300 ms on a phone and never block the frame loop for longer.
- `npm run check` passes (types, unit tests, build). Between two of them, `npm run test:game -- <id>` is enough: the types, the unit tests of the game and of what it uses.

## Workstation rule

Run npm commands one at a time across lanes: `flock ~/.cache/stp-games.lock npm run check`.
No container, no watch process left running, no browser bench unless the task asks for one check.
Commit messages are in English and carry no attribution to an AI or an agent.

## Wide screens

A tablet or a computer held flat shows an upright box as a band in the middle. A new game has `meta.wide`, and is told the shape of its box:

- In 3D the scene goes to the edges of the screen, with no band and no frame, and the camera frames what is played as large as the stage allows.
  In 2D and on a board, what is played has the full height, and the score, the buttons, the tray, the reserve and the messages go to the sides.
- What is played takes at least 45 % of the stage at 1280 x 800, 1280 x 720 and 1024 x 768. `src/shell/wide.test.ts` holds it for the
  whole catalogue. A game whose playing area is truly tall has the full height and a living scenery with its panels at the sides.
- The shape is a matter of drawing and of touch. `rules.ts` never knows it, and neither do `update`, the seeds and the results.
- **A wider picture never tells more of what comes.** What moves is seen as soon as on an upright phone, and no sooner: hide the rest behind
  the scenery, and test it. Say how in [WIDE_SCREENS.md](WIDE_SCREENS.md).
- An upright screen keeps `meta.view`, with exactly the same picture, unless the game declares `meta.upright`: then it takes the usable stage, and the rule of WIDE_SCREENS.md holds — on a phone of 360 x 740 and more, what is played takes the full width less 8 px on each side, or at least 60 % of the stage height; the buttons at most 20 %, a button 48 to 56 CSS px high and never under 44.
  `meta.upright = { width, height }`: `height` is the least logical height of the box; under it the game keeps `meta.view`.
  The buttons of the page are one row at the foot of the stage, their height taken off the box (`over.right` is 0), never a column in a corner.
  A game with a panel, or played with two thumbs (`fingers: 2`), must not declare it: the test of the catalogue refuses it.
  `field()` gives the real outline of what is played, not a padded rectangle. The full width is met within 2 % of the stage width, for the rounding of cells and the framing of a 3D scene. The empty bands over and under the field count only when neither the width nor the height is met, and are then 10 % of the stage height at most each.

[WIDE_SCREENS.md](WIDE_SCREENS.md) gives the measures of each game, the ways to do it and the tools.

## 2D and 3D (v0.1)

Games may be 2D or 3D. The 2D `Renderer` above is the base layer. The shared 3D layer is in `src/gl3d/`: instanced boxes and simple
meshes, orthographic or perspective camera, moods (linear light, tone curve, backdrop, haze), cast shadows, picking from screen to board.
A game with a `render3d` gives the shared renderer in its module, `scene: SceneRenderer`: this import loads it with the game, since it is not in
the page ([LOADING.md](LOADING.md)). A `GameInstance` with a `render3d` is a 3D game: on each frame the shell calls `render3d(r3)`, then `render(r)` over the scene, on the
same canvas. `render` then draws only texts and buttons, and never calls `clear`. Without `render3d` nothing changes.
The canvas of a 3D game covers the whole screen, behind the bar and the message; `meta.view` stays the box where the game is laid out,
or the stage itself on a screen held flat, for a game with `meta.wide`.
Échecs and Dames ask for a mood: a table in the evening in the dark theme, by day in the light one. A game that asks for none keeps the
neutral light, where a level face has the colour of the theme.
When a device cannot run the lights, the scene keeps a simple rendering, and the player is told.
A game with both views offers them as an option `vue` with the choices `2d` and `3d`, and has a `render3d` only for `3d`,
unless it has a `view`.
Such a game opens in 3D: the default of `vue` is `3d`, and 2D stays one tap away in the options. The choice of the player wins over
the default. When 3D cannot start on a device, or cannot come back after a lost context, the shell starts the same round again in 2D
by itself, without an error message. Until the page is loaded again, games then open in 2D, unless the player chooses 3D again.
A game with a `view` changes between 2D and 3D inside the round, as Échecs and Dames do. It always has `render` and `render3d`, and the
shell calls the second one only while `view.shown` is not `2d`. Its `render` calls `clear` only when the view is flat, or under an
`opacity` below 1. The shell draws the buttons in the room that the box leaves on the stage, under it or beside it: on a
phone of 360 x 640 the box is as large as without them. It sends two fingers and the keys of the view to `view.turn`. When 3D
fails, the same round goes on in 2D, in the same position. The canvas also covers the screen for a game with `meta.upright` on a screen held upright, whose box is then the usable stage.
The choice of 2D or 3D is kept on the device for each game, in the `localStorage` entry `stp-games.view`: `{ version: 1, views }`, where
`views` gives `2d` or `3d` for the id of a game. The start form and a change inside the round write it. A damaged entry is ignored.
`rules.ts` never depends on either renderer, so a board game can offer both views over the same rules.
Every game stays playable without a server and has no means of payment.
