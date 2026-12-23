/** The format of a scenario: docs/NARRATIVE.md explains each member. */
import type { Translated } from '../core/i18n';

export type Text = Translated<string>;

/** Everything in the list must be true. A group asks for some of its facts only. */
export type Condition = readonly (string | { readonly count: number; readonly of: readonly string[] })[];

export type Kind = 'escape' | 'investigation' | 'story' | 'adventure';

export interface Named { readonly id: string; readonly name: Text; readonly text: Text }

export interface Scenario {
  format: 1;
  id: string;
  version: number;
  kind: Kind;
  title: Text;
  goal: Text;
  age: number;
  /** Length announced to the player, and what the clock counts down from. */
  minutes: number;
  players: 1 | '1-2';
  /** The minutes that a mistake or a hint costs. Without it, those of the age: `priceOf` in clock.ts. */
  clock?: Clock;
  credit?: Text;
  roles?: Named[];
  people?: (Named & { says?: Paragraph[] })[];
  quests?: Quest[];
  chapters: { id: string; title: Text; roam?: true }[];
  start: string;
  facts: Record<string, Fact>;
  bag?: Step[];
  scenes: Scene[];
}

export interface Clock {
  /** Whether the clock is chosen when the page of the game opens. */
  start: 'on' | 'off';
  /** Minutes for a wrong answer, or a thing that does not fit a step. */
  wrong: number;
  /** Minutes for two things of the bag that do not go together. */
  mismatch: number;
  /** Minutes for each rung of a hint. */
  hints: readonly [number, number, number];
}

export interface Quest extends Named { readonly start?: Condition; readonly done: Condition }

export interface Fact {
  type: 'thing' | 'clue' | 'memory';
  name?: Text;
  text?: Text;
  by?: string;
  role?: string;
  until?: string;
  sound?: string;
  decor?: true;
}

export interface Scene {
  id: string;
  chapter: string;
  name?: Text;
  role?: string;
  needs?: Condition;
  room?: string;
  hints?: [Text, Text, Text];
  closed?: Record<string, Text>;
  picture?: string;
  alt?: Text;
  text: Paragraph[];
  gives?: string[];
  steps?: Step[];
  ending?: 'success' | 'other';
}

/** Negative conditions exist here only: they change what is told, never what can be done. */
export interface Paragraph extends Text { readonly when?: Condition; readonly unless?: Condition; readonly by?: string }

export interface Step {
  id: string;
  label: Text;
  needs?: Condition;
  locked?: Text;
  with?: string;
  choice?: string;
  uses?: string[];
  ask?: Question;
  /** What the hand does before the step counts. It hides nothing that is needed and costs nothing: the proof does not depend on it. */
  gesture?: Gesture;
  reply?: Paragraph[];
  gives?: string[];
  to?: string;
  wrong?: Text;
  hints?: [Text, Text, Text];
  sign?: Sign;
}

export type Sign = 'leaf' | 'star' | 'boat' | 'key' | 'moon' | 'fish' | 'bell' | 'cloud';

export type Gesture =
  /** Look closer: a picture on the whole sheet. */
  | { readonly kind: 'look'; readonly text: Text; readonly picture: string; readonly alt: Text }
  /** Turn a wheel, a crank or a key, so many times. */
  | { readonly kind: 'turn'; readonly text: Text; readonly turns: number }
  /** Move a light, or a hand, over a picture until each hidden thing has been seen. `x` and `y` go from 0 to 100. */
  | { readonly kind: 'search'; readonly text: Text; readonly picture: string; readonly alt: Text; readonly finds: readonly { readonly x: number; readonly y: number; readonly name: Text }[] }
  /** Listen to a sequence, which is also shown. */
  | { readonly kind: 'listen'; readonly text: Text; readonly notes: readonly ('long' | 'short' | 'rest')[] };

export type Look = 'dials' | 'pick' | 'order' | 'beats' | 'sentence' | 'plan';

/** One option for each slot. */
export type Answer = Readonly<Record<string, string>>;

/** A row of slots to fill with options. Every puzzle with an answer is one of these. */
export interface Question {
  look: Look;
  text: Text;
  slots: { id: string; label?: Text; options?: string[] }[];
  options?: string[];
  words?: Record<string, Text>;
  once?: true;
  answer: Answer;
  also?: Answer[];
  from: string[];
  rules?: Rule[];
}

export interface Rule {
  clues: string[];
  text: Text;
  is?: Record<string, string>;
  not?: Record<string, string[]>;
  before?: [string, string];
  next?: [string, string];
}
