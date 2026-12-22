import type { ReadonlySignal } from '@preact/signals';
import type { Renderer } from '../gl/types';

export type { ReadonlySignal, Renderer };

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
  choices: { value: string; label: string }[];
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
  render(r: Renderer): void;                // draws only, no state change
  dispose(): void;
}

export interface GameModule { meta: GameMeta; create(ctx: GameContext): GameInstance }
