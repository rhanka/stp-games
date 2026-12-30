import { expect, it } from 'vitest';
import { createTestContext } from '../../core/testing';
import { RecordingRenderer3D } from '../../gl3d/testing';
import game from './index';

it('refreshes the cast shadows as the picture tiles slide and keeps them when the tiles rest', () => {
  const round = game.create(createTestContext({
    meta: game.meta,
    options: { vue: '3d', mode: 'image' },
    prepared: 'facile|image|phare|1,2,3,0,4,6,7,5,8|0|0|0|',
  }));
  const renderer = new RecordingRenderer3D(game.meta.view);
  const shadows = () => renderer.record(round).look!.shadows!;
  const start = shadows();
  expect(start).toBeGreaterThan(0);
  expect(shadows()).toBe(start);

  round.input({ type: 'action', action: 'left', phase: 'down' });
  expect(shadows()).toBe(start); // At the start of the animation, the tile is still in its old place.
  round.update(0.06);
  const sliding = shadows();
  expect(sliding).toBeGreaterThan(start);
  expect(shadows()).toBe(sliding);
  round.update(0.06);
  const settled = shadows();
  expect(settled).toBeGreaterThan(sliding);
  round.update(0.06);
  expect(shadows()).toBe(settled);
});
