import { expect, it } from 'vitest';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import table from '../tables/twenty-thousand-leagues';
import { solidView } from './parts';
import { tell } from './story';

it('brings the parts of each step to the picture: four arms with the squid, then the whirlpool with its foam, with two balls, one of them through the ship', () => {
  const r = new RecordingRenderer3D({ width: 360, height: 592 });
  const seen = { arms: 0, swirl: false, rides: false, pairs: 0, updates: 0 };
  const most = new Map<number, number>();
  tell(table, solidView, (view, { step }, { sim }) => {
    const on = (id: string) => sim.on[sim.world.byId[id].index];
    seen.arms = Math.max(seen.arms, ['arm1', 'arm2', 'arm3', 'arm4'].filter(on).length);
    seen.swirl ||= on('swirl');
    seen.rides ||= sim.balls.some(({ rail }) => rail !== null && rail.ride > 0);
    seen.updates++;
    if (sim.balls.length === 2) seen.pairs++;
    most.set(step, Math.max(most.get(step) ?? 0, r.record({ render3d: (r3) => view.render(r3, null) }).stats().triangles));
  });
  expect(seen).toMatchObject({ arms: 4, swirl: true, rides: true });
  expect(seen.pairs / seen.updates).toBeGreaterThan(0.98); // a lost ball comes back at the next update
  // The arms and the squid cost what the test of the budget did not see as long as it only wrote the number of the step.
  expect(most.get(2)! - most.get(0)!).toBeGreaterThan(5000);
});
