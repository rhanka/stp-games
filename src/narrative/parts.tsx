/** What the panel and the gestures share: src/narrative/gestures/ holds one file for each, and a title names those that its story needs. */
import type { ComponentType } from 'preact';
import type { InputEvent, PanelProps, Renderer } from '../core/contract';
import { tied } from '../core/words';
import type { Answer, Move, Paragraph, Question, Step } from './format';
import type { Table } from './game';
import type { Gesture } from './moves';
import type { Seen } from './picture';
import { spokenText } from './texts';

/** Units of the picture for one arrow key. */
export const STEP = 12;

export const say = (text: Parameters<typeof spokenText>[0]) => tied(spokenText(text));

export interface Props extends PanelProps { table: Table }

export function Drawing({ table, id }: { table: Table; id: string }) {
  const path = table.icons[id];
  return path ? <svg class="n-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg> : null;
}

/** The control of a question. */
export interface AskProps extends Props { move?: Move; step: Step; ask: Question; answer: Answer; change(answer: Answer): void; nameOf(option: string): string }

/** What the open taps leave, in tonnes. */
export const leftOf = ({ full, of }: NonNullable<Move['weighs']>, ask: Question, answer: Answer): number =>
  ask.slots.reduce((sum, { id, options }) => (answer[id] === (options ?? ask.options)?.[0] ? sum : sum - of[id]), full);

export type SheetProps<Kind extends Gesture['kind']> = Props & { gesture: Extract<Gesture, { kind: Kind }> };
export type Search = Extract<Gesture, { kind: 'search' }>;

/** A gesture made in the picture itself, from the opening of its sheet to its end: all of `finds` is in `table.found`. In the units of the picture. */
export interface Playing {
  /** By a finger, or by the arrows. */
  moveTo(x: number, y: number): void;
  finger(event: Extract<InputEvent, { type: 'pointer' }>, x: number, y: number): void;
  update?(dt: number): void;
  /** What the picture has to draw of it. */
  seen?(): Seen['move'];
  /** Over the picture. */
  draw?(r: Renderer, time: number): void;
  /** How it is done. */
  hint(): string;
  /** How far it is, for who does not see it. */
  told(): string;
  /** What the sheet offers beside the picture. */
  button?: { readonly label: string; isBusy(): boolean; press(): void };
}

export interface BenchProps extends Props {
  open(id: string, run: () => void): void;
  /** The words of the place: `page` in the place of its own text. */
  Told: ComponentType<{ table: Table; page?: readonly Paragraph[] }>;
}

export interface Gestures {
  /** Not a gesture of a step: the places of `play.benches`. */
  readonly bench?: ComponentType<BenchProps>;
  /** Not a gesture of a step: the row of the weathers, for a story with `play.airs`. */
  readonly airs?: ComponentType<Props>;
  readonly turn?: ComponentType<SheetProps<'turn'>>;
  readonly listen?: ComponentType<SheetProps<'listen'>>;
  /** It holds the shadows of the story: src/narrative/gestures/Shadow.tsx. */
  readonly shadow?: ComponentType<SheetProps<'shadow'>>;
  readonly walls?: ComponentType<SheetProps<'shadow'>>;
  readonly light?: (table: Table, gesture: Search) => Playing;
  readonly reach?: (table: Table, gesture: Search) => Playing;
  readonly throw?: (table: Table, gesture: Search) => Playing;
  readonly wipe?: (table: Table, gesture: Search) => Playing;
  readonly dials?: ComponentType<AskProps>;
  readonly discs?: ComponentType<AskProps>;
  readonly order?: ComponentType<AskProps>;
  readonly beats?: ComponentType<AskProps>;
  readonly trace?: ComponentType<AskProps>;
  /** It shows drawings of the story: each title that has the look brings its own. */
  readonly overlay?: ComponentType<AskProps>;
}
