import type { ReadonlySignal } from '@preact/signals';
import type { Renderer } from '../gl/types';
import type { Language, Text } from './i18n';

export type { Language, ReadonlySignal, Renderer, Text };

export type Action = 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary';
export type InputEvent =
  | { type: 'action'; action: Action; phase: 'down' | 'up' }
  | { type: 'pointer'; phase: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number } // logical units
  | { type: 'swipe'; direction: 'up' | 'down' | 'left' | 'right' };

/** `GameMeta<Text>` is what a game declares; `GameMeta` is the same in one language, as the shell shows it. */
export interface GameMeta<T = string> {
  id: string;                       // equals the directory name
  title: T;                         // original name
  summary: T;                       // one sentence
  learning: T;                      // educational intent
  rules: T[];                       // short rules
  players: 1 | 2 | '1-2';
  view: { width: number; height: number }; // logical size, portrait friendly
  options?: GameOption<T>[];
}

export interface GameOption<T = string> {
  id: string;
  label: T;
  choices: { value: string; label: T }[];
  default: string;
  when?: { option: string; value: string }; // shown only while another option has this value
}

export interface GameContext {
  random(): number;                 // seeded; never use Math.random
  options: Readonly<Record<string, string>>;
  language: ReadonlySignal<Language>; // can change during a round
}

export type Outcome = { result: 'won' | 'lost' | 'draw' | 'finished'; score?: number; message: string };

export interface GameInstance {
  status: ReadonlySignal<string>;           // in ctx.language, shown and announced (aria-live)
  score: ReadonlySignal<number | null>;
  outcome: ReadonlySignal<Outcome | null>;  // non-null ends the round
  input(event: InputEvent): void;
  update(dt: number): void;                 // seconds, fixed step 1/60
  render(r: Renderer): void;                // draws only, no state change
  dispose(): void;
}

export interface GameModule { meta: GameMeta<Text>; create(ctx: GameContext): GameInstance }
