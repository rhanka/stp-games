import { expect, it } from 'vitest';
import { TurntableRig } from '../gl3d/turntable';
import { showcaseMotion } from './showcaseMotion';

it.each([60, 30])('keeps the outgoing pose across selection, drag and reversal at %i fps', fps => {
  const dt = 1000 / fps;
  const rig = new TurntableRig({ option: 'kart' });
  const advance = showcaseMotion(3, 4);
  let previous = advance(3, 0, false);
  let angle = rig.angle;
  let next = 3;
  for (let frame = 1; frame <= fps; frame++) {
    const now = frame * dt;
    if (frame === 2) rig.down(100, now);
    if (frame === 3) rig.move(112, now);
    if (frame === 4) next = 0;
    if (frame === 6) next = 3;
    if (frame === 7) next = 2;
    if (frame === 11) rig.release(112, now);
    rig.step(dt / 1000, false);
    const sample = advance(next, now, false);
    const yaw = rig.angle + sample.pose.angle;
    if (sample.index === previous.index) {
      expect(Math.abs(yaw - angle)).toBeLessThan(0.19);
      expect(Math.abs(sample.pose.place - previous.pose.place)).toBeLessThan(0.65);
      expect(Math.abs(sample.pose.size - previous.pose.size)).toBeLessThan(0.105);
    } else {
      expect(Math.abs(previous.pose.place)).toBeGreaterThan(0.68);
      expect(Math.sign(sample.pose.place)).toBe(-Math.sign(previous.pose.place));
    }
    if (frame === 4) expect(sample).toMatchObject({ index: 3, pose: previous.pose });
    previous = sample;
    angle = yaw;
  }
  expect(previous).toEqual({ index: 2, pose: { angle: 0, place: 0, size: 1 }, moving: false });
});

it('finishes a single-model handoff in 195 ms and switches instantly on request', () => {
  const advance = showcaseMotion(0, 4);
  const rest = { angle: 0, place: 0, size: 1 };
  expect(advance(1, 0, false)).toMatchObject({ index: 0, pose: rest });
  expect(advance(1, 115, false)).toMatchObject({ index: 1, pose: { place: 1 } });
  expect(advance(1, 195, false)).toEqual({ index: 1, pose: rest, moving: false });
  advance(2, 260, false);
  expect(advance(3, 300, true)).toEqual({ index: 3, pose: rest, moving: false });
});
