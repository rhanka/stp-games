import { expect, it } from 'vitest';
import { AGES } from './ages';
import type { GameMeta, GameOption } from './contract';
import { metaFor, optionApplies, resolveOptions } from './options';

const option: GameOption = { id: 'niveau', label: 'Niveau', choices: [{ value: 'facile', label: 'Facile' }], default: 'facile' };

it('shows an option without a condition, or with a condition that is met', () => {
  expect(optionApplies(option, { mode: 'duo' })).toBe(true);
  const dependent = { ...option, when: { option: 'mode', value: 'ordinateur' } };
  expect(optionApplies(dependent, { mode: 'ordinateur' })).toBe(true);
  expect(optionApplies(dependent, { mode: 'duo' })).toBe(false);
  const multi = { ...option, when: { option: 'mode', value: 'a', more: ['b', 'c'] } };
  expect(['a', 'b', 'c', 'd'].map((mode) => optionApplies(multi, { mode }))).toEqual([true, true, true, false]);
});

it('merges per-part metadata overrides when supplied by the loaded part and caches the merged meta', () => {
  const override = { summary: 'Part B', hands: 'one' as const, fingers: undefined };
  const base = {
    summary: 'Base',
    hands: undefined,
    fingers: 2,
    parts: {
      option: 'mode', first: 'a',
      of: (value: string) => (value === 'b' ? override : undefined),
    },
  } as unknown as GameMeta;
  expect(metaFor(base, { mode: 'a' })).toBe(base);
  const resolved = metaFor(base, { mode: 'b' });
  expect(resolved).toMatchObject({ summary: 'Part B', hands: 'one', fingers: undefined });
  expect(metaFor(base, { mode: 'b' })).toBe(resolved);
});

it('proposes the first look made for the age of the visit, unless another one was chosen', () => {
  const look: GameOption = { id: 'decor', label: 'Décor', choices: [{ value: 'jardin', label: 'Jardin' }, { value: 'foret', label: 'Forêt', ages: ['11-14', '15'] }, { value: 'mer', label: 'Mer', ages: ['15'] }], default: 'jardin' };
  const meta = { options: [option, look] } as unknown as GameMeta;
  expect([undefined, ...AGES].map((age) => resolveOptions(meta, {}, age).decor)).toEqual(['jardin', 'jardin', 'jardin', 'foret', 'foret']);
  expect(resolveOptions(meta, { decor: 'jardin' }, '15')).toEqual({ niveau: 'facile', decor: 'jardin' });
  expect(resolveOptions(meta, { decor: 'removed' }, '15').decor).toBe('foret');
});

it('keeps what was chosen in an earlier release', () => {
  const ladder: GameOption = { id: 'niveau', label: 'Échelon', choices: ['1', '2', '3'].map((value) => ({ value, label: value })), default: '1', was: { moyen: '2' } };
  const level = (niveau?: string) => resolveOptions({ options: [ladder] } as unknown as GameMeta, niveau === undefined ? {} : { niveau }).niveau;
  expect(['moyen', '3', 'autre', 'toString', undefined].map(level)).toEqual(['2', '3', '1', '1', '1']);
});
