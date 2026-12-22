import type { ReadonlySignal } from '@preact/signals';
import type { Renderer } from '../gl/types';
import type { Renderer3D } from '../gl3d/types';
import type { Category } from './categories';

export type { Category, ReadonlySignal, Renderer, Renderer3D };

export type Action = 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary';
export type InputEvent =
  | { type: 'action'; action: Action; phase: 'down' | 'up' }
  | { type: 'pointer'; phase: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number } // logical units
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
}

export interface GameOption {
  id: string;
  label: string;
  choices: { value: string; label: string }[];
  default: string;
  when?: { option: string; value: string }; // shown only while another option has this value
}

export interface GameContext {
  random(): number;                 // seeded; never use Math.random
  options: Readonly<Record<string, string>>;
}

export type Outcome = { result: 'won' | 'lost' | 'draw' | 'finished'; score?: number; message: string };

export interface GameInstance {
  status: ReadonlySignal<string>;           // French, shown and announced (aria-live)
  score: ReadonlySignal<number | null>;
  outcome: ReadonlySignal<Outcome | null>;  // non-null ends the round
  input(event: InputEvent): void;
  update(dt: number): void;                 // seconds, fixed step 1/60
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
