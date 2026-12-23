import { expect, it } from 'vitest';
import type { Defect, DefectKind } from './check';
import { summarise, toMarkdown } from './summary';

const defect = (kind: DefectKind, text: string): Defect => ({ kind, text, x: 1, y: 2, width: 3, height: 4, detail: '1 | 2' });

it('merges the frames of a game, certain defects first', () => {
  const summary = summarise('serpent', [
    { state: 'start', mode: 'light', defects: [defect('shape-contrast', 'rect #111111'), defect('small', 'Fruits : 1')] },
    { state: 'input', mode: 'light', defects: [defect('small', 'Fruits : 2'), defect('small', 'Fruits : 3')] },
    { state: 'input', mode: 'dark', defects: [defect('shape-contrast', 'rect #222222')] },
  ]);
  expect(summary.frames).toEqual({ start: 1, input: 2 });
  expect(summary.defects.map(({ kind, text, states, modes, frames }) => [kind, text, states, modes, frames])).toEqual([
    ['small', 'Fruits : 1', ['start', 'input'], ['light'], 2],
    ['shape-contrast', 'rect #111111', ['start'], ['light'], 1],
    ['shape-contrast', 'rect #222222', ['input'], ['dark'], 1],
  ]);
});

it('writes one table for all games, and one for each game with defects', () => {
  const text = toMarkdown([
    summarise('serpent', [{ state: 'start', mode: 'light', defects: [defect('covered', 'a|b')] }], ['end: not reached']),
    summarise('dames', [{ state: 'start', mode: 'light', defects: [] }]),
  ], false);
  expect(text).toContain('| dames | 0 | 0 | 0 |  | start 1 |  |\n| serpent | 1 | 0 | 0 |  | start 1 | end: not reached |');
  expect(text).toContain('| covered (new) | a\\|b | 1, 2 | 1 \\| 2 | start | light |');
  expect(text).not.toContain('### dames');
});

it('keeps the known defects in the report, by game and by kind, after the new ones', () => {
  const known = { serpent: { small: 'texts of the scene', padding: 'the hint' }, dames: { covered: 'other game' } };
  const observed = [{ state: 'start', mode: 'light' as const, defects: [defect('small', 'Fruits : 1'), defect('covered', 'Score')] }];
  const summary = summarise('serpent', observed, [], { view: '3D', known });
  expect(summary.defects.map(({ kind, known: why }) => [kind, why])).toEqual([['covered', null], ['small', 'texts of the scene']]);
  expect(summary.unseen).toEqual(['padding']);
  const text = toMarkdown([summary], false);
  expect(text).toContain('| serpent, 3D | 1 | 1 | 0 | padding | start 1 |');
  expect(text).toContain('| small (known) | Fruits : 1 |');
});
