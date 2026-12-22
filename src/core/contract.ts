import type { ReadonlySignal } from '@preact/signals';
import type { Renderer } from '../gl/types';
import type { Renderer3D } from '../gl3d/types';

export type { ReadonlySignal, Renderer, Renderer3D };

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

export interface GameModule { meta: GameMeta; create(ctx: GameContext): GameInstance }
