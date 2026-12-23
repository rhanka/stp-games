import { expect, it, vi } from 'vitest';
import type { GameContext, GameInstance, GameModule } from './contract';
import { partOf, withParts } from './parts';

const create = vi.fn((_: GameContext) => ({}) as GameInstance);
const meta = { id: 'tales', parts: { option: 'tale', first: 'a' } } as GameModule['meta'];
const context = (options: Record<string, string>): GameContext => ({ random: () => 0, options });

it('gives each round the part that its options name, or the first one', () => {
  const module = withParts({ meta, create }, (value) => ({ a: 'part a', b: 'part b' })[value]);
  const part = (options: Record<string, string>) => {
    module.create(context(options));
    return create.mock.lastCall![0].part;
  };
  expect([part({ tale: 'b' }), part({ tale: 'a' }), part({})]).toEqual(['part b', 'part a', 'part a']);
  expect([partOf(module, { tale: 'b' }), partOf(module, {})]).toEqual(['b', 'a']);
});

it('does not start a round without its part', () => {
  const module = withParts({ meta, create }, () => undefined);
  create.mockClear();
  expect(() => module.create(context({ tale: 'b' }))).toThrow('The part b of tales is not loaded');
  expect(create).not.toHaveBeenCalled();
});

it('leaves a game without parts as it is', () => {
  const module = { meta: { id: 'plain' } as GameModule['meta'], create };
  expect(withParts(module, () => undefined)).toBe(module);
  expect(partOf(module, { tale: 'b' })).toBeUndefined();
});
