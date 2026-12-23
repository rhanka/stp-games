import type { ReadonlySignal } from '@preact/signals';
import type { Renderer } from '../gl/types';
import type { Renderer3D } from '../gl3d/types';
import type { Category } from './categories';
import type { Energy } from './energy';

export type { Category, Energy, ReadonlySignal, Renderer, Renderer3D };

export type Action = 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary';
export type InputEvent =
  | { type: 'action'; action: Action; phase: 'down' | 'up' }
  /** Logical units. `finger` only in a game that declares `fingers`: the number of a finger stays the same until it leaves. */
  | { type: 'pointer'; phase: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number; finger?: 0 | 1 }
  | { type: 'swipe'; direction: 'up' | 'down' | 'left' | 'right' };

export interface GameMeta {
  id: string;                       // equals the directory name
  title: string;                    // French UI title, original name
  summary: string;                  // one French sentence
  learning: string;                 // educational intent, French
  rules: string[];                  // short French rules
  players: 1 | 2 | '1-2';
  view: { width: number; height: number }; // logical size, portrait friendly
  options?: GameOption[];
  categories?: readonly Category[]; // src/core/categories.ts
  educational?: boolean;            // teaches while playing; false when missing
  weight?: 'light' | 'large';       // light when missing: kept offline with the app; large: downloaded when the player asks
  energy?: Energy;                  // src/core/energy.ts; by category when missing
  endless?: boolean;                // losing is the only end; the game then says when it is at rest
  fingers?: 2;                      // a second finger plays too; one is always enough. Not for a view that two fingers turn
  draft?: true;                     // not finished: opens only by its direct link, and no list shows it
  tutorial?: TutorialStep[];        // three to six steps; without it, "Comment jouer" shows the rules
}

export interface Rect { x: number; y: number; width: number; height: number }

/** One step of the tutorial, played in the real game. */
export interface TutorialStep {
  text: string;                     // one French sentence, 60 characters at most
  keys?: string;                    // the same gesture with the keyboard, same limits, shown on wide screens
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
  choices: { value: string; label: string; energy?: Energy }[]; // energy: when this choice changes that of the game
  default: string;
  when?: { option: string; value: string }; // shown only while another option has this value
}

export interface GameContext {
  random(): number;                 // seeded; never use Math.random
  options: Readonly<Record<string, string>>;
  prepared?: string;                // tutorial only: position to start from
  did?(action: string): void;       // tutorial only: names what the player has just achieved
}

export type Outcome = { result: 'won' | 'lost' | 'draw' | 'finished'; score?: number; message: string };

export interface GameInstance {
  status: ReadonlySignal<string>;           // French, shown and announced (aria-live)
  score: ReadonlySignal<number | null>;
  outcome: ReadonlySignal<Outcome | null>;  // non-null ends the round
  hint?: ReadonlySignal<string>;            // French help of the moment, 60 characters at most, '' for none
  input(event: InputEvent): void;
  update(dt: number): void;                 // seconds, fixed step 1/60
  atRest?(): boolean;                       // endless game: true while a round can stop without cutting a gesture
  render(r: Renderer): void;                // draws only, no state change
  render3d?(r3: Renderer3D): void;          // optional 3D scene under `render`, same rules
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
  area?: { x: number; y: number; size: number }; // square of the view to show; default: the largest one, centred
  play?(round: CoverRound): void;   // default: a few inputs that suit most games
}

export interface GameModule { meta: GameMeta; create(ctx: GameContext): GameInstance; cover?: GameCover }
