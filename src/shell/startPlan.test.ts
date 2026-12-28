import { expect, it } from 'vitest';
import type { GameOption } from '../core/contract';
import { frenchFaults } from '../core/testing';
import { needsLines, levelRank, planStart } from './startPlan';
import { en, fr } from './startTexts';

const option = (id: string, values: readonly string[], when?: GameOption['when']): GameOption => ({ id, label: id, choices: values.map((value) => ({ value, label: value })), default: values[0], when });
const SCALE = ['facile', 'moyen', 'difficile'];

/** Where each option goes, by name. */
function plan(options: GameOption[], values: Record<string, string> = {}) {
  const { level, row, settings, ...rest } = planStart({ options }, values);
  return { level: level?.id, row: row?.id, settings: settings.map(({ id }) => id), ...rest };
}

it('has nothing to choose for a game without options', () => {
  expect(plan([])).toEqual({ part: null, variant: null, level: undefined, row: undefined, settings: [], ranked: false, pawns: false, waiting: false });
});

it('puts easy, medium and hard on the table with their rank, whatever their place, and the rest under it', () => {
  const options = [option('mode', ['a', 'b']), option('niveau', SCALE), option('vue', ['2d', '3d']), option('regles', ['x', 'y'])];
  expect(plan(options)).toEqual({ part: null, variant: null, level: 'niveau', row: 'mode', settings: ['vue', 'regles'], ranked: true, pawns: true, waiting: false });
  expect(plan([option('level', ['easy', 'medium', 'hard'])]).ranked).toBe(true);
});

it('gives no rank to three other choices', () => {
  expect(plan([option('bords', ['a', 'b']), option('vitesse', ['Lente', 'Moyenne', 'Rapide'])])).toMatchObject({ level: 'vitesse', row: 'bords', ranked: false, pawns: true });
});

it('makes slabs of long words, and of a list that is not of three', () => {
  expect(plan([option('niveau', ['Addition jusqu’à 10', 'Addition jusqu’à 20', 'Multiplication'])]).pawns).toBe(false);
  expect(plan([option('mode', ['a', 'b'])])).toMatchObject({ level: 'mode', pawns: false });
  expect(plan([option('taille', ['a', 'b', 'c', 'd', 'e'])])).toMatchObject({ level: 'taille', pawns: false });
});

it('keeps a list of more than three out of the line under the pawns', () => {
  expect(plan([option('niveau', SCALE), option('theme', ['a', 'b', 'c', 'd'])])).toMatchObject({ row: undefined, settings: ['theme'] });
});

it('leaves the levels in their place when two people play', () => {
  const options = [option('mode', ['ordinateur', 'duo']), option('niveau', SCALE, { option: 'mode', value: 'ordinateur' }), option('tourner', ['oui', 'non'], { option: 'mode', value: 'duo' })];
  expect(plan(options, { mode: 'ordinateur' })).toMatchObject({ level: 'niveau', row: 'mode', settings: [], waiting: false });
  expect(plan(options, { mode: 'duo' })).toMatchObject({ level: 'niveau', row: 'mode', settings: ['tourner'], waiting: true });
});

it('puts the list of another way to play in the place of the levels', () => {
  const options = [option('mode', ['ordinateur', 'duo', 'apprendre']), option('niveau', SCALE, { option: 'mode', value: 'ordinateur' }), option('lecon', ['a', 'b', 'c', 'd'], { option: 'mode', value: 'apprendre' })];
  expect(plan(options, { mode: 'apprendre' })).toMatchObject({ level: 'lecon', row: 'mode', settings: [], ranked: false, pawns: false, waiting: false });
  expect(plan(options, { mode: 'duo' })).toMatchObject({ level: 'niveau', waiting: true });
  // It is downloaded when it is chosen, and stays among the ways to play.
  expect(planStart({ options, parts: { option: 'mode', only: ['apprendre'] } }, { mode: 'apprendre' })).toMatchObject({ part: null, row: { id: 'mode' } });
});

it('uses the levels of the size of grid, and shows none for a size that has one only', () => {
  const options = [option('size', ['4', '6', '9']), option('level6', ['easy', 'medium', 'hard'], { option: 'size', value: '6' }), option('level9', ['easy', 'medium', 'hard'], { option: 'size', value: '9' })];
  expect(plan(options, { size: '9' })).toMatchObject({ level: 'level9', row: 'size', waiting: false });
  expect(plan(options, { size: '4' })).toEqual({ part: null, variant: null, level: undefined, row: 'size', settings: [], ranked: false, pawns: false, waiting: false });
});

it('never loses an option that applies, and never shows the view on the table', () => {
  const options = [option('vue', ['2d', '3d']), option('decor', ['a', 'b', 'c'], { option: 'vue', value: '3d' }), option('mode', ['a', 'b'])];
  expect(plan(options, { vue: '2d' })).toMatchObject({ level: 'mode', row: undefined, settings: ['vue'] });
  expect(plan(options, { vue: '3d' })).toMatchObject({ level: 'decor', row: 'mode', settings: ['vue'] });
});

it('sets apart what each choice downloads', () => {
  const options = [option('table', ['a', 'b']), option('niveau', SCALE), option('doigts', ['un', 'deux'])];
  const { part, level, row, settings } = planStart({ options, parts: { option: 'table', first: 'a' } }, {});
  expect([part?.id, level?.id, row?.id, settings]).toEqual(['table', 'niveau', 'doigts', []]);
});

it('puts the controls below the part choice when the game has no levels', () => {
  const options = [option('table', ['a', 'b']), option('doigts', ['un', 'deux'])];
  expect(planStart({ options, parts: { option: 'table', levels: false } }, {}))
    .toMatchObject({ part: options[0], level: null, row: options[1] });
});

it('gives one star for each step of the level, and the level under it', () => {
  const options = [option('mode', ['ordinateur', 'duo']), option('niveau', SCALE, { option: 'mode', value: 'ordinateur' })];
  const rank = (values: Record<string, string>) => levelRank({ options }, values);
  const alone = { mode: 'ordinateur' };
  expect(rank({ ...alone, niveau: 'facile' })).toMatchObject({ stars: 1, easier: null });
  expect(rank({ ...alone, niveau: 'moyen' })).toMatchObject({ stars: 2, easier: { option: 'niveau', value: 'facile' } });
  expect(rank({ ...alone, niveau: 'difficile' })).toMatchObject({ stars: 3, easier: { value: 'moyen' } });
  // A rung of a ladder has its number, and no star.
  const ladder = { ...option('niveau', ['1', '2', '3', '4'], { option: 'mode', value: 'ordinateur' }), rungs: true as const };
  const rung = (values: Record<string, string>) => levelRank({ options: [options[0], ladder] }, values);
  expect(rung({ ...alone, niveau: '3' })).toMatchObject({ stars: 0, rungs: 4, easier: { option: 'niveau', value: '2' } });
  expect(rung({ ...alone, niveau: '1' })).toMatchObject({ rungs: 4, easier: null });
  expect(rung({ mode: 'duo', niveau: '3' })).toBeNull();
  expect(planStart({ options: [options[0], ladder] }, { mode: 'duo' })).toMatchObject({ level: { id: 'niveau' }, waiting: true });
  // Nobody has beaten a level when two people play, nor in a game without such a level.
  expect(rank({ mode: 'duo', niveau: 'moyen' })).toBeNull();
  expect(levelRank({ options: [option('taille', ['a', 'b', 'c'])] }, { taille: 'b' })).toBeNull();
  expect(levelRank({}, {})).toBeNull();
});

it('gives several lines to many choices and to long words', () => {
  expect(needsLines(option('a', ['Oui', 'Non', 'Au hasard']))).toBe(false);
  expect(needsLines(option('a', ['Blancs (commencent)', 'Noirs', 'Au hasard']))).toBe(true);
  expect(needsLines(option('a', ['a', 'b', 'c', 'd']))).toBe(true);
});

it('has the same texts in both languages', () => {
  expect(Object.keys(en)).toEqual(Object.keys(fr));
  for (const text of [...Object.values(fr), ...Object.values(en)].map((text) => (typeof text === 'string' ? text : text('7' as never)))) expect(text).toMatch(/\S/);
  expect(frenchFaults([fr.best(7), fr.wonAt('x')])).toEqual([]);
});

it('never puts a look in the place of the levels while there is something else to choose', () => {
  const look: GameOption = { ...option('decor', ['a', 'b', 'c']), choices: [{ value: 'a', label: 'a' }, { value: 'b', label: 'b', ages: ['11-14'] }, { value: 'c', label: 'c', ages: ['3-6'] }] };
  const board = option('plateau', ['1', '2', '3', '4', '5']);
  expect(planStart({ options: [board, look] }, { plateau: '1', decor: 'a' })).toMatchObject({ level: { id: 'plateau' }, pawns: false, row: { id: 'decor' } });
  expect(planStart({ options: [look] }, { decor: 'a' }).level?.id).toBe('decor');
});
