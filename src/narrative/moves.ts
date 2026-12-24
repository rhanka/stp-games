/** From what a scenario says of a gesture to what the page plays. */
import type { Move, Question, Scenario, Step, Text } from './format';

export type Gesture =
  /** Look closer: a picture on the whole sheet. */
  | { readonly kind: 'look'; readonly text?: Text; readonly picture: string; readonly alt: Text }
  /** Turn a wheel, a crank or a key, so many times. */
  | { readonly kind: 'turn'; readonly text?: Text; readonly turns: number }
  /** Move a light over a picture until each hidden thing has been seen, or a thing to the only place to find. */
  | { readonly kind: 'search'; readonly how?: Move['how']; readonly from: { readonly x: number; readonly y: number }; readonly text?: Text; readonly picture: string; readonly alt: Text; readonly finds: NonNullable<Move['finds']> }
  | { readonly kind: 'listen'; readonly text?: Text; readonly notes: NonNullable<Move['notes']>; readonly watch?: true }
  /** Move things and a lamp until their shadows draw a shape: src/shadows/. */
  | { readonly kind: 'shadow'; readonly text?: Text; readonly stage: string; readonly by: 'shadow' | 'walls' };

/** Its name in the gestures of a title. */
export const nameOf = (gesture: Exclude<Gesture, { kind: 'look' }>) => (gesture.kind === 'search' ? gesture.how ?? 'light' : gesture.kind === 'shadow' ? gesture.by : gesture.kind);

export const turnsOf = ({ kind, right }: Move): number | null =>
  (kind === 'set' && typeof right === 'object' && right !== null && 'turns' in right && typeof right.turns === 'number' ? right.turns : null);

/** Null for a step that is played with the plain control. */
export function gestureOf({ play }: Scenario, { id, ask }: Step): Gesture | null {
  const move = play?.moves?.[id];
  if (!move || ask) return null;
  const { kind, text, picture, alt, finds, notes, how, from = { x: 50, y: 49 }, watch, stage, waits } = move;
  const turns = turnsOf(move);
  if (turns !== null) return { kind: 'turn', text, turns };
  if (kind === 'look' && picture && alt) return { kind: 'look', text, picture, alt };
  if (kind === 'move' && picture && alt && finds) return { kind: 'search', text, picture, alt, finds, how, from };
  if (kind === 'shadow' && stage) return { kind: 'shadow', text, stage, by: waits ? 'walls' : 'shadow' };
  return kind === 'listen' && notes ? { kind: 'listen', text, notes, watch } : null;
}

/** The control of a question. Null for the plain one: a slot, then its option. */
export function controlOf({ look, once, options, slots }: Question, move?: Move): 'dials' | 'discs' | 'order' | 'beats' | 'trace' | 'overlay' | null {
  if (look === 'dials') return move?.control ? 'discs' : 'dials';
  if (look === 'order') return once && options?.length === slots.length && slots.every((slot) => !slot.options) ? 'order' : null;
  return look === 'beats' || look === 'trace' || look === 'overlay' ? look : null;
}
