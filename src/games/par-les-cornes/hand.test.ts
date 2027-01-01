import { beforeEach, describe, expect, it } from 'vitest';
import { createHand, type Hand, THUMB } from './hand';
import { type Cmd, idle } from './race';

let hand: Hand;
beforeEach(() => void (hand = createHand()));
/** `steps` of 1/60 s with the thumb going from one place to another; what was asked at each. */
const slide = (from: readonly [number, number], to: readonly [number, number], steps: number, air: boolean): Cmd[] => Array.from({ length: steps }, (_, i) => {
  const t = (i + 1) / steps;
  hand.input({ type: 'pointer', phase: 'move', x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t });
  return hand.read(air, idle());
});
const down = (x = 200, y = 600) => hand.input({ type: 'pointer', phase: 'down', x, y });
const key = (action: 'up' | 'down' | 'left' | 'right' | 'primary', phase: 'down' | 'up' = 'down') => hand.input({ type: 'action', action, phase });
const count = (cmds: readonly Cmd[], what: keyof Cmd) => cmds.filter((cmd) => cmd[what]).length;

describe('the thumb', () => {
  it('gets low when it is down and turns when it slides', () => {
    expect(hand.read(false, idle())).toEqual(idle());
    down();
    const cmds = slide([200, 600], [200 + THUMB.full, 600], 20, false);
    expect(cmds.every(({ low }) => low)).toBe(true);
    expect(cmds.at(-1)!.steer).toBeCloseTo(1);
    hand.input({ type: 'pointer', phase: 'up', x: 262, y: 600 });
    expect(hand.read(false, idle())).toEqual(idle());
  });

  it('counts in pixels of the screen, whatever the box', () => {
    hand.fit(2);
    down(100, 300);
    hand.input({ type: 'pointer', phase: 'move', x: 100 + THUMB.full / 2, y: 300 });
    expect(hand.read(false, idle()).steer).toBeCloseTo(1);
  });

  it('blasts once for a flick, and once more only for another one', () => {
    down();
    slide([200, 600], [200, 600], 12, false);
    expect(count(slide([200, 600], [204, 520], 8, false), 'turbo')).toBe(1);
    expect(count(slide([204, 520], [204, 515], 30, false), 'turbo')).toBe(0);
    expect(count(slide([204, 515], [204, 440], 8, false), 'turbo')).toBe(1);
  });

  it('does not blast for a slow climb of the thumb, nor for a slanted slide', () => {
    down();
    expect(count(slide([200, 600], [200, 500], 60, false), 'turbo')).toBe(0);
    expect(count(slide([200, 500], [290, 430], 8, false), 'turbo')).toBe(0);
  });

  it('never makes a flip out of a flick that meets the lip', () => {
    for (const before of [1, 3, 5, 7]) {
      hand = createHand();
      down();
      slide([200, 600], [200, 600], 12, false);
      const at = 600 - before * 11;
      const snow = slide([200, 600], [200, at], before, false), air = slide([200, at], [200, 500], 9 - before, true), rest = slide([200, 500], [200, 498], 8, true);
      expect(count([...snow, ...air, ...rest], 'turbo'), `${before}`).toBe(1);
      expect(count([...air, ...rest], 'flip'), `${before}`).toBe(0);
      // A new slide is heard.
      expect(count(slide([200, 498], [200, 440], 8, true), 'flip')).toBeGreaterThan(0);
    }
  });

  it('makes a flip, and no blast, out of a flick that begins at any time after the lip', () => {
    // On the snow the thumb was still, or turning, or coming down; on a slow glass it moves every other step only.
    for (const from of [[200, 600], [140, 600], [200, 570]] as const) for (let after = 0; after <= THUMB.guardMost + 3; after++) for (const every of [1, 2]) {
      hand = createHand();
      down(...from);
      slide(from, [200, 600], 10, false);
      const wait = slide([200, 600], [200, 600], after, true), cmds: Cmd[] = [];
      for (let i = 1; i <= 8; i++) { const t = Math.floor(i / every) * every / 8; cmds.push(...slide([200 + 3 * t, 600 - 85 * t], [200 + 3 * t, 600 - 85 * t], 1, true)); }
      const label = `${from} ${after} ${every}`;
      expect(count([...wait, ...cmds], 'turbo'), label).toBe(0);
      expect(count(wait, 'flip'), label).toBe(0);
      expect(cmds.at(-1), label).toMatchObject({ flip: -1, spin: 0 });
    }
  });

  it('makes a flip out of a thumb put down in the air, and nothing out of one that comes back after a blast', () => {
    down();
    hand.read(false, idle());
    hand.input({ type: 'pointer', phase: 'up', x: 200, y: 600 });
    hand.read(true, idle());
    down();
    const cmds = slide([200, 600], [200, 520], 8, true);
    expect(count(cmds, 'turbo')).toBe(0);
    expect(cmds.at(-1)!.flip).toBe(-1);
    hand = createHand();
    down();
    expect(count(slide([200, 600], [200, 540], 6, false), 'turbo')).toBe(1);
    expect(count(slide([200, 540], [200, 590], 10, true), 'flip')).toBe(0);
  });

  it('makes a flip, and no blast, out of a flick that begins well after the lip', () => {
    down();
    slide([200, 600], [200, 600], 60, true);
    const cmds = [...slide([200, 600], [203, 515], 8, true), ...slide([203, 515], [203, 515], 20, true)];
    expect(count(cmds, 'turbo')).toBe(0);
    expect(cmds.at(-1)).toMatchObject({ flip: -1, spin: 0 });
  });

  it('starts a figure only from a slide made in the air', () => {
    down();
    slide([200, 600], [260, 600], 10, false);
    expect(count(slide([260, 600], [260, 600], 30, true), 'spin')).toBe(0);
    expect(slide([260, 600], [320, 600], 8, true).at(-1)!.spin).toBe(1);
  });

  it('turns one way for a straight slide, both ways for a slanted one', () => {
    const last = (x: number, y: number) => {
      hand = createHand();
      down();
      slide([200, 600], [200, 600], 10, true);
      return slide([200, 600], [200 + x, 600 + y], 10, true).at(-1)!;
    };
    expect(last(50, 18)).toMatchObject({ spin: 1, flip: 0 });
    expect(last(-18, -50)).toMatchObject({ spin: 0, flip: -1 });
    const both = last(44, 44);
    expect(Math.min(both.spin, both.flip)).toBeGreaterThan(0.8);
  });

  it('holds the board when it is still', () => {
    down();
    const cmds = slide([200, 600], [202, 601], 30, true);
    expect(cmds[3].grab).toBe(false);
    expect(cmds.at(-1)!.grab).toBe(true);
  });

  it('does not hold the board under a thumb that goes on moving, even slowly', () => {
    down();
    slide([200, 600], [200, 600], 20, false);
    slide([200, 600], [200, 600], THUMB.guardMost + 1, true);
    expect(count(slide([200, 600], [320, 600], 60, true).slice(THUMB.hold), 'grab')).toBe(0);
    hand = createHand();
    down();
    expect(count(slide([200, 600], [200, 600], THUMB.hold, true), 'grab')).toBe(0);
  });

  it('plays a tap that no step has seen as a short push, once', () => {
    down();
    hand.input({ type: 'pointer', phase: 'up', x: 200, y: 600 });
    const cmds = Array.from({ length: 40 }, () => hand.read(false, idle()));
    expect(count(cmds, 'low')).toBe(THUMB.quick);
    expect(count(cmds, 'turbo') + count(cmds, 'steer')).toBe(0);
    expect(cmds.slice(THUMB.quick).every(({ low }) => !low)).toBe(true);
  });
});

describe('the keys', () => {
  it('ride with the four arrows, or their letters, and the space bar: the page sends the same actions', () => {
    key('primary');
    key('right');
    expect(hand.read(false, idle())).toMatchObject({ low: true, steer: 1 });
    key('primary', 'up');
    key('right', 'up');
    key('down');
    expect(hand.read(false, idle())).toMatchObject({ low: true, steer: 0 });
    expect(hand.byKeys).toBe(true);
  });

  it('blast once for a press, however long it is held', () => {
    key('up');
    const cmds = Array.from({ length: 60 }, () => hand.read(false, idle()));
    expect(count(cmds, 'turbo')).toBe(1);
    expect(cmds[0].turbo).toBe(true);
  });

  it('need a new press in the air: a turn or a blast held over the lip starts no figure', () => {
    for (const action of ['left', 'up', 'down', 'primary'] as const) key(action);
    hand.read(false, idle());
    expect(hand.read(true, idle())).toEqual(idle());
    key('left', 'up');
    key('left');
    expect(hand.read(true, idle())).toMatchObject({ spin: -1, flip: 0 });
    key('up', 'up');
    key('up');
    expect(hand.read(true, idle())).toMatchObject({ flip: -1, turbo: false });
    // Back on the snow with the key still down: no blast.
    expect(hand.read(false, idle())).toMatchObject({ turbo: false, low: true });
  });

  it('forget everything when the page lets go', () => {
    key('primary');
    down();
    hand.release();
    expect(hand.read(false, idle())).toEqual(idle());
  });
});
