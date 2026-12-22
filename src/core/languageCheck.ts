/** Checks the two languages of a game by playing it. For test files only. */
import { signal } from '@preact/signals';
import type { GameModule, Language, Text } from './contract';
import { gameLanguage, LANGUAGES, metaTexts, type Translated } from './i18n';
import { createRandom, randomInt } from './random';
import { advance, createRecordingRenderer, createTestContext, press, tap } from './testing';

/** Longest status that fits on one line at 360 px, in characters. */
export const STATUS_LIMIT = 38;

const FRENCH_WORDS = new Set(
  ('à au aux avec ce ces cette choisissez dans de des du elle elles en encore est et gagné glissez il ils jouez la le les leur '
    + 'mais ne niveau nous ou où partie pas perdu pour qui que sa ses sont sur touchez trop un une vos votre vous').split(' '),
);

/** True for French words, accents, elisions ("l’eau") and the space before a colon or an exclamation mark. */
export function looksFrench(text: string): boolean {
  if (/[àâçéèêëîïôùûœ«»]|\s[:;!?]|(?<!\p{L})(?:[cdjlmnst]|qu)[’'](?=\p{L})/iu.test(text)) return true;
  return (text.toLowerCase().match(/\p{L}+/gu) ?? []).some((word) => FRENCH_WORDS.has(word));
}

/** Two words or more: "Score 5" or "Pause" can be the same in both languages, a sentence cannot. */
const isSentence = (text: string) => (text.match(/\p{L}{2,}/gu) ?? []).length > 1;

const length = (text: string) => [...text].length;

export const isTranslated = ({ meta }: GameModule) => gameLanguage(meta, 'en') === 'en';

export interface Heard {
  statuses: Record<Language, Set<string>>;
  messages: Record<Language, Set<string>>;
  /** Drawn on the canvas. */
  drawn: Record<Language, Set<string>>;
  /** Problems that show only during a round. */
  problems: Set<string>;
}

const perLanguage = () => ({ fr: new Set<string>(), en: new Set<string>() });

/**
 * Plays short rounds with every choice of every option and random inputs, the same at each run, and changes the language at each
 * step. A text that no such round reaches is not heard: the tests of the game must cover it.
 */
export function listen(module: GameModule, { seeds = 4, inputs = 40 } = {}): Heard {
  const { meta } = module;
  const heard: Heard = { statuses: perLanguage(), messages: perLanguage(), drawn: perLanguage(), problems: new Set() };
  const variants = [{}, ...(meta.options ?? []).flatMap(({ id, choices }) => choices.map(({ value }) => ({ [id]: value })))];

  for (const options of variants) {
    for (let seed = 1; seed <= seeds; seed++) {
      const random = createRandom(seed);
      const language = signal<Language>('fr');
      const game = module.create(createTestContext({ seed, meta, options, language }));
      for (let i = 0; i < inputs && !game.outcome.value; i++) {
        for (const spoken of LANGUAGES) {
          language.value = spoken;
          heard.statuses[spoken].add(game.status.value);
          const r = createRecordingRenderer(meta.view);
          game.render(r);
          for (const call of r.calls) {
            if (call.method !== 'text') continue;
            const [text, x, , size, , look] = call.args;
            heard.drawn[spoken].add(text);
            const width = r.measureText(text, size, look);
            const left = x - (look?.align === 'left' ? 0 : look?.align === 'right' ? width : width / 2);
            if (left < 0 || left + width > meta.view.width) heard.problems.add(`${spoken}: drawn text wider than the view: ${text}`);
          }
        }
        language.value = LANGUAGES[seed % 2];
        if (randomInt(random, 2) === 0) tap(game, random() * meta.view.width, random() * meta.view.height);
        else press(game, (['up', 'down', 'left', 'right', 'primary', 'primary'] as const)[randomInt(random, 6)]);
        advance(game, 0.5);
      }
      if (game.outcome.value) heard.messages[language.value].add(game.outcome.value.message);
      game.dispose();
    }
  }
  return heard;
}

/** Every text written in `texts.ts`, with its path. Functions are left out: they are heard during a round. */
function written(node: unknown, path = ''): [path: string, text: string][] {
  if (typeof node === 'string') return [[path, node]];
  if (typeof node !== 'object' || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) => written(value, path ? `${path}.${key}` : key));
}

/**
 * Problems of a translated game, in English; empty when both languages are complete. `texts` is the export of its `texts.ts`.
 * The search for French in the English version knows common words and spelling only: read the English texts again as well.
 */
export function checkLanguages(module: GameModule, texts?: Translated<unknown>): string[] {
  const { statuses, messages, drawn, problems } = listen(module);

  const english = (where: string, text: string) => {
    if (looksFrench(text)) problems.add(`${where}: French in the English version: ${text}`);
  };
  const compare = (where: string, text: Text) => {
    if (typeof text === 'string') problems.add(`${where}: only in French: ${text}`);
    else {
      if (LANGUAGES.some((language) => text[language].trim() === '')) problems.add(`${where}: empty text`);
      if (text.fr === text.en && isSentence(text.fr)) problems.add(`${where}: not translated: ${text.fr}`);
      english(where, text.en);
    }
  };

  metaTexts(module.meta).forEach((text) => compare('metadata', text));
  if (texts) {
    const translated = new Map(written(texts.en));
    const french = written(texts.fr);
    for (const [path, fr] of french) compare(`texts.ts, ${path}`, { fr, en: translated.get(path) ?? '' });
    // The types do not compare the lengths of two arrays.
    if (translated.size !== french.length) problems.add('texts.ts: not the same number of texts in both languages');
    for (const [path, text] of [...french, ...translated]) {
      if (path.startsWith('status.') && length(text) > STATUS_LIMIT) problems.add(`status longer than ${STATUS_LIMIT} characters: ${text}`);
    }
  }
  for (const language of LANGUAGES) {
    for (const text of statuses[language]) {
      if (length(text) > STATUS_LIMIT) problems.add(`status longer than ${STATUS_LIMIT} characters: ${text}`);
    }
  }
  for (const text of statuses.en) {
    if (statuses.fr.has(text) && isSentence(text)) problems.add(`status: does not follow the language: ${text}`);
    english('status', text);
  }
  for (const text of messages.en) english('outcome', text);
  for (const text of drawn.en) english('canvas', text);
  return [...problems];
}
