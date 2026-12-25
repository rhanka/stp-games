import { expect, it } from 'vitest';
import { type Act, type Weighted } from '../../platform/weight';
import { BONES, poseOf } from './pose';

const her = (given: Partial<Weighted>) => ({ act: 'stand', since: 0, face: 1, vx: 0, vy: 0, x: 3, y: 5, h: 1.75, w: 0.6, ground: true, jump: 'stand', fromX: 3, fromY: 5, toX: 3.65, toY: 7, ...given }) as Weighted;
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

it('keeps the length of her bones, whatever she does', () => {
  for (const act of ['stand', 'bend', 'air', 'land', 'knee', 'roll', 'low', 'catch', 'hang', 'pull', 'lower', 'swim', 'out', 'step', 'hurt'] as const satisfies readonly Act[]) for (const face of [1, -1] as const) for (let since = 0; since < 50; since++) for (const vx of [0, 1.6, 5.2]) {
    const { hip, chest, knees, feet, elbows, hands, head } = poseOf(her({ act, since, face, vx: vx * face, vy: 4 - since / 5, x: 3 + since * 0.03 }));
    const text = `${act} ${since} ${vx}`;
    for (const i of [0, 1]) {
      expect(far(hip, knees[i]), text).toBeCloseTo(BONES.thigh, 2);
      expect(far(knees[i], feet[i]), text).toBeCloseTo(BONES.shin, 2);
      expect(far(elbows[i], hands[i]), text).toBeCloseTo(BONES.forearm, 2);
    }
    for (const point of [hip, chest, head, ...knees, ...feet, ...elbows, ...hands]) expect(point.every(Number.isFinite), text).toBe(true);
  }
});
it.each([1.6, 5.2])('at %s m/s, a foot on the ground does not slide', (vx) => {
  let planted = 0;
  for (let i = 0; i < 300; i++) {
    const [a, b] = [i, i + 1].map((at) => ({ x: 3 + (at * vx) / 60, pose: poseOf(her({ vx, x: 3 + (at * vx) / 60 })) }));
    for (const foot of [0, 1]) {
      const [before, after] = [a.pose.feet[foot], b.pose.feet[foot]];
      if (before[1] > 0.0801 || after[1] > 0.0801) continue;
      planted++;
      expect(Math.abs(b.x + after[0] - a.x - before[0])).toBeLessThan(0.02);
    }
  }
  expect(planted).toBeGreaterThan(100);
});
