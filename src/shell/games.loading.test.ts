import { expect, it, vi } from 'vitest';
import { createTestContext } from '../core/testing';
import { FLAT } from '../games/flipper/part';
import { createRecordingRenderer3D } from '../gl3d/testing';
import { loadGame } from './games';

const path = (file: string) => `/src/games/flipper/${file}`;
const readLater = vi.fn();
const effectsAtSelection = vi.fn();
const readSelection = async () => {
  effectsAtSelection(FLAT.caveVeil, FLAT.smoke, FLAT.snow, FLAT.stars);
  return { Panel: () => null };
};
vi.mock('virtual:game-code', () => ({
  default: [async () => ({
    games: { [path('index.ts')]: () => import('../games/flipper').then(({ default: game }) => game) },
    parts: { [path('parts/ile-au-tresor.ts')]: () => import('../games/flipper/parts/ile-au-tresor').then(({ default: part }) => part) },
    words: {}, stories: { fr: {}, en: {} }, rests: { fr: {}, en: {} }, gestures: {},
    laters: { [path('later.ts')]: readLater },
    selections: { [path('selection.ts')]: readSelection },
  })],
}));

it('keeps the chooser and first round behind the effects load, including its first retry', async () => {
  const { default: pinball } = await import('../games/flipper');
  let fail!: (error: Error) => void;
  let release!: () => void;
  readLater.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
  const retry = new Promise<void>((resolve) => { release = resolve; });
  readLater.mockImplementation(async () => {
    await retry;
    return (await import('../games/flipper/later')).default;
  });
  const opened = loadGame({ meta: pinball.meta });

  await vi.waitFor(() => expect(readLater).toHaveBeenCalledOnce());
  expect(FLAT).toEqual({});
  expect(effectsAtSelection).not.toHaveBeenCalled();
  fail(new TypeError('Failed to fetch dynamically imported module'));
  await vi.waitFor(() => expect(readLater).toHaveBeenCalledTimes(2));
  expect(effectsAtSelection).not.toHaveBeenCalled();

  release();
  const module = await opened;
  expect(module.selection?.ready?.peek()).toBeDefined();
  const effect = expect.any(Function);
  expect(effectsAtSelection).toHaveBeenCalledExactlyOnceWith(effect, effect, effect, effect);
  expect(FLAT.railLamps).toBeTypeOf('function');
  const lamps = vi.spyOn(FLAT, 'lamps');
  const round = module.create(createTestContext({ meta: module.meta }));
  createRecordingRenderer3D(module.meta.view).record(round);
  expect(lamps).toHaveBeenCalledOnce();
  lamps.mockRestore();
  round.dispose();
  expect(await module.later?.()).toBe(FLAT.make);
  expect(readLater).toHaveBeenCalledTimes(2);
});
