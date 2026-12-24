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
  /** Length announced to the player. */
  minutes: number;
  players: 1 | '1-2';
  credit?: Text;
  roles?: Named[];
  people?: (Named & { says?: Paragraph[] })[];
  quests?: Quest[];
  chapters: { id: string; title: Text; roam?: true }[];
  start: string;
  facts: Record<string, Fact>;
  bag?: Step[];
  scenes: Scene[];
  play?: Staging;
}

/** How the scenario is played: what the screen adds to its texts. */
export interface Staging {
  format: 1;
  clock?: Clock;
  /** Places that fill the page: the player leaves them by their own step only, and does not come back. */
  page?: string[];
  /** Steps some way into the story: the texts that can only be read once one of them is done come in a second file, which keeps the first one small. */
  after?: string[];
  /** A good moment for a break, and what is said there. */
  rest?: { scene: string; text: Text };
  /** Weathers that the player opens in the whole house, one at a time, as often as wanted: facts of the type `memory`, with a name. To own one is to reach all that it shows. */
  airs?: string[];
  /** What the hand does, by step. */
  moves?: Record<string, Move>;
  /** Places where things lie under a lamp, and are turned, opened and put together: src/narrative/gestures/Bench.tsx. */
  benches?: Record<string, BenchThing[]>;
  /** Written by the build, never by hand: the steps after which the texts of the later file are needed. */
  cut?: string[];
}

/** A thing of a bench. What the hand does on it are the steps of the place: each one is on one thing. */
export interface BenchThing {
  id: string;
  name: Text;
  /** Not under the lamp before. */
  needs?: Condition;
  /** What is seen on the front, the right side, the back, the left side and the top, in words. */
  faces: Paragraph[][];
  /** On which face each step is, from 0. `until`: once it is done, this step is there until that one is done too, itself or another. Else it stays, to be read again. */
  on: Record<string, { face: number; until?: string }>;
}

export interface Clock {
  /** `none`: the page of the game opens on the mode without the clock. */
  start: 'countdown' | 'none';
  /** What the clock counts down from. */
  minutes: number;
  /** Where time does not count: `scene:<id>`. It never counts in a pause, on a hidden page and at the ending. */
  stops?: readonly string[];
  /** Minutes for a wrong answer, for a thing that does not fit a step, and for two things that do not go together. */
  penalty: { readonly answer: number; readonly object: number; readonly pair: number };
  /** Minutes for each rung of a hint. */
  hint: readonly [number, number, number];
  /** The most that one step can cost, hints included. */
  most?: number;
  /** One sentence for the end, instead of a rank. */
  end?: { readonly inTime: Text; readonly over: Text };
  /** What takes the place of these members at the easy level. */
  easy?: Partial<Pick<Clock, 'penalty' | 'hint'>>;
}

/**
 * What the hand does before a step counts. `gesture`, `parts`, `right`, `sees` and `hears` can be notes for who builds; the page uses the
 * members below them. A move without any of these is played with the plain control: the slots of the question, or one button.
 */
export interface Move {
  kind: 'combine' | 'set' | 'code' | 'look' | 'move' | 'listen' | 'shadow';
  gesture?: string;
  parts?: string[];
  /** For `set`: `{ turns }`, one to six turns of a wheel, a crank or a key. */
  right?: unknown;
  sees?: string;
  hears?: string;
  /** Said during the gesture. */
  text?: Text;
  /** For `look` and `move`: what is seen closer. */
  picture?: string;
  alt?: Text;
  /** For `move`: what the light must find in the picture. `x` and `y` go from 0 to 100. */
  finds?: { x: number; y: number; name: Text }[];
  /** For `move`: the thing goes to the place found instead of a light, by the hand (`reach`) or thrown from `from` (`throw`). */
  how?: 'reach' | 'throw' | 'wipe';
  from?: { x: number; y: number };
  /** For `listen`: the sequence, which is also shown. */
  notes?: (Tone | 'rest')[];
  /** For `listen`: a light and not a sound. */
  watch?: true;
  /** For the options of a question in `beats`, in their order. Without it: long, then short. */
  tones?: Tone[];
  /** For taps: what is left once the open ones have emptied theirs, shown when all the clues are known. */
  weighs?: { full: number; of: Record<string, number> };
  /** For a question in `dials`: discs or handles that a finger turns, in the place of the drums. The icons are those of the options, or of the slots. */
  control?: 'discs' | 'taps';
  /** For `shadow`: which shadow of the title has to be made. */
  stage?: string;
  /** Its stage comes with laterGestures.ts, under the name `walls`, and not with the game under the name `shadow`. */
  waits?: true;
  /** What takes the place of these members at the easy level. */
  easy?: Partial<Pick<Move, 'stage'>>;
}

export type Tone = 'long' | 'short' | 'low' | 'middle' | 'high';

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
  /** What takes the place of these members at the easy level. */
  easy?: Partial<Pick<Fact, 'text' | 'decor'>>;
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
export interface Paragraph extends Text { readonly when?: Condition; readonly unless?: Condition; readonly by?: string; /** Told while this weather is open: `Staging.airs`. */ readonly air?: string }

export interface Step {
  id: string;
  label: Text;
  needs?: Condition;
  locked?: Text;
  /** Done only while this weather is open: `Staging.airs`. `still` is said under any other. */
  air?: string;
  still?: Text;
  with?: string;
  choice?: string;
  uses?: string[];
  ask?: Question;
  reply?: Paragraph[];
  gives?: string[];
  to?: string;
  wrong?: Text;
  hints?: [Text, Text, Text];
  sign?: Sign;
  /** What takes the place of these members at the easy level: a shorter way to the same end. */
  easy?: Partial<Pick<Step, 'ask' | 'hints' | 'wrong' | 'reply' | 'gives'>>;
  /** Not there at the easy level, nor what it alone gives: nothing asks for them there. */
  hard?: true;
}

export type Sign = 'leaf' | 'star' | 'boat' | 'key' | 'moon' | 'fish' | 'bell' | 'cloud';

export type Look = 'dials' | 'pick' | 'order' | 'beats' | 'sentence' | 'plan' | 'trace' | 'overlay';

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
  /** For the look `trace`: where each option is, in hundredths of a square. */
  at?: Record<string, [number, number]>;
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
