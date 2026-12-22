import { describe, expect, it } from 'vitest';
import { STEP } from '../../core/testing';
import { createWheel, type Wheel } from './controls';
import { FIELD_HEIGHT, type Pad, padAt, padBox, PADS, VIEW } from './layout';

const centre = (pad: Pad) => {
  const { x, y, width, height } = padBox(pad);
  return [x + width / 2, y + height / 2] as const;
};
const point = (wheel: Wheel, phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number) => wheel.input({ type: 'pointer', phase, x, y });
const key = (wheel: Wheel, action: 'left' | 'right' | 'up' | 'down' | 'primary' | 'secondary', phase: 'down' | 'up') =>
  wheel.input({ type: 'action', action, phase });
/** What the kart is asked for during the next step. */
const next = (wheel: Wheel) => {
  wheel.step(STEP);
  const { steer, drift, brake, bonus } = wheel;
  return { steer, drift, brake, bonus };
};

describe('touch', () => {
  it('has buttons of at least 44 CSS px on a phone', () => {
    const scale = Math.min(336 / VIEW.width, 494 / VIEW.height);
    for (const pad of PADS) {
      expect(Math.min(padBox(pad).width, padBox(pad).height) * scale).toBeGreaterThanOrEqual(44);
      expect(padAt(...centre(pad))).toBe(pad);
    }
    expect(padAt(-20, VIEW.height + 30)).toBe('left');
  });

  it('steers while a side is held, on the road as on the arrows', () => {
    for (const [x, y, steer] of [[60, 200, -1], [300, 200, 1], [...centre('left'), -1], [...centre('right'), 1]]) {
      const wheel = createWheel();
      point(wheel, 'down', x, y);
      for (let i = 0; i < 90; i++) expect(next(wheel).steer).toBe(steer);
      expect(wheel.pressed.left).toBe(steer < 0);
      expect(wheel.pressed.right).toBe(steer > 0);
      point(wheel, 'up', x, y);
      for (let i = 0; i < 12; i++) next(wheel);
      expect(next(wheel).steer).toBe(0);
    }
  });

  it('answers to the shortest tap', () => {
    const wheel = createWheel();
    point(wheel, 'down', 300, 200);
    point(wheel, 'up', 300, 200);
    expect(next(wheel).steer).toBe(1);
  });

  it('steers by the length of a slide, and comes back at once from a long one', () => {
    const wheel = createWheel();
    point(wheel, 'down', 100, 300);
    point(wheel, 'move', 120, 300);
    expect(next(wheel).steer).toBeCloseTo(0.5);
    point(wheel, 'move', 220, 310);
    expect(next(wheel).steer).toBe(1);
    point(wheel, 'move', 180, 310);
    expect(next(wheel).steer).toBeCloseTo(0);
    point(wheel, 'move', 140, 310);
    expect(next(wheel).steer).toBe(-1);
  });

  it('keeps the direction of a quick slide for a moment', () => {
    const wheel = createWheel();
    point(wheel, 'down', 100, 300);
    point(wheel, 'move', 160, 300);
    point(wheel, 'up', 160, 300);
    wheel.input({ type: 'swipe', direction: 'right' });
    expect(next(wheel)).toMatchObject({ steer: 1, bonus: false });
  });

  it('drifts and steers with a single finger', () => {
    const wheel = createWheel();
    const [x, y] = centre('drift');
    point(wheel, 'down', x, y);
    expect(next(wheel)).toMatchObject({ steer: 0, drift: true });
    point(wheel, 'move', x + 40, y - 60);
    expect(next(wheel)).toMatchObject({ steer: 1, drift: true });
    expect(wheel.pressed.drift).toBe(true);
    point(wheel, 'up', x + 40, y - 60);
    for (let i = 0; i < 20; i++) next(wheel);
    expect(next(wheel)).toMatchObject({ steer: 0, drift: false });
  });

  it('uses the bonus on the release, once, only when its button is lit', () => {
    const wheel = createWheel();
    const [x, y] = centre('bonus');
    point(wheel, 'down', x, y);
    for (let i = 0; i < 120; i++) expect(next(wheel).bonus).toBe(false);
    expect(wheel.pressed.bonus).toBe(true);
    point(wheel, 'move', x + 9, y - 6);
    expect(wheel.pressed.bonus).toBe(true);
    point(wheel, 'up', x + 9, y - 6);
    expect(next(wheel).bonus).toBe(true);
    expect(next(wheel).bonus).toBe(false);

    point(wheel, 'down', x, y);
    point(wheel, 'move', x, FIELD_HEIGHT - 80);
    expect(wheel.pressed.bonus).toBe(false);
    point(wheel, 'up', x, FIELD_HEIGHT - 80);
    expect(next(wheel).bonus).toBe(false);
  });

  it('keeps nothing of a finger that a pause cancels', () => {
    for (const [x, y] of [[300, 200], centre('left'), centre('drift')]) {
      const wheel = createWheel();
      point(wheel, 'down', x, y);
      next(wheel);
      point(wheel, 'cancel', x, y);
      expect(Object.values(wheel.pressed)).toEqual([false, false, false, false]);
      expect(next(wheel)).toEqual({ steer: 0, drift: false, brake: false, bonus: false });
    }
    const wheel = createWheel();
    point(wheel, 'down', ...centre('bonus'));
    point(wheel, 'up', ...centre('bonus'));
    point(wheel, 'down', 100, 300);
    point(wheel, 'move', 160, 300);
    point(wheel, 'cancel', 160, 300);
    expect(next(wheel)).toEqual({ steer: 0, drift: false, brake: false, bonus: false });
  });

  it('forgets a cancelled finger, and does nothing for a mouse that hovers', () => {
    const wheel = createWheel();
    point(wheel, 'move', 300, 200);
    expect(next(wheel)).toEqual({ steer: 0, drift: false, brake: false, bonus: false });
    point(wheel, 'down', ...centre('bonus'));
    point(wheel, 'cancel', ...centre('bonus'));
    expect(next(wheel).bonus).toBe(false);
    expect(Object.values(wheel.pressed)).toEqual([false, false, false, false]);
  });
});

describe('keyboard', () => {
  it('steers with the last arrow, drifts, brakes and uses the bonus', () => {
    const wheel = createWheel();
    key(wheel, 'left', 'down');
    expect(next(wheel).steer).toBe(-1);
    key(wheel, 'right', 'down');
    expect(next(wheel).steer).toBe(1);
    key(wheel, 'right', 'up');
    for (let i = 0; i < 20; i++) next(wheel);
    expect(next(wheel).steer).toBe(-1);
    key(wheel, 'left', 'up');
    key(wheel, 'primary', 'down');
    key(wheel, 'down', 'down');
    for (let i = 0; i < 20; i++) next(wheel);
    expect(next(wheel)).toEqual({ steer: 0, drift: true, brake: true, bonus: false });
    key(wheel, 'primary', 'up');
    key(wheel, 'down', 'up');
    expect(next(wheel)).toMatchObject({ drift: false, brake: false });
    for (const action of ['secondary', 'up'] as const) {
      key(wheel, action, 'down');
      expect(next(wheel).bonus).toBe(true);
      key(wheel, action, 'up');
      expect(next(wheel).bonus).toBe(false);
    }
  });
});
