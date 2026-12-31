import { expect, it, vi } from 'vitest';
import type { GameContext, GameInstance, GameModule } from './contract';
import { lacksLook, partOf, skinOf, withParts } from './parts';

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

it('asks nothing for a choice that has no part', () => {
  const some = { ...meta, parts: { option: 'tale', only: ['b'] } } as GameModule['meta'];
  const module = withParts({ meta: some, create }, (value) => (value === 'b' ? 'part b' : undefined));
  expect([partOf(module, { tale: 'a' }), partOf(module, {}), partOf(module, { tale: 'b' })]).toEqual([undefined, undefined, 'b']);
  module.create(context({ tale: 'a' }));
  expect(create.mock.lastCall![0].part).toBeUndefined();
  module.create(context({ tale: 'b' }));
  expect(create.mock.lastCall![0].part).toBe('part b');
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

const dressed = {
  ...meta, parts: { option: 'tale', only: ['b'] }, skins: { option: 'decor', only: ['salon'] },
  options: [{ id: 'decor', label: 'Décor', choices: [{ value: 'classique', label: 'Classique' }, { value: 'salon', label: 'Salon' }], default: 'classique' }],
} as GameModule['meta'];

it('gives a look beside a part, each one from its own option', () => {
  const files: Record<string, string> = { b: 'part b', salon: 'the salon' };
  const module = withParts({ meta: dressed, create }, (value) => files[value]);
  const round = (options: Record<string, string>) => {
    module.create(context(options));
    const { part, skin, options: shown } = create.mock.lastCall![0];
    return [part, skin, shown.decor];
  };
  expect(round({ tale: 'b', decor: 'salon' })).toEqual(['part b', 'the salon', 'salon']);
  expect(round({ tale: 'a', decor: 'salon' })).toEqual([undefined, 'the salon', 'salon']);
  expect(round({ tale: 'b', decor: 'classique' })).toEqual(['part b', undefined, 'classique']);
  expect([skinOf(module, { decor: 'salon' }), skinOf(module, { decor: 'classique' }), skinOf(module, {})]).toEqual(['salon', undefined, undefined]);
});

it('starts in the first look when the chosen one is not there, and in the chosen one once it is', () => {
  let salon: string | undefined;
  const module = withParts({ meta: { ...dressed, parts: undefined }, create }, () => salon);
  expect(lacksLook(module.create(context({ decor: 'salon', niveau: '3' })))).toBe(true);
  expect(create.mock.lastCall![0]).toMatchObject({ options: { decor: 'classique', niveau: '3' }, skin: undefined });
  expect(lacksLook(module.create(context({ decor: 'classique' })))).toBe(false);
  salon = 'the salon';
  expect(lacksLook(module.create(context({ decor: 'salon', niveau: '3' })))).toBe(false);
  expect(create.mock.lastCall![0]).toMatchObject({ options: { decor: 'salon', niveau: '3' }, skin: 'the salon' });
});

it('exposes optional metadata carried by a loaded part', () => {
  const partWithMeta = Object.assign(() => ({}), { meta: { summary: 'Loaded part summary' } });
  const module = withParts({ meta, create }, (value) => (value === 'b' ? partWithMeta : 'part a'));
  expect(module.meta.parts?.of?.('a')).toBeUndefined();
  expect(module.meta.parts?.of?.('b')).toEqual({ summary: 'Loaded part summary' });
});
