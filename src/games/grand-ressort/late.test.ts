/** Before later.ts is there. Nothing here may import it from the start: the first test asks for it. */
import { expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import { LATER } from './part';
import { texts } from './texts';

it('shows no other level while the music box is on its way, and begins with a step, never while the round is paused', async () => {
  let bring = () => {};
  const later = () => new Promise<unknown>((done) => { bring = () => void import('./later').then(done); });
  const start = (options: Record<string, string>, prepared?: string) => module.create({ ...createTestContext({ meta: module.meta, options, prepared }), later });
  const left = `1 boite calme -1 100 600 9000 12 ${'0'.repeat(3)}`;
  const row = start({ niveau: 'tout', vue: '2d' }, left);
  expect(row.chapter!.value).toEqual({ name: texts.levels.boite, count: '4/4' });
  const [flat, scene] = [start({ niveau: 'boite', vue: '2d' }), start({ niveau: 'boite', vue: '3d' })];
  const seen = () => scene.render3d && createRecordingRenderer3D({ ...module.meta.view }).record(scene).shapes().length;
  const drawn = () => { const r = createRecordingRenderer(module.meta.view); flat.render(r); return r.calls.length; };
  for (const game of [flat, scene]) {
    expect(game.status.value).toBe(texts.coming);
    expect(game.chapter!.value.name).toBe(texts.levels.boite);
    game.update(1 / 60);
  }
  expect(seen()).toBe(0);
  expect(drawn()).toBe(1);

  bring();
  await expect.poll(() => LATER.file).toBeDefined();
  await new Promise((done) => setTimeout(done));
  // The file is there, and the round has not moved.
  expect(scene.status.value).toBe(texts.coming);
  expect(seen()).toBe(0);
  scene.update(1 / 60);
  expect(scene.status.value).toBe(texts.ready);
  expect(seen()).toBeGreaterThan(50);
});
