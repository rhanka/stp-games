import { signal } from '@preact/signals';
import type { GameMeta } from './contract';

/** French comes first: it is the default, and the language of a text that is not translated yet. */
export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The same thing in every language. A missing or an extra key fails the type check. */
export type Translated<T> = Readonly<Record<Language, T>>;

/** A text for the player. A plain string is French only: accepted while the games migrate. */
export type Text = string | Translated<string>;

/** Language of the interface. The shell sets it; a game reads `ctx.language` instead. */
export const language = signal<Language>('fr');

export const textIn = (text: Text, chosen: Language): string => (typeof text === 'string' ? text : text[chosen]);

/** Every text of the metadata, in the order of the game page. */
export function metaTexts({ title, summary, learning, rules, options = [] }: GameMeta<Text>): Text[] {
  const labels = options.flatMap((option) => [option.label, ...option.choices.map((choice) => choice.label)]);
  return [title, summary, ...labels, ...rules, learning];
}

/** The language in which a game speaks: French until all its metadata is translated. */
export function gameLanguage(meta: GameMeta<Text>, chosen: Language): Language {
  return metaTexts(meta).every((text) => typeof text !== 'string') ? chosen : 'fr';
}

/** The metadata in one language. Follows any structure, so that a new text field needs no change here. */
export function localize(meta: GameMeta<Text>, chosen: Language): GameMeta {
  const visit = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(visit);
    if (typeof value !== 'object' || value === null) return value;
    if (LANGUAGES.every((key) => key in value)) return (value as Translated<string>)[chosen];
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, visit(item)]));
  };
  return visit(meta) as GameMeta;
}

export interface Format {
  /** `5 760` in French, `5,760` in English. */
  number(value: number): string;
  /** The number, then the noun that agrees with it: `count(0, { one: 'point', other: 'points' })`. */
  count(value: number, noun: { one: string; other: string }): string;
  /** Builds a formatter at each call: not for `render`. */
  date(value: Date | number, options?: Intl.DateTimeFormatOptions): string;
}

function createFormat(chosen: Language): Format {
  const numbers = new Intl.NumberFormat(chosen);
  const plurals = new Intl.PluralRules(chosen);
  return {
    number: (value) => numbers.format(value),
    // French has a third form, for millions; no noun here needs it.
    count: (value, { one, other }) => `${numbers.format(value)} ${plurals.select(value) === 'one' ? one : other}`,
    date: (value, options) => new Intl.DateTimeFormat(chosen, options).format(value),
  };
}

export const formats: Translated<Format> = { fr: createFormat('fr'), en: createFormat('en') };
