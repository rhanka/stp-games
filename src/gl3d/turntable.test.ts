import { expect, it, vi } from 'vitest';
import { RecordingRenderer3D } from './testing';
import { stand, TurntableRig } from './turntable';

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

it('rests while held, without spin and after inertia decays', () => {
  const rig = new TurntableRig({ option: 'piece', spinRadPerSec: 0 });
  expect(rig.moving).toBe(false);
  rig.down(0, 0);
  rig.move(20, 60);
  expect(rig.moving).toBe(false);
  rig.release(20, 70);
  expect(rig.moving).toBe(true);
  rig.step(3, false);
  expect(rig.moving).toBe(false);
});

it('ignores another finger, keeps the angle on cancellation and rejects vertical swipes', () => {
  const rig = new TurntableRig({ option: 'piece' });
  rig.down(100, 0, 10, 1);
  rig.move(120, 50, 10, 1);
  const angle = rig.angle;
  rig.move(200, 60, 10, 2);
  rig.cancel(2);
  expect(rig.angle).toBe(angle);
  expect(rig.release(155, 80, 10, 1)).toBe(-1);
  rig.down(100, 100, 10, 3);
  const before = rig.angle;
  rig.move(155, 130, 110, 3);
  expect(rig.release(155, 160, 110, 3)).toBe(0);
  expect(rig.angle).toBe(before);
  rig.down(100, 200, 10, 4);
  rig.cancel(4);
  expect(rig.angle).toBe(before);
  expect(rig.release(155, 260, 10, 4)).toBe(0);
});

it('keeps turning across the origin even with vertical drift', () => {
  const rig = new TurntableRig({ option: 'piece' });
  const start = rig.angle;
  rig.down(180, 0, 120);
  rig.move(260, 50, 127);
  expect(rig.angle).toBeGreaterThan(start);
  rig.move(182, 90, 127);
  rig.move(110, 130, 150);
  expect(rig.angle).toBeLessThan(start);
  expect(rig.release(110, 150, 150)).toBe(1);
});

it('waits out initial shake but sticks with a vertical scroll even if it bends sideways', () => {
  const rig = new TurntableRig({ option: 'piece' });
  rig.down(0, 0);
  rig.move(1, 10, 7);
  expect(rig.release(60, 100, 9)).toBe(-1);
  const start = rig.angle;
  rig.down(0, 200);
  rig.move(3, 210, 4);
  rig.move(5, 220, 30);
  expect(rig.release(80, 300, 35)).toBe(0);
  expect(rig.angle).toBe(start);
});

it('moves only the model while keeping the Showcase camera and plinth still', () => {
  const renderer = new RecordingRenderer3D();
  const draw = stand({ option: 'piece' }, 1, 1);
  const rotate = vi.spyOn(renderer, 'rotateY');
  const box = () => renderer.box(0, 0.25, 0, 1, 0.5, 1, renderer.theme.accent);
  draw(renderer, { angle: 0.6, place: 0, size: 1 }, box);
  const camera = renderer.camera;
  const plinth = renderer.shapes('cylinder');
  draw(renderer, { angle: 0.7, place: 0.4, size: 0.9 }, box);
  expect(renderer.camera).toBe(camera);
  expect(renderer.shapes('cylinder')).toEqual(plinth);
  const [model] = renderer.shapes('box');
  expect(model.position[0]).toBeGreaterThan(0);
  expect(model.scale[0]).toBeCloseTo(0.9);
  expect(rotate).toHaveBeenLastCalledWith(0.7);
});
