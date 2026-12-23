import { expect, it } from 'vitest';
import { trianglesOf } from '../../../gl3d/scene';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import table from '../tables/twenty-thousand-leagues';
import { solidView } from './parts';
import { tell } from './story';

it('brings the parts of each step to the picture: four arms with the squid, then the whirlpool with its foam while they fall, with two balls, one of them through the ship', () => {
  const r = new RecordingRenderer3D({ width: 360, height: 592 });
  const seen = { arms: 0, falling: 0, swirl: false, rides: false, pairs: 0, updates: 0 };
  const most = new Map<number, number>();
  /** Models drawn four times, with what they weigh: the arms on the floor and those of the squid. */
  const fours = () => r.batches.filter(({ model, count }) => model && count === 4).map((batch) => trianglesOf(batch).count);
  tell(table, solidView, (view, { step, seconds }, { sim }) => {
    const on = (id: string) => sim.on[sim.world.byId[id].index];
    seen.arms = Math.max(seen.arms, ['arm1', 'arm2', 'arm3', 'arm4'].filter(on).length);
    seen.rides ||= sim.balls.some(({ rail }) => rail !== null && rail.ride > 0);
    seen.updates++;
    if (sim.balls.length === 2) seen.pairs++;
    most.set(step, Math.max(most.get(step) ?? 0, r.record({ render3d: (r3) => view.render(r3, null) }).stats().triangles));
    if (!on('swirl')) return;
    seen.swirl = true;
    if (seconds < 0.1) seen.falling = Math.max(seen.falling, fours().length);
  });
  expect(seen).toMatchObject({ arms: 4, falling: 2, swirl: true, rides: true });
  expect(seen.pairs / seen.updates).toBeGreaterThan(0.98); // a lost ball comes back at the next update
  // The arms and the squid cost what the test of the budget did not see as long as it only wrote the number of the step.
  expect(most.get(2)! - most.get(0)!).toBeGreaterThan(5000);
});
