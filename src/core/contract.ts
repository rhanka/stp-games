import type { ReadonlySignal } from '@preact/signals';
import type { ComponentChildren, ComponentType } from 'preact';
import type { Pose } from '../carousel/pose';
import type { Renderer } from '../gl/types';
import type { SceneRenderer } from '../gl3d/renderer';
import type { Renderer3D } from '../gl3d/types';
import type { Spoken } from '../voice/texts';
import type { createVoice } from '../voice/voice';
import type { Age } from './ages';
import type { BoxKit } from './box';
import type { Category } from './categories';
import type { Energy } from './energy';
import type { GamepadSession } from './gamepads';
import type { GameLook } from './look';
import type { Words } from './words';

export type { BoxKit, Category, Energy, ReadonlySignal, Renderer, Renderer3D, Spoken, Words };

export type Action = 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary';
/** Turns the eye around the scene, comes back to the base view, or goes from 3D to 2D and back. */
export type ViewKey = 'left' | 'right' | 'up' | 'down' | 'base' | 'switch';
/** `both` during the change from one to the other. */
export type ShownView = '2d' | '3d' | 'both';

/** For the view of a game, not for its rules. */
export type ViewEvent =
  | { phase: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number } // the middle of two fingers, logical units
  | { key: ViewKey; phase: 'down' | 'up' };

export type InputEvent =
  | { type: 'action'; action: Action; phase: 'down' | 'up' }
  /** Logical units. `finger` only in a game that declares `fingers`: the number of a finger stays the same until it leaves. */
  | { type: 'pointer'; phase: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number; finger?: 0 | 1 }
  | { type: 'swipe'; direction: 'up' | 'down' | 'left' | 'right' };

/** Slot of a local controller: J1 to J4. */
export type PadSlot = 0 | 1 | 2 | 3;

/** Supported local multiplayer controller count (TV mode: 2, 3 or 4 pads). */
export type PadTarget = 2 | 3 | 4;

/** Standard gamepad buttons delivered to a game: bottom (0), right (1) and right trigger (7). */
export type PadButton = 0 | 1 | 7;

export interface PadEdge {
  readonly button: PadButton;
  readonly phase: 'down' | 'up';
}

export interface PadState {
  /** Signed integer steering axis from -100 to 100, after the 0.15 dead zone and D-pad override. */
  readonly axis: number;
  /** Whether each gameplay button is currently held. */
  readonly held: Readonly<Record<PadButton, boolean>>;
  /** Press and release edges since the previous 60 Hz step, in order. */
  readonly edges: readonly PadEdge[];
  /** Signals cancellation (pause, disconnection, replacement, exit or disposal). */
  readonly reset?: true;
}

/** Four-slot controller snapshot in J1..J4 order; null for an unassigned slot. */
export type PadFrame = readonly [PadState | null, PadState | null, PadState | null, PadState | null];

/** Availability of the browser Gamepad API. Starts as `'unknown'` until first polled. Never exposes hardware identifiers. */
export type GamepadAvailability = 'unknown' | 'available' | 'unavailable' | 'denied';

/** Session-local state of one J1..J4 slot. Never stores a hardware identifier. */
export interface PadSlotStatus {
  readonly slot: PadSlot;
  readonly state: 'empty' | 'assigned' | 'missing';
  readonly neutral: boolean;
  readonly ready: boolean;
}

/** Read-only controller availability and slot state for a chooser or pause screen. */
export interface GamepadStatus {
  readonly availability: GamepadAvailability;
  /** Connected controllers with standard mapping and required axes/buttons. */
  readonly connected: number;
  /** Connected controllers rejected for unsupported mapping or missing inputs. */
  readonly unsupported: number;
  /** Requested number of slots (2..max). */
  readonly target: PadTarget;
  /** Slot states in J1..J4 order. */
  readonly slots: readonly [PadSlotStatus, PadSlotStatus, PadSlotStatus, PadSlotStatus];
  /** Disconnected slots whose binding is reserved for explicit rejoin, in ascending slot order. */
  readonly missing: readonly PadSlot[];
  /** Slot that the next unassigned bottom-button press will claim (lowest missing slot, or lowest empty slot in chooser), or null. */
  readonly nextClaim: PadSlot | null;
  /** True when slots 0..target-1 are all assigned and none is missing. */
  readonly joined: boolean;
  /** True when slots 0..target-1 are joined and every slot completed neutral + fresh ready press + release. */
  readonly allReady: boolean;
}

/** Menu action from J1 during a chooser or menu: D-pad and buttons 0/1. */
export type PadMenuAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';

/** Chooser-facing controller handle passed to `GameSelection.Panel`. */
export interface GamepadChooser {
  readonly status: ReadonlySignal<GamepadStatus>;
  setTarget(count: PadTarget): void;
  withdraw(slot: PadSlot): void;
  resetReady(): void;
  poll(): void;
  takeMenu(): readonly PadMenuAction[];
}

/** Shell-facing controller channel mounted only for an opted-in game. */
export interface GamepadChannel extends GamepadChooser {
  /** Whether the active round can resume, restart or replay now. Always true for a round that does not use pads. */
  readonly canPlay: ReadonlySignal<boolean>;
  /** Pause/end panel state: `[disabled, notice]` (FR/EN copy bundled with the adapter, not the shell). */
  panel(): readonly [disabled: boolean, notice: ComponentChildren];
  release(): void;
  dispose(): void;
}

/** Opt-in four-controller capability on `GameModule.gamepads`. Importing `createGamepads` keeps its code out of the shell. */
export interface GamepadsCapability {
  readonly max: PadTarget;
  readonly create: (session: GamepadSession) => GamepadChannel;
}

/** Every sound doubles something visible: nothing is told by the sound alone. */
export type PitchedEffect = 'piano-note' | 'guitar-note' | 'electric-guitar-note';
export type SoundEffect = PitchedEffect | 'tap' | 'move' | 'capture' | 'card' | 'hop' | 'pickup' | 'error' | 'flip' | 'bump' | 'step' | 'pop' | 'warn' | 'dive' | 'splash' | 'whistle' | 'bell' | 'gust' | 'low' | 'middle' | 'high' | 'thud' | 'spring' | 'crank' | 'creak' | 'puff' | 'rubber' | 'wood' | 'brass' | 'glass';

/** Sounds that last as long as what makes them: a motor, tyres that slide, the wind, the rain, the sea, a ball of steel on wood, on a rail of metal and under water. */
export type HeldSound = 'motor' | 'tyres' | 'wind' | 'rain' | 'waves' | 'rolling' | 'rail' | 'seabed';

/** What a game asks for on a screen held upright. docs/WIDE_SCREENS.md */
export interface UprightBox {
  /** Logical units: the width of the box, which then fills the stage; its height follows from the stage below the message. */
  readonly width: number;
  /** Logical units: the least height of that box. Under it, the game keeps `meta.view` as before. Absent: no least height. */
  readonly height?: number;
}

/** What a game asks for on a screen held flat. docs/WIDE_SCREENS.md */
export interface WideBox {
  /** Logical units. */
  readonly height: number;
  /** CSS pixels: the least width of the message, for a table that needs the room beside it. The usual one is 240. */
  readonly paper?: number;
  /** Logical units: what a lesson uses of that height. On a phone its box is then no higher, so that all is larger, and its sentence is beside the name of the game. */
  readonly lesson?: number;
}

export interface GameMeta {
  id: string;                       // equals the directory name
  title: string;                    // French UI title, original name
  boxLabel?: string;                // a short label over the box picture
  summary: string;                  // one French sentence
  learning: string;                 // educational intent, French
  rules: Words[];                   // short French rules; a pair says it for a finger, then for the keyboard: src/core/words.ts
  credits?: readonly { text: string; href: string }[];
  players: 1 | 2 | '1-2' | '1-4';
  view: { width: number; height: number }; // logical size, portrait friendly
  wide?: WideBox;                   // on a screen held flat the box is the whole stage; needs `fit` and `field`: docs/WIDE_SCREENS.md
  upright?: UprightBox;             // on a screen held upright the box is the usable stage below the message; needs `fit` and `field`: docs/WIDE_SCREENS.md
  around?: true;                    // in 2D too, an upright screen shows the place around the box: the canvas covers it, as with a scene
  options?: GameOption[];
  showcase?: ShowcaseSpec;
  categories?: readonly Category[]; // src/core/categories.ts
  educational?: boolean;            // teaches while playing; false when missing
  winsPerReward?: number;            // level wins grouped into one educational reward
  weight?: 'light' | 'large';       // light when missing: kept offline with the app; large: downloaded when the player asks
  parts?: {
    option: string;
    first?: string;
    only?: readonly string[];
    levels?: false;
    /** Additional files selected by a secondary option under one primary choice. Old primary values of these files select the same variant. */
    variants?: { option: string; parent: string; only: readonly string[] };
  }; // each choice of this option, or those of `only`, has a file parts/<value>.ts; `first` comes with the game
  levelPaths?: { mode: string; fixed: Readonly<Record<string, number>> }; // independent numbered paths, one per value of the mode option
  skins?: { option: string; only: readonly string[] }; // looks beside the first one: each choice of `only` has a file parts/<value>.ts too, never waited for. The option has no `when`
  energy?: Energy;                  // src/core/energy.ts; by category when missing
  transientRound?: true;            // no saved round or progress for this version of the game
  endless?: boolean;                // losing is the only end; the game then says when it is at rest
  fingers?: 2;                      // a second finger plays too; one is always enough. Not for a view that two fingers turn
  hands?: 'one';                    // one hand plays: a key ends the touch of a finger that is down, which is sent as `cancel`. Not with `fingers`
  /** Written by the shell, from src/games/<id>/look.ts. */
  look?: GameLook;
  draft?: true;                     // not finished: opens only by its direct link, and no list shows it
  tutorial?: TutorialStep[];        // three to six steps; without it, "Comment jouer" shows the rules
}

export interface Rect { x: number; y: number; width: number; height: number }

/** One step of the tutorial, played in the real game. */
export interface TutorialStep {
  text: string;                     // one French sentence, 60 characters at most
  keys?: string;                    // the same gesture with the keyboard, same limits, on a wide screen that was not touched last
  start?: TutorialScene;            // new game for this step; without it, the current game goes on
  target?: Rect;                    // what to point at, in logical units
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
  choices: { value: string; label: string; energy?: Energy; says?: string; ages?: readonly Age[] }[]; // energy: when this choice changes that of the game; says: one sentence shown under the row while it is chosen; ages: a look made for them, chosen already for a visit at that age. Never on a level
  default: string;
  remember?: true;                // remember this preference on the device between visits
  when?: { option: string; value: string }; // shown only while another option has this value
  rungs?: true;                    // a ladder: each choice is a level, named by its number, a little stronger than the one before
  beyond?: true;                   // a ladder that goes on past its last declared choice with positive integer values
  was?: Readonly<Record<string, string>>; // values of an earlier release, and the choice that each one is today
}

export interface GameContext {
  random(): number;                 // seeded; never use Math.random
  options: Readonly<Record<string, string>>;
  part?: unknown;                   // a game with `parts`: the default export of the file of the chosen one
  skin?: unknown;                   // a game with `skins`: the default export of the file of the chosen look. Missing: the first look, which `options` then names too
  later?(): Promise<unknown>;       // a game with a file later.ts: its default export, already on its way. Refused when it cannot come now; ask again
  prepared?: string;                // position to start from: a tutorial, a round to resume, the picture of the catalogue
  progress?: string;                // what the game kept from earlier rounds; '' the first time
  did?(action: string): void;       // tutorial only: names what the player has just achieved
  sound?(effect: SoundEffect, after?: number, note?: number, force?: number): void; // plays a sound with what has just become visible, or `after` seconds later; `note`: a scale step from 0 to 10, or a MIDI pitch for an instrument note; `force`: how hard a thing is hit, from 0 to 1, its whole level without it
  note?(instrument: PitchedEffect, pitch: number): (() => void) | undefined; // strikes a MIDI note and returns its damper
  hold?(sound: HeldSound, level: number, rate?: number): void; // to call in each `update`: how loud it is now, from 0 to 1, and its pitch, 1 as made. It dies away by itself once the calls stop
  beat?(): MusicBeat | null;        // for a drawing only: null when no music is heard (off, not started, refused by the browser, paused). No rule may read it
}

/** The music that is heard now. `place` is in beats from the start of the bar: 0 on its first beat, 1.5 between the second and the third. */
export interface MusicBeat { readonly tempo: number; readonly beats: number; readonly place: number }

/** The beat of the game, on its own clock: the music follows it, never the other way. `now` is in beats, whole on the beat, 0 on the first of a bar. */
export interface GamePulse { readonly tempo: number; now(): number }

export type Outcome = {
  result: 'won' | 'lost' | 'draw' | 'finished';
  score?: number;
  message: string;
  /** Earlier level wins carried by a save from before levels became individual rounds. */
  priorWins?: number;
};

/** The box of a game now, in logical units. */
export interface GameShape {
  readonly width: number;
  readonly height: number;
  /** The whole stage of a screen held flat, for a game with `meta.wide`. False: the box is `meta.view`. */
  readonly wide: boolean;
  /** The usable stage of a screen held upright, for a game with `meta.upright`: the stage below the message band, `width` units wide. Absent: the box is `meta.view`. */
  readonly upright?: boolean;
  /** CSS pixels per logical unit, for such an upright box: a height in units times this is its height on the screen. */
  readonly pixels?: number;
  /** How far down the pieces of the page go in the corners of a wide box: pause, score and message at the left, help and view at the right. */
  readonly over: { readonly left: number; readonly right: number };
}

/** A flat view whose file, later.ts, is not there yet. */
export interface LateView {
  readonly phase: 'coming' | 'failed';
  /** Nothing else can be shown: the round waits, with its clock. Else it goes on in 3D. */
  readonly held: boolean;
}

/** A game that goes from 3D to 2D and back inside the round. It always has a `render3d`, called only while 3D is shown. */
export interface GameView {
  readonly shown: ReadonlySignal<ShownView>;
  /** The player has turned the view away from its base: the shell offers to come back. */
  readonly moved: ReadonlySignal<boolean>;
  turn(event: ViewEvent): void;
  /** Shows a view at once, for instance when 3D cannot start. */
  show(view: '2d' | '3d'): void;
  /** For a flat view in later.ts: what is said while the player waits for it, or once it has not come. Null: nothing to say. */
  readonly late?: ReadonlySignal<LateView | null>;
  /** Asks for the flat view again. */
  ask?(): void;
}

/** The step of a round, all the time on screen: "Le fortin", 26 characters at most, and "2/4". A new object only when one of them changes. */
export interface Chapter { readonly name: string; readonly count: string }

/** `act` runs what a control of the panel does, as an input of the game: only during the round. */
export interface PanelProps { act(run: () => void): void }

/** An outline in 64 x 84, filled with `light` and lined with `shade`, both #rrggbb. */
export interface PlayerToken { readonly path: string; readonly light: string; readonly shade: string }

export interface GameInstance {
  status: ReadonlySignal<string>;           // French, shown and announced (aria-live)
  score: ReadonlySignal<number | null>;
  outcome: ReadonlySignal<Outcome | null>;  // non-null ends the round
  /** A missing file holds the start. A new round tries to fetch it again. */
  startError?: ReadonlySignal<string>;
  /** The accessible name of the board when the round has a player of its own. */
  boardLabel?: string;
  /** Stars earned in this round (0 to 3), recorded as soon as they are awarded. */
  stars?: ReadonlySignal<number>;
  hint?: ReadonlySignal<string>;            // French help of the moment, 60 characters at most, '' for none
  /** True while the scene itself writes what the status says: the page then keeps it for the screen readers, and shows the hint alone. */
  written?: ReadonlySignal<boolean>;
  task?(): Spoken;                          // for a `voice`: what is to be done now, said when the player asks; never an answer that the game does not show
  tension?: ReadonlySignal<number>;         // from 0, the start, to 1, the last moments: the music grows with it
  pulse?: GamePulse;                        // things of the game act on a beat: the music is set on it, at this tempo, which is the one of the music
  instrument?: PitchedEffect;              // the sampled instrument to load when this round starts
  place?: string;                           // where this round takes place, for a place that has its own music: `musicAt` in look.ts
  fit?(shape: GameShape): void;             // for `meta.wide` and `meta.upright`: before the first picture and after each change of shape; until then, `meta.view`
  field?(): readonly number[];              // for `meta.wide` and `meta.upright`: outline of what is played, convex, x and y in turn, in the box; not the scenery nor the buttons
  input(event: InputEvent): void;
  /** Optional opt-in controller stream, delivered before each 60 Hz `update` on opted-in instances. */
  gamepads?(frame: PadFrame): void;
  pause?(): void;                            // before the session releases held input
  update(dt: number): void;                 // seconds, fixed step 1/60
  atRest?(): boolean;                       // endless game: true while a round can stop without cutting a gesture
  between?(ahead: number): void;            // before a frame: the seconds since the last `update`, less than one step, for things that glide
  render(r: Renderer): void;                // draws only, no state change
  sceneRenderer?: typeof SceneRenderer;    // renderer of this round, when a part supplies its own
  render3d?(r3: Renderer3D): void;          // optional 3D scene under `render`, same rules
  target3d?(target: Rect): Rect | null;     // where the `target` of a tutorial step is now, seen in 3D or for another part; null: as it is
  chapter?: ReadonlySignal<Chapter>;        // a round told in steps: shown by the shell in the place of the name of the game
  view?: GameView;                          // only for a view that changes inside the round
  turn?: ReadonlySignal<0 | 1>;             // who plays, for two players in turn: 0 is the side that starts. Shown by the shell
  robot?: 0 | 1;                            // the one of the two that the computer plays, if any
  tokens?: readonly [PlayerToken, PlayerToken]; // the two of `turn` as this look draws them, in the place of the pawns of the site
  showLevels?: ReadonlySignal<boolean>;     // the player asked to return to the level map
  saves?: ReadonlySignal<string>;           // the round, in the format of `ctx.prepared`; '' until there is something to keep. The shell keeps the latest one on the device
  progress?: ReadonlySignal<string>;        // what outlives the round, 2 kB at most. The shell keeps it until the player erases it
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
  prepared?: string;                // position shown, given to `create` as `ctx.prepared`. `play` starts from there
  area?: { x: number; y: number; size: number }; // square of the view to show; default: the largest one, centred
  play?(round: CoverRound): void;   // default: a few inputs that suit most games
  /** Draws the box of the game, in solid things: runs when the site is built. Default: its 2D view, as a board on a table. */
  box?(kit: BoxKit): void;
}

/** Whether the game asks for a scene now. */
export const showsScene = ({ view, render3d }: Pick<GameInstance, 'view' | 'render3d'>): boolean =>
  (view ? view.shown.peek() !== '2d' : render3d !== undefined);

export type RoundOptions = Readonly<Record<string, string>>;

export interface GameSelection {
  Panel: ComponentType<{
    entry: string;
    options: RoundOptions;
    age?: Age;
    gamepads?: GamepadChooser;
    onClose(): void;
    onStart(options: RoundOptions): boolean;
  }>;
  initial?(id: string): string;
  end?(options: RoundOptions, open: (entry: string, options: RoundOptions) => void, start: (options: RoundOptions) => boolean):
    ComponentChildren;
}

export interface GameModule {
  meta: GameMeta;
  create(ctx: GameContext): GameInstance;
  /** Whether a round with these options is available in this visit. */
  canStart?(options: RoundOptions): boolean;
  /** Returns the loaded module with stable presentation and choices for this age variant. */
  forAge?(age: Age | undefined, loaded: GameModule): GameModule;
  createShowcase?(): ShowcaseView;
  /** An optional chooser loaded after the game's start page. */
  selection?: {
    options: readonly string[];
    /** These options require the chooser to set several values together. */
    panelOnly?: readonly string[];
    ready?: ReadonlySignal<GameSelection | undefined>;
    /** False: the round starts with these options, and the choices shown and kept for later rounds stay as they were. Absent: they are remembered. */
    rememberSelection?(options: RoundOptions): boolean;
  };
  cover?: GameCover;
  /** The shared 3D renderer, for a game with a `render3d`: its import puts it among the files of the game. A 2D game does without. */
  scene?: typeof SceneRenderer;
  /** Given by the shell to a game with a file later.ts: src/shell/games.ts. */
  later?: GameContext['later'];
  /** What the page of the game says of the progress that the device keeps: one sentence, or '' for nothing. */
  kept?(progress: string): string;
  /** Option values of ladder rungs already won according to `progress` (`<value>` or `<region>/<value>`). */
  wonRungs?(progress: string): readonly string[];
  /** Updates the options of a saved round before the shell resumes it. */
  restoreRound?(options: Readonly<Record<string, string>>, position: string): Readonly<Record<string, string>>;
  /** The mode to show when there is no round to resume. */
  lastLevelMode?(progress: string): string | undefined;
  /** The shared voice, src/voice/voice.ts, with what it says at the start of a round. Its import puts it among the files of the game: docs/VOICE.md. */
  voice?: { readonly create: typeof createVoice; readonly start: Spoken };
  /** Opt-in local controller channel (up to 4 standard pads). Its import puts it among the files of the game, never the shell. */
  gamepads?: GamepadsCapability;
}

export interface ShowcaseBar {
  readonly id: string;
  readonly label: string;
  readonly base: number;   // 0..1
  readonly delta?: number; // -0.25..+0.25
}

export interface ShowcaseItem {
  readonly value: string;
  readonly make?: string;
  readonly family?: string;
  readonly tagline?: string;
  readonly bars?: readonly ShowcaseBar[];
  readonly credits?: readonly { role: string; title: string; by: string; author: string; source: string; licence: string; changes: string }[];
}

/** All the choices belong to the usual start form. A level may start on another rung without becoming an age-specific look. */
export interface ShowcaseSpec {
  readonly option: string;
  readonly paintOption?: string;
  readonly tuneOptions?: readonly string[];
  readonly pitchDeg?: number;
  readonly spinRadPerSec?: number;
  readonly rows?: readonly string[];
  readonly labelRows?: boolean;
  readonly defaults?: Partial<Record<Age, Readonly<Record<string, string>>>>;
}

export interface ShowcaseView {
  /** An asynchronously loaded preview can ask for a redraw even with motion reduced. */
  changed?: ReadonlySignal<number>;
  /** Pose.angle is the Y-axis rotation in radians from the model’s unrotated heading. */
  draw3d(r3: Renderer3D, options: Readonly<Record<string, string>>, pose: Pose): void;
  draw2d(r: Renderer, options: Readonly<Record<string, string>>, angle: number): void;
  describe(options: Readonly<Record<string, string>>, age: Age): ShowcaseItem;
  /** A picture in place of the visible label. The radio keeps its accessible name. */
  drawChoice?(r: Renderer, option: string, value: string): void;
  dispose?(): void;
}
