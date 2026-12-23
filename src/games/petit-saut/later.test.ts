// Without testing.ts, which brings every world at once: here they are late.
import { expect, it, vi } from 'vitest';
import { createTestContext, press } from '../../core/testing';
import { inputKind } from '../../core/words';
import module from './index';
import { progress } from './progress';
import { fr } from './texts';
import { areWorldsMissing } from './worlds/known';

const { meta } = module;

it('asks again for worlds that did not come when the camp opens, and says on the path that they are missing', async () => {
  let comes = false;
  const later = vi.fn(async () => {
    if (!comes) throw new TypeError('Failed to fetch');
    return (await import('./later')).default;
  });
  inputKind.value = 'touch';
  progress.introduced = true;
  const game = module.create({ ...createTestContext({ meta }), later });
  expect(later).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  press(game, 'secondary');
  expect(later).toHaveBeenCalledTimes(2);
  expect(game.hint!.value).toBe(fr.chooseHint[0]);
  while (!game.status.value.startsWith('Étape')) press(game, 'down');
  expect(game.hint!.value).toBe(fr.worldsMissing);

  press(game, 'primary');
  comes = true;
  press(game, 'secondary');
  expect(later).toHaveBeenCalledTimes(3);
  while (!game.status.value.startsWith('Étape')) press(game, 'down');
  // They come while the path is shown: its own words come back.
  await vi.waitFor(() => expect(areWorldsMissing()).toBe(false));
  expect(game.hint!.value).toBe(fr.pathHint[0]);
  press(game, 'primary');
  press(game, 'secondary');
  expect(later).toHaveBeenCalledTimes(3);
});
