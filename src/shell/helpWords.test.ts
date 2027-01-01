// What the games say to a finger and to a keyboard, in both languages.
import { afterEach, describe, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { advance, createRecordingRenderer, createTestContext, frenchFaults, KEYS, press, sentencesOf, tap } from '../core/testing';
import { type InputKind, inputKind, rulesFor } from '../core/words';
import { modules as games } from './build/modules';

const modules = Object.values(games);
const languages = import.meta.glob<{ fr?: object; en?: object }>('../games/*/texts.ts', { eager: true });
const sources = import.meta.glob<string>(['../games/**/*.ts', '../shell/**/*.{ts,tsx}', '!../**/*.test.ts', '!../**/testing/**', '!../**/*.e2e.ts'], { query: '?raw', import: 'default', eager: true });

afterEach(() => void (inputKind.value = 'mouse'));

it('knows a key when it reads one', () => {
  for (const text of ['Bords fermés : flèche ou Entrée pour partir.', 'Flèches du clavier acceptées aussi.', 'Glisse, ou presse Espace.', 'Tiens une flèche.', 'X pour annuler.', 'La flèche du bas ralentit.', 'La touche V change la vue.']) expect(text).toMatch(KEYS.fr);
  for (const text of ['Glisse ou touche les flèches.', 'Touche l’espace : Taisson s’élance.', 'Un fruit fléché emporte sa ligne.', 'Chaîne x3 !', 'La balle part vers la flèche ambre.', 'Il t’emporte dans le sens des flèches.', 'Deux flèches opposées marquent la tour.']) expect(text).not.toMatch(KEYS.fr);
  for (const text of ['Press Enter.', 'Hold an arrow.', 'Press X.', 'The V key changes the view.']) expect(text).toMatch(KEYS.en);
  // Arrows drawn on the screen, as in French.
  for (const text of ['The amber arrow shows the goal.', 'Swipe, or tap the arrows.', 'Two opposite arrows mark the rook.']) expect(text).not.toMatch(KEYS.en);
  for (const text of ['Hold the arrows.', 'Press the arrow keys.', 'Arrows to the cat.']) expect(text).toMatch(KEYS.en);
});

/** A line that a game has cut itself has its spaces already: see "cuts lines" below. */
const untied = (text: string) => text.replaceAll('\u00a0', ' ');

/** All that a round says in its first moments, for this kind of input: the page, the statuses, the helps and the canvas. */
function said(module: GameModule, kind: InputKind, options: Record<string, string> = {}): string[] {
  inputKind.value = kind;
  const { meta } = module;
  const game = module.create(createTestContext({ meta, options: { vue: '2d', ...options } }));
  const all = new Set<string>([meta.summary, ...rulesFor(meta.rules), ...(meta.tutorial ?? []).map(({ text }) => text)]);
  const look = () => {
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    for (const text of [game.status.value, game.hint?.value ?? '', game.outcome.value?.message ?? '', ...r.texts().map(untied)]) all.add(text);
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

/** A single sign is a drawing. */
const faults = (texts: unknown) =>
  frenchFaults(texts).filter((text) => text.length > 1);

describe.each(modules.map((module) => [module.meta.id, module] as const))('%s', (_, module) => {
  it('speaks the French of the site, and says nothing of the keyboard on a touch screen', () => {
    for (const options of rounds(module)) expect(faults(said(module, 'touch', options))).toEqual([]);
    const { title, learning, options = [], tutorial = [] } = module.meta;
    const labels = options.map(({ label, choices }) => [label, choices.map((choice) => choice.label)]);
    expect(faults([{ keys: said(module, 'keys') }, title, learning, labels, tutorial.map(({ text, keys }) => ({ text, keys }))])).toEqual([]);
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

it('has a side without keys for every text of the two languages', () => {
  const found = Object.entries(languages).flatMap(([file, texts]) => (['fr', 'en'] as const).flatMap((language) =>
    sentencesOf(texts[language], KEYS[language]).filter(({ text, keys }) => !keys && KEYS[language].test(text)).map(({ text }) => `${file} ${language}: ${text}`)));
  // Said for less than two seconds to a player who has just moved with the keys.
  expect(found).toEqual(['../games/verger/texts.ts fr: Plateau : flèches et Entrée.', '../games/verger/texts.ts en: Board: arrows and Enter.']);
});

it('speaks the French of the site in the texts that no first moment shows', () => {
  const shown = 'Plateau : flèches et Entrée.'; // of Verger, as above
  const found = modules.flatMap((module) => faults(languages[`../games/${module.meta.id}/texts.ts`]?.fr));
  expect(found).toEqual([shown]);
});

it('has as many pairs in English as in French', () => {
  const pairs = (value: unknown): number => (Array.isArray(value) && value.length === 2 && value.every((side) => typeof side === 'string') ? 1
    : value && typeof value === 'object' ? Object.values(value).reduce<number>((sum, one) => sum + pairs(one), 0) : 0);
  for (const [file, { fr, en }] of Object.entries(languages)) if (fr && en) expect(pairs(en), file).toBe(pairs(fr));
});

it('leaves the spaces that do not break to src/core/words.ts', () => {
  expect(Object.keys(sources).length).toBeGreaterThan(200);
  expect(Object.entries(sources).filter(([, text]) => /[\u00a0\u202f]|\\u(?:00a0|202f)|&nbsp;/i.test(text)).map(([file]) => file)).toEqual([]);
});

it('cuts lines in a canvas only with the helper that ties the signs', () => {
  const cutters = Object.entries(sources).filter(([, text]) => /for \(const word of .*split\(' '\)/.test(text));
  expect(cutters.map(([file]) => file)).toEqual(['../games/degringolade/hud.ts']);
  for (const game of ['chacun-sa-part', 'cube', 'la-corde-a-sauter', 'mot-mystere', 'ponts-et-ilots', 'sudoku']) {
    expect(sources[`../games/${game}/${game === 'ponts-et-ilots' ? 'round' : 'view'}.ts`]).toContain('tokensOf(tied(text))');
  }
  expect(sources['../games/a-sa-place/page.ts']).toContain('tokensOf(tied(sentence))');
  expect(sources['../games/echecs/schoolView.ts']).toContain('const text = tied(sentence)');
  expect(sources['../games/echecs/schoolView.ts']).toContain('tokensOf(text).reverse()');
  expect(sources['../games/le-message-code/view2d.ts']).toContain('tokensOf(text)');
  expect(sources['../games/echecs/schoolView.ts']).not.toContain("lastIndexOf(' ')");
  expect(sources['../games/a-sa-place/page.ts']).not.toContain("split(' ')");
  expect(sources['../games/le-message-code/view2d.ts']).not.toContain("split(' ')");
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
  const nuit = open('envahisseurs');
  expect(both(nuit, () => nuit.hint!.value)[1]).toBe('Tiens une flèche pour rouler.');
  const flipper = open('flipper');
  expect(both(flipper, () => flipper.status.value)).toEqual(['Balle 1 sur 3. Tire, puis lâche !', 'Balle 1 sur 3. Tiens la flèche du bas.', 'Balle 1 sur 3. Tire, puis lâche !']);
  const bond = open('bond-par-bond');
  press(bond, 'primary');
  expect(both(bond, () => bond.status.value)).toEqual(['Touche les cailloux un à un.', 'Un à un : flèche droite, puis Entrée.', 'Touche les cailloux un à un.']);
  const labyrinthe = open('labyrinthe');
  expect(both(labyrinthe, () => labyrinthe.status.value)).toEqual(['Glisse le doigt pour partir.', 'Une flèche pour partir.', 'Glisse le doigt pour partir.']);
});
