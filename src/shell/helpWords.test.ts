// What the games say to a finger and to a keyboard, in both languages.
import { afterEach, describe, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../core/testing';
import { type InputKind, inputKind, rulesFor } from '../core/words';

const modules = Object.values(import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default', eager: true }));
const languages = import.meta.glob<{ fr?: object; en?: object }>('../games/*/texts.ts', { eager: true });
const sources = import.meta.glob<string>(['../games/**/*.ts', '../shell/**/*.{ts,tsx}', '!../**/*.test.ts', '!../**/*.e2e.ts'], { query: '?raw', import: 'default', eager: true });

/** A key, by its name. The arrows drawn on the screen are not keys: "touche une flèche du bas". */
const KEYS = {
  fr: /Entrée|Espace|[Cc]lavier|Retour arrière|(?<!\p{L})(?:Maj|X)(?!\p{L})|touches? (?:fléchée|Début)|[Tt]iens (?:une|les) flèche|Flèche|une flèche ou|flèches? (?:gauche|du haut)|La flèche du bas/u,
  en: /\b(?:Enter|Space|Backspace|Shift|[Kk]eyboard|X|arrows?(?! point)|Arrows)\b/,
};
afterEach(() => void (inputKind.value = 'mouse'));

it('knows a key when it reads one', () => {
  for (const text of ['Bords fermés : flèche ou Entrée pour partir.', 'Flèches du clavier acceptées aussi.', 'Glisse, ou presse Espace.', 'Tiens une flèche.', 'X pour annuler.', 'La flèche du bas ralentit.']) expect(text).toMatch(KEYS.fr);
  for (const text of ['Glisse ou touche les flèches.', 'Touche l’espace : Taisson s’élance.', 'Un fruit fléché emporte sa ligne.', 'Chaîne x3 !']) expect(text).not.toMatch(KEYS.fr);
  for (const text of ['Press Enter.', 'Hold an arrow.', 'Press X.']) expect(text).toMatch(KEYS.en);
});

/** All that a round says in its first moments, for this kind of input: the page, the statuses, the helps and the canvas. */
function said(module: GameModule, kind: InputKind, options: Record<string, string> = {}): string[] {
  inputKind.value = kind;
  const { meta } = module;
  const game = module.create(createTestContext({ meta, options: { vue: '2d', ...options } }));
  const all = new Set<string>([meta.summary, ...rulesFor(meta.rules), ...(meta.tutorial ?? []).map(({ text }) => text)]);
  const look = () => {
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    for (const text of [game.status.value, game.hint?.value ?? '', game.outcome.value?.message ?? '', ...r.texts()]) all.add(text);
  };
  look();
  for (let i = 0; i < 24 && !game.outcome.value; i++) {
    if (kind === 'keys') press(game, (['right', 'primary', 'down', 'secondary'] as const)[i % 4]);
    else tap(game, meta.view.width * (0.1 + ((i * 0.37) % 0.8)), meta.view.height * (0.1 + ((i * 0.23) % 0.85)));
    look();
    advance(game, 0.4);
    look();
  }
  game.dispose();
  return [...all];
}
/** The default round, then one for each other choice. */
const rounds = ({ meta }: GameModule) => [{}, ...(meta.options ?? []).flatMap(({ id, choices, default: usual }) =>
  choices.filter(({ value }) => value !== (id === 'vue' ? '2d' : usual)).map(({ value }) => ({ [id]: value })))];

describe.each(modules.map((module) => [module.meta.id, module] as const))('%s', (_, module) => {
  it('says nothing of the keyboard on a touch screen', () => {
    for (const options of rounds(module)) expect(said(module, 'touch', options).filter((text) => text.length > 1 && KEYS.fr.test(text))).toEqual([]);
  });

  it('tells how to play with the keyboard once a key is pressed', () => {
    const rules = rulesFor(module.meta.rules, 'keys');
    expect(rules.some((rule) => KEYS.fr.test(rule))).toBe(true);
    // A mouse shows a computer: it has both.
    expect(rulesFor(module.meta.rules, 'mouse')).toEqual(expect.arrayContaining(rules));
  });

  it('draws no line that starts with a sign of the line before', () => {
    for (const kind of ['touch', 'keys'] as const) expect(said(module, kind).filter((text) => text.length > 1 && /^\s*[:;!?»]/.test(text))).toEqual([]);
  });
});

/** Every text of a language, with the side of a finger for a pair. A pair is known by the keys of its second side. */
function textsOf(value: unknown, keys: RegExp): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) {
    const pair = value.length === 2 && value.every((side) => typeof side === 'string') && keys.test(value[1]);
    return (pair ? [value[0]] : value).flatMap((one) => textsOf(one, keys));
  }
  return value && typeof value === 'object' ? Object.entries(value).filter(([name]) => name !== 'keys').flatMap(([, one]) => textsOf(one, keys)) : [];
}

it('has a side without keys for every text of the two languages', () => {
  const found = Object.entries(languages).flatMap(([file, texts]) => (['fr', 'en'] as const).flatMap((language) =>
    textsOf(texts[language], KEYS[language]).filter((text) => KEYS[language].test(text)).map((text) => `${file} ${language}: ${text}`)));
  // Said for less than two seconds to a player who has just moved with the keys.
  expect(found).toEqual(['../games/verger/texts.ts fr: Plateau : flèches et Entrée.', '../games/verger/texts.ts en: Board: arrows and Enter.']);
});

it('has as many pairs in English as in French', () => {
  const pairs = (value: unknown): number => (Array.isArray(value) && value.length === 2 && value.every((side) => typeof side === 'string') ? 1
    : value && typeof value === 'object' ? Object.values(value).reduce<number>((sum, one) => sum + pairs(one), 0) : 0);
  for (const [file, { fr, en }] of Object.entries(languages)) if (fr && en) expect(pairs(en), file).toBe(pairs(fr));
});

it('cuts lines in a canvas only with the helper that ties the signs', () => {
  const cutters = Object.entries(sources).filter(([, text]) => /for \(const word of .*split\(' '\)/.test(text));
  expect(cutters.map(([file]) => file).sort()).toEqual(['../games/mot-mystere/view.ts', '../games/sudoku/view.ts']);
  for (const [file, text] of cutters) expect(text, file).toMatch(/of tied\(text\)\.split\(' '\)/);
});

it('follows a player who goes from the finger to the keys in the middle of a round', () => {
  const open = (id: string, options = {}) => {
    const module = modules.find(({ meta }) => meta.id === id)!;
    inputKind.value = 'touch';
    return module.create(createTestContext({ meta: module.meta, options: { vue: '2d', ...options } }));
  };
  const both = (game: ReturnType<typeof open>, text: () => string) => (['touch', 'keys', 'touch'] as const).map((kind) => {
    inputKind.value = kind;
    advance(game, 0.05);
    return text();
  });
  const serpent = open('serpent');
  expect(both(serpent, () => serpent.status.value)).toEqual(['Bords fermés : glisse pour partir.', 'Bords fermés : flèche ou Entrée pour partir.', 'Bords fermés : glisse pour partir.']);
  const saut = open('petit-saut');
  expect(new Set(both(saut, () => saut.hint!.value)).size).toBe(2);
  const course = open('course');
  expect(both(course, () => course.hint!.value)[1]).toBe('Pour tourner, tiens une flèche.');
  const nuit = open('envahisseurs');
  expect(both(nuit, () => nuit.hint!.value)[1]).toBe('Tiens une flèche pour rouler.');
  const labyrinthe = open('labyrinthe');
  expect(both(labyrinthe, () => labyrinthe.status.value)).toEqual(['Glisse le doigt pour partir.', 'Une flèche pour partir.', 'Glisse le doigt pour partir.']);
});
