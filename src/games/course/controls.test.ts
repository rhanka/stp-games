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

  it('steers with the last direction thumb pressed, in either finger order, and falls back on release', () => {
    const wheel = createWheel();
    const [lx, ly] = centre('left');
    const [rx, ry] = centre('right');
    const touch = (finger: number, phase: 'down' | 'up', x: number, y: number) =>
      wheel.input({ type: 'pointer', phase, x, y, finger });

    touch(0, 'down', lx, ly);
    expect(next(wheel).steer).toBe(-1);
    touch(1, 'down', rx, ry);
    expect(next(wheel).steer).toBe(1);
    touch(1, 'up', rx, ry);
    for (let i = 0; i < 12; i++) next(wheel);
    expect(next(wheel).steer).toBe(-1);
    touch(0, 'up', lx, ly);

    touch(1, 'down', lx, ly);
    expect(next(wheel).steer).toBe(-1);
    touch(0, 'down', rx, ry);
    expect(next(wheel).steer).toBe(1);
    touch(0, 'up', rx, ry);
    for (let i = 0; i < 12; i++) next(wheel);
    expect(next(wheel).steer).toBe(-1);
    touch(1, 'up', lx, ly);
    for (let i = 0; i < 12; i++) next(wheel);
    expect(next(wheel).steer).toBe(0);
  });

  it('ignores small thumb rolls on drift or off bonus, even after the steering thumb lifts', () => {
    const wheel = createWheel();
    const [lx, ly] = centre('left');
    const [dx, dy] = centre('drift');
    const [bx, by] = centre('bonus');
    const touch = (finger: number, phase: 'down' | 'move' | 'up', x: number, y: number) =>
      wheel.input({ type: 'pointer', phase, x, y, finger });

    touch(0, 'down', lx, ly);
    touch(1, 'down', dx, dy);
    touch(1, 'move', dx + 14, dy);
    for (let i = 0; i < 12; i++) expect(next(wheel)).toMatchObject({ steer: -1, drift: true });
    touch(0, 'up', lx, ly);
    expect(next(wheel)).toMatchObject({ steer: 0, drift: true });
    touch(1, 'move', dx + 26, dy);
    expect(next(wheel)).toMatchObject({ steer: 0, drift: true });
    touch(1, 'up', dx + 26, dy);
    expect(next(wheel).steer).toBe(0);

    point(wheel, 'down', bx, by);
    point(wheel, 'move', bx - 50, by);
    expect(wheel.pressed.bonus).toBe(false);
    expect(next(wheel)).toMatchObject({ steer: 0, bonus: false });
    point(wheel, 'up', bx - 50, by);
    expect(next(wheel)).toMatchObject({ steer: 0, bonus: false });
  });

  it('measures wide slides in CSS px and keeps full turn while a thumb rolls inside an arrow', () => {
    for (const [vw, vh] of [[568, 320], [1280, 800]] as const) {
      const pixel = VIEW.height / (vh - 24);
      const width = (vw - 24) * pixel;
      const height = VIEW.height;
      const font = Math.max(13, 12.1 * pixel);
      const h = Math.max(72, 48 * pixel);
      const arrow = Math.max(64, 46 * pixel);
      const drift = 5 * font;
      const bonus = 7.5 * font;
      const boxes = PADS.map(pad => {
        const x = pad === 'left' ? 8 : pad === 'right' ? 16 + arrow : width - bonus - 8;
        if (pad === 'drift') return { x: x - 8 - drift, y: height - h - 10, width: drift, height: h };
        return { x, y: height - h - 10, width: pad === 'bonus' ? bonus : arrow, height: h };
      });
      const wheel = createWheel(() => ({
        width, height, wide: true, pixel, boxes, font,
        map: { x: 0, y: 0, size: 80 }, place: { x: 0, y: 0, scale: 1 },
      }));

      const rx = width / 2;
      point(wheel, 'down', rx, 200);
      point(wheel, 'move', rx + 20 * pixel, 200);
      expect(next(wheel).steer).toBeCloseTo(0.5);
      point(wheel, 'move', rx + 40 * pixel, 200);
      expect(next(wheel).steer).toBe(1);
      point(wheel, 'up', rx + 40 * pixel, 200);
      wheel.release();

      const left = boxes[0];
      const cx = left.x + left.width / 2;
      const cy = left.y + left.height / 2;
      point(wheel, 'down', cx, cy);
      point(wheel, 'move', cx + 12 * pixel, cy);
      expect(next(wheel).steer).toBe(-1);
      point(wheel, 'move', cx - 12 * pixel, cy);
      expect(next(wheel).steer).toBe(-1);
      for (let i = 0; i < 12; i++) next(wheel);
      point(wheel, 'up', cx + 12 * pixel, cy);
      expect(next(wheel).steer).toBe(0);
    }
  });

  it('clears every held finger when a cancel arrives without a finger number', () => {
    const wheel = createWheel();
    const [lx, ly] = centre('left');
    const [rx, ry] = centre('right');
    const [dx, dy] = centre('drift');

    wheel.input({ type: 'pointer', phase: 'down', x: lx, y: ly, finger: 0 });
    wheel.input({ type: 'pointer', phase: 'down', x: dx, y: dy, finger: 1 });
    expect(next(wheel)).toMatchObject({ steer: -1, drift: true });
    point(wheel, 'cancel', 0, 0);
    expect(Object.values(wheel.pressed)).toEqual([false, false, false, false]);
    expect(next(wheel)).toEqual({ steer: 0, drift: false, brake: false, bonus: false });

    wheel.input({ type: 'pointer', phase: 'down', x: rx, y: ry, finger: 1 });
    expect(next(wheel).steer).toBe(1);
    point(wheel, 'cancel', 0, 0);
    expect(Object.values(wheel.pressed)).toEqual([false, false, false, false]);
    expect(next(wheel)).toEqual({ steer: 0, drift: false, brake: false, bonus: false });
  });

  it('steers fully on the arrow side again when a finger comes back inside it', () => {
    const wheel = createWheel();
    const { x, y, height } = padBox('left');
    const midY = y + height / 2;
    point(wheel, 'down', x + 1, midY);
    point(wheel, 'move', x - 2, midY);
    point(wheel, 'move', x + 11, midY);
    expect(next(wheel).steer).toBe(-1);
    point(wheel, 'move', x - 13, midY);
    expect(next(wheel).steer).toBeCloseTo(-13 / 40);
    point(wheel, 'move', x + 11, midY);
    expect(next(wheel).steer).toBe(-1);
  });

  it('ends steering immediately when a thumb on drift or bonus lifts after sliding', () => {
    for (const pad of ['drift', 'bonus'] as const) {
      const wheel = createWheel();
      const box = padBox(pad);
      const [x, y] = centre(pad);
      const targetX = (pad === 'bonus' ? box.x + box.width : x) + 21;
      point(wheel, 'down', x, y);
      point(wheel, 'move', targetX, y);
      expect(next(wheel).steer).toBeCloseTo(21 / 40);
      point(wheel, 'up', targetX, y);
      expect(next(wheel).steer).toBe(0);
    }
  });

  it('uses the bonus on an up swipe only when that finger began on a direction or the road', () => {
    for (const [start, expected] of [
      [centre('drift'), false],
      [centre('bonus'), false],
      [centre('left'), true],
      [[300, 200] as const, true],
    ] as const) {
      const wheel = createWheel();
      const [x, y] = start;
      point(wheel, 'down', x, y);
      point(wheel, 'move', x, y - 60);
      point(wheel, 'up', x, y - 60);
      wheel.input({ type: 'swipe', direction: 'up' });
      expect(next(wheel).bonus).toBe(expected);
    }
  });

  it('keeps sliding when a finger that began on the road enters a direction arrow', () => {
    for (const [startX, moveX, steer] of [[10, 40, 0.75], [VIEW.width - 10, VIEW.width - 40, -0.75]]) {
      const wheel = createWheel();
      point(wheel, 'down', startX, 430);
      point(wheel, 'move', moveX, 460);
      expect(next(wheel).steer).toBeCloseTo(steer);
      expect(wheel.pressed.left).toBe(steer < 0);
      expect(wheel.pressed.right).toBe(steer > 0);
    }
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
