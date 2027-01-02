// Every game in French and in English: no text missing, none left in the other language, none too long for the smallest screen.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';
import type { Language } from '../core/i18n';
import type { DrawCall } from '../core/testing';
import { visualUnits } from '../core/words';
import { toldBy, TWO_LINES } from './message';
import { SAME_TITLES } from './sameTitles';

const LANGUAGES = ['fr', 'en'] as const;

/** What only one of the two languages writes. Small words, and the space before a sign, so that nearly every sentence has one of them. */
const FRENCH = /\p{L}[ \u00a0\u202f][:;!?](?=\s|$)|[àâçèéêëîïôùûœ«»]|(?<![\p{L}’'])(?:l|d|j|n|s|t|qu|c)’|(?<![\p{L}-])(?:le|la|les|une|des|du|et|est|dans|sur|avec|pour|pas|ton|tes|tu|toi|au|aux|ou|en|par|puis|sans|deux|trois|encore|joueur|partie|niveau|vue|facile|moyen|difficile|annuler|indice|jouer|coup|carte|cartes)(?![\p{L}-])/iu;
const ENGLISH = /(?<![\p{L}-])(?:the|and|you|your|with|of|is|are|to|for|from|this|that|it|in|then|two|three|player|level|view|easy|medium|hard|undo|hint|play|move|card|cards)(?![\p{L}-])/iu;
const FOREIGN = { fr: ENGLISH, en: FRENCH };

/** Names, the town of a poster among them, a word that English has kept with its accent, a move of chess, and the accents that a rule speaks of. */
const ANYWHERE = /Barnabé|Léo|Pépin|Zélie|Yaël|Délia|[Cc]afé|Pré-Long|[Ee]n passant|\bGoogle Play\b|such as ç with C or ê with E|^(?:fr|en)$|\{\w+\}/g;
/** The same word in both languages. */
const SAME = [...SAME_TITLES, 'Paris', 'Paris 1900', 'Nox', 'Vesper', 'Expert', 'Bison', 'Moka', 'Suie', 'Croc', 'Bulldog', 'Mode', 'Page', 'Score', 'Multiplication', 'Notes', 'Volcan', 'Triangle', 'Bonus', 'Flippers', 'Camp', 'Record 7', 'Sacha', 'Tuba'];
/** Games whose words to read or to write have their own option. The words of the other language are then meant to be there. */
const WORDS = 'langue';

interface Said { texts: string[]; statuses: string[]; drawn: { text: string; view: number; from: number; to: number }[] }
interface Site { modules: GameModule[]; cards: { title: string; summary: string }[]; play(module: GameModule, options: Record<string, string>, keys: boolean): Said }

/** The games as a page of this language loads them: a text is read once, at the top of its module. */
async function load(language: Language): Promise<Site> {
  vi.resetModules();
  (await import('../core/i18n')).speak(language);
  const { advance, createRecordingRenderer, createTestContext, press, tap } = await import('../core/testing');
  const { inputKind } = await import('../core/words');
  const { modules } = await import('./build/modules');
  const spread = (r: { measureText(text: string, size: number, options?: object): number }, call: DrawCall, view: number) => {
    const [text, x, , size, , options] = call.args as [string, number, number, number, unknown, { align?: string } | undefined];
    const wide = r.measureText(text, size, options) * 0.9;
    // The recorder counts every letter as a wide one.
    const from = options?.align === 'left' ? x : options?.align === 'right' ? x - wide : x - wide / 2;
    return { text, view, from, to: from + wide };
  };
  return {
    modules: Object.values(modules),
    cards: Object.values(modules).map(({ meta }) => meta),
    play({ meta, create }, options, keys) {
      inputKind.value = keys ? 'keys' : 'touch';
      const game = create(createTestContext({ meta, options: { vue: '2d', ...options } }));
      const said: Said = { texts: [], statuses: [], drawn: [] };
      const look = () => {
        const r = createRecordingRenderer(meta.view);
        game.render(r);
        const messages = [game.status.value, game.hint?.value ?? ''];
        // What the scene writes itself is not in the message of the page.
        const { status, hint } = toldBy(game);
        said.statuses.push(status, hint);
        said.texts.push(...messages, game.outcome.value?.message ?? '', ...r.texts());
        said.drawn.push(...r.calls.filter(({ method }) => method === 'text').map((call) => spread(r, call, meta.view.width)));
      };
      look();
      for (let i = 0; i < 24 && !game.outcome.value; i++) {
        if (keys) press(game, (['right', 'primary', 'down', 'secondary'] as const)[i % 4]);
        else tap(game, meta.view.width * (0.1 + ((i * 0.37) % 0.8)), meta.view.height * (0.1 + ((i * 0.23) % 0.85)));
        look();
        advance(game, 0.4);
        look();
      }
      game.dispose();
      return said;
    },
  };
}

const site = {} as Record<Language, Site>;
beforeAll(async () => {
  for (const language of LANGUAGES) site[language] = await load(language);
}, 60_000);
afterAll(() => void vi.resetModules());

const ids = Object.keys(import.meta.glob('../games/*/index.ts')).map((path) => path.split('/')[2]).sort();
const gameOf = (language: Language, id: string) => site[language].modules.find(({ meta }) => meta.id === id)!;

/** Every string of the page of a game, in the same order in both languages. */
const pageOf = ({ meta }: GameModule) => [
  meta.title, meta.summary, meta.learning, ...meta.rules.flat(), ...(meta.tutorial ?? []).flatMap(({ text, keys }) => [text, keys ?? '']),
  ...(meta.options ?? []).flatMap(({ label, choices }) => [label, ...choices.flatMap((choice) => [choice.label, choice.says ?? ''])]),
];
const left = (texts: readonly string[], language: Language) =>
  [...new Set(texts)].filter((text) => FOREIGN[language].test(text.replace(ANYWHERE, 'Zed')));

/** Calls every function with likely values, and leaves out what it refuses. */
function written(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    return [[1, 1, 1, 1], [3, 2, 4, 1], ['7', '7', '7', '7'], [0, false, true, 0]].flatMap((args) => {
      try {
        return written((value as (...args: unknown[]) => unknown)(...args));
      } catch {
        return [];
      }
    }).filter((text) => !/undefined|NaN|\[object/.test(text));
  }
  return value && typeof value === 'object' ? Object.values(value).flatMap(written) : [];
}
/** The shape of the texts: the keys, and how long each list is. */
const shape = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(shape) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape((value as Record<string, unknown>)[key])])) : typeof value;

it('tells the two languages apart', () => {
  for (const text of ['À toi de jouer.', 'Touche une carte.', 'Plus de paire : mélange ou annule.', 'Niveau', 'L’ordinateur gagne', 'Clue : a shop']) expect(text).toMatch(FRENCH);
  for (const text of ['Your turn.', 'Clue: a place for the shop.', 'Tap a card or the stock.', 'No pair left: shuffle or undo.', 'Level', 'The computer wins']) {
    expect(text).toMatch(ENGLISH);
    expect(text).not.toMatch(FRENCH);
  }
  expect(left(['Vérification auprès de Google Play…', 'Play'], 'fr')).toEqual(['Play']);
});

describe.each(ids)('%s', (id) => {
  it('has the same page in both languages: the texts change, and nothing that is saved', () => {
    const [fr, en] = LANGUAGES.map((language) => gameOf(language, id));
    const saved = ({ meta }: GameModule) => ({
      id: meta.id, players: meta.players, view: meta.view, rules: meta.rules.length,
      options: meta.options?.map((option) => ({ id: option.id, values: option.choices.map(({ value }) => value), when: option.when, default: option.id === WORDS ? '' : option.default })),
      tutorial: meta.tutorial?.map(({ action, keys }) => [action, keys !== undefined]),
    });
    expect(saved(en)).toEqual(saved(fr));
    const [french, english] = [pageOf(fr), pageOf(en)];
    expect(english.length).toBe(french.length);
    // An empty side is empty in both.
    expect(english.map((text) => text.trim() === '')).toEqual(french.map((text) => text.trim() === ''));
    // The words to read follow the page, until the player chooses.
    for (const language of LANGUAGES) {
      const words = gameOf(language, id).meta.options?.find((option) => option.id === WORDS);
      if (words) expect(words.default).toBe(language);
    }
  });

  it.each(LANGUAGES)('leaves nothing in the other language on its page: %s', (language) => {
    expect(left(pageOf(gameOf(language, id)), language)).toEqual([]);
  });

  it.each(LANGUAGES)('says and draws nothing in the other language during a round: %s', (language) => {
    const module = gameOf(language, id);
    const rounds = [{}, ...(module.meta.options ?? []).filter((option) => option.id !== WORDS).flatMap((option) =>
      option.choices.filter(({ value }) => value !== (option.id === 'vue' ? '2d' : option.default)).map(({ value }) => ({ [option.id]: value })))];
    const said = [...rounds.map((options) => site[language].play(module, options, false)), site[language].play(module, {}, true)];
    expect(left(said.flatMap(({ texts }) => texts), language)).toEqual([]);
    // Two lines of a phone of 320 px.
    expect([...new Set(said.flatMap(({ statuses }) => statuses))].filter((text) => visualUnits(text, true) > TWO_LINES)).toEqual([]);
    const cut = said.flatMap(({ drawn }) => drawn).filter(({ text, from, to, view }) => /\p{L}/u.test(text) && (from < 0 || to > view)).map(({ text }) => text);
    expect([...new Set(cut)]).toEqual([]);
  });

  it('shows no word that is the same in both languages, but for names and a few words', () => {
    const [french, english] = LANGUAGES.map((language) => {
      const module = gameOf(language, id);
      return new Set([...pageOf(module), ...[false, true].flatMap((keys) => site[language].play(module, {}, keys).texts)]);
    });
    expect([...english].filter((text) => french.has(text) && /\p{L}{3}/u.test(text) && !SAME.includes(text))).toEqual([]);
  });

  it('has names as short in English as in French: title, options, and the choices, which are buttons', () => {
    const { title, options = [] } = gameOf('en', id).meta;
    const longest = (texts: (meta: GameModule['meta']) => readonly string[]) => Math.max(...site.fr.modules.flatMap(({ meta }) => texts(meta)).map((text) => text.length));
    expect(title.length).toBeLessThanOrEqual(longest((meta) => [meta.title]));
    for (const { label, choices } of options) {
      expect(label.length, label).toBeLessThanOrEqual(longest((meta) => (meta.options ?? []).map((option) => option.label)));
      for (const choice of choices) expect(choice.label.length, choice.label).toBeLessThanOrEqual(longest((meta) => (meta.options ?? []).flatMap((option) => option.choices.map((one) => one.label))));
    }
  });
});

it('gives each game its own name in both languages', () => {
  for (const language of LANGUAGES) expect(new Set(site[language].cards.map(({ title }) => title)).size).toBe(ids.length);
  const untranslated = ids.map((id) => LANGUAGES.map((language) => gameOf(language, id).meta.title)).filter(([fr, en]) => fr === en).map(([title]) => title);
  expect(untranslated.sort()).toEqual([...SAME_TITLES].sort());
});

// The chooser and Flipper's checkout have their own bilingual files so each view can load its own copy.
const files = import.meta.glob<{ fr?: object; en?: object; FR?: object; EN?: object }>([
  '../games/*/texts.ts', '../games/*/selection/texts.ts', '../games/flipper/purchase/texts.ts',
  '../games/*/stories/*.ts', '!../games/*/stories/index.ts',
], { eager: true });

/** The texts of a game that is a story: { fr, en } at each place, whatever the depth. */
const stories = import.meta.glob<object>('../games/*/scenario.json', { eager: true, import: 'default' });
const pairs = (value: unknown): { fr: string; en: string }[] =>
  !value || typeof value !== 'object' ? [] : 'fr' in value && 'en' in value ? [value as { fr: string; en: string }] : Object.values(value).flatMap(pairs);

it('has every sentence in both languages, also those that no first moment shows', () => {
  const told = [...Object.keys(files), ...Object.keys(stories)].map((file) => file.split('/')[2]);
  expect([...new Set(told)].sort()).toEqual(ids);
  for (const [file, story] of Object.entries(stories)) {
    const found = pairs(story);
    expect(found.length, file).toBeGreaterThan(20);
    expect(found.filter(({ fr, en }) => !fr.trim() || !en.trim()), file).toEqual([]);
    expect(left(found.map(({ en }) => en), 'en'), file).toEqual([]);
    expect(left(found.map(({ fr }) => fr), 'fr'), file).toEqual([]);
  }
  for (const [file, { fr, en, FR = fr, EN = en }] of Object.entries(files)) {
    expect(shape(EN), file).toEqual(shape(FR));
    expect(left(written(EN), 'en'), file).toEqual([]);
    expect(left(written(FR), 'fr'), file).toEqual([]);
    // Letters aside, for a name can be the same.
    for (const text of [...written(FR), ...written(EN)]) expect(text, file).toBe(text.trim() === '' ? '' : text);
  }
});

const voices = import.meta.glob<string>('../games/*/voice.ts', { query: '?raw', import: 'default', eager: true });

it('says every sentence of a voice in both languages', () => {
  expect(Object.keys(voices).length).toBeGreaterThan(0);
  for (const [file, code] of Object.entries(voices)) {
    const [fr, en] = LANGUAGES.map((language) => [...code.matchAll(new RegExp(`\\b${language}: (\\[[^\\]]*\\]|'[^']*')`, 'g'))].flatMap(([, value]) => [...value.matchAll(/'([^']*)'/g)].map(([, text]) => text)));
    expect(fr.length, file).toBeGreaterThan(1);
    expect(en.length, file).toBe(fr.length);
    expect(left(fr, 'fr'), file).toEqual([]);
    expect(left(en, 'en'), file).toEqual([]);
  }
});

const sources = import.meta.glob<string>([
  '../games/**/*.ts', '!../games/**/*.test.ts', '!../games/**/*.e2e.ts', '!../games/**/testing/**',
  '!../games/*/{texts,words,letters,voice,fullRound,levelProof,fakeBrowser}.ts',
  '!../games/*/selection/texts.ts', '!../games/flipper/purchase/texts.ts', '!../games/*/{stories,worlds}/**',
], { query: '?raw', import: 'default', eager: true });

it('writes no sentence in the code of a game: all of them are with the texts', () => {
  expect(Object.keys(sources).length).toBeGreaterThan(150);
  const found = Object.entries(sources).flatMap(([file, code]) => code
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '').replace(/\bfr: '[^']*'/g, '')
    .split('\n').flatMap((line) => [...line.matchAll(/(['"`])((?:(?!\1).)*)\1/g)].map(([, , text]) => text))
    // Not a value, such as `lit:sur`, nor the word that measures the letters of a page.
    .filter((text) => FRENCH.test(text) && (/[^\p{L}\d_-]/u.test(text) || /^\p{Lu}/u.test(text)) && !/^[./@]|\$\{|^\p{Ll}+:\p{Ll}+$|^Dans la chambre$/u.test(text)).map((text) => `${file}: ${text}`));
  expect(found).toEqual([]);
});
