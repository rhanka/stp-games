import { expect, it } from 'vitest';
import { TurntableRig } from './turntable';

it('turns at the chosen speed, pauses under a finger and leaves manual inspection still with reduced motion', () => {
  const rig = new TurntableRig({ option: 'piece' });
  const start = 32 * Math.PI / 180;
  rig.step(1, false);
  expect(rig.angle).toBeCloseTo(start + 0.45);
  rig.down(100, 0);
  rig.step(1, false);
  expect(rig.angle).toBeCloseTo(start + 0.45);
  expect(rig.release(150, 600)).toBe(0);
  rig.step(3, true);
  expect(rig.angle).toBeCloseTo(start + 1.15);
  rig.reset();
  rig.step(3, true);
  expect(rig.angle).toBe(start);
});

it('steps once on a flick, never on a tap', () => {
  const rig = new TurntableRig({ option: 'piece', spinRadPerSec: 0 });
  for (const [end, step] of [[10, 1], [98, 0], [160, -1]]) {
    rig.down(100, 0);
    expect(rig.release(end, 140)).toBe(step);
    expect(rig.release(end, 150)).toBe(0);
  }
});
