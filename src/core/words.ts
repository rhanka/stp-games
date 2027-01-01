import { signal } from '@preact/signals';

/** What the player has just used. */
export type InputKind = 'touch' | 'mouse' | 'keys';

const touchFirst = () => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
/** Before anything is pressed, a touch screen speaks of touch. */
export const inputKind = signal<InputKind>(touchFirst() ? 'touch' : 'mouse');

/** One text for everybody, or the same help for a finger, then for the keyboard. In a list of rules, '' leaves one of them out. */
export type Words = string | readonly [touch: string, keys: string];

/** The words for the last kind of input. The mouse has those of the finger. Read it again to follow the player: at each step of a game. */
export const worded = (words: Words): string => (typeof words === 'string' ? words : words[inputKind.value === 'keys' ? 1 : 0]);

/** The rules to show. A touch screen says nothing of the keyboard; whoever has a mouse has both in front of them. */
export function rulesFor(rules: readonly Words[], kind: InputKind = inputKind.value): string[] {
  return rules.flatMap((rule) => (typeof rule === 'string' ? [rule] : kind === 'touch' ? [rule[0]] : kind === 'keys' ? [rule[1]] : rule)).filter(Boolean);
}

/** French has a space before these signs: it must not break, or a line could start with one of them. Nor does that of an hour: « 11 h » and « 23 h 12 ». */
export const tied = (text: string): string => text.replace(/ (?=[:;!?»])|(?<=«) |(?<=\d) (?=h(?!\p{L}))|(?<=\d h) (?=\d)/gu, '\u00a0');

/** A number and its unit, which stay on the same line. */
export const measured = (value: string, unit: string): string => `${value}\u00a0${unit}`;

/** Han characters and the wide punctuation and fullwidth forms used beside them. */
export const isWide = (character: string): boolean => /[\p{Script=Han}\u3000-\u303f\uff01-\uff60]/u.test(character);

/** Width relative to a Latin letter. Some limits count code points instead of code units. */
export function visualUnits(text: string, codePoints = false): number {
  let units = 0;
  for (const character of text) units += isWide(character) ? 1.85 : codePoints ? 1 : character.length;
  return units;
}
