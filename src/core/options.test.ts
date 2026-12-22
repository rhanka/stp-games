import { expect, it } from 'vitest';
import type { GameOption } from './contract';
import { optionApplies } from './options';

const option: GameOption = { id: 'niveau', label: 'Niveau', choices: [{ value: 'facile', label: 'Facile' }], default: 'facile' };

it('shows an option without a condition, or with a condition that is met', () => {
  expect(optionApplies(option, { mode: 'duo' })).toBe(true);
  const dependent = { ...option, when: { option: 'mode', value: 'ordinateur' } };
  expect(optionApplies(dependent, { mode: 'ordinateur' })).toBe(true);
  expect(optionApplies(dependent, { mode: 'duo' })).toBe(false);
});
