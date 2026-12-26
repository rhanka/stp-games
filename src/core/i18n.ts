/** The two languages of the site. French comes first: a test, or a script without a page, speaks French. */
export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The same thing in both languages. A missing or an extra key fails the type check. */
export type Translated<T> = Readonly<Record<Language, T>>;

/**
 * The language of this page, all its life: another choice loads the page again. So a text can be read once, at the top of a module.
 * src/start.ts sets it before any text is read.
 */
export let language: Language = 'fr';
export function speak(chosen: Language) {
  language = chosen;
}

/** The locale of dates, sizes and alphabetical order. */
export const locale = () => ({ fr: 'fr-FR', en: 'en-GB' })[language];

const numbers: Partial<Record<Language, Intl.NumberFormat>> = {};
/** A number grouped by thousands: narrow no-break space in French, comma in English. */
export const formatNumber = (value: number) => (numbers[language] ??= new Intl.NumberFormat(locale())).format(value);

/**
 * The texts in the language of the page. A file ends with `export const texts = spoken({ fr, en });`. In a build, those of the shell come
 * in a file for each language, and the page loads one of them: src/shell/build/languages.ts looks for this very form.
 */
export const spoken = <T>(both: Translated<T>): T => both[language];

const told = new Map<string, unknown>();
/** In a build: keeps what the file of the language holds, by the name of its source. */
export function tell(name: string, texts: unknown) {
  told.set(name, texts);
}
export function toldOf<T>(name: string): T {
  if (!told.has(name)) throw new Error(`The texts of ${name} are read before they are loaded`);
  return told.get(name) as T;
}
