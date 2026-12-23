import { describe, expect, it } from 'vitest';
import { createHand } from './controls';
import { REST } from './rules';

const at = (phase: 'down' | 'move' | 'up', x: number, y: number) => ({ type: 'pointer', phase, x, y, finger: 0 }) as const;

describe('one thumb', () => {
  it('turns by how far it is pulled, tucks when it is still, stands up when it leaves', () => {
    const hand = createHand();
    const out = { ...REST };
    hand.input(at('down', 100, 300));
    hand.step(out, false);
    expect(out).toMatchObject({ steer: 0, tuck: true, jump: false });
    hand.input(at('move', 130, 300));
    hand.step(out, false);
    const some = out.steer;
    hand.input(at('move', 158, 300));
    hand.step(out, false);
    expect(some).toBeGreaterThan(0);
    expect(out.steer).toBeCloseTo(1);
    // The anchor follows: coming back answers at once.
    hand.input(at('move', 230, 300));
    hand.input(at('move', 190, 300));
    hand.step(out, false);
    expect(out.steer).toBeLessThan(0.3);
    hand.input(at('up', 190, 300));
    hand.step(out, false);
    expect(out).toMatchObject({ steer: 0, tuck: false });
  });
  it('jumps once for a flick, and does a trick for a stroke in the air', () => {
    const hand = createHand();
    const out = { ...REST };
    hand.input(at('down', 100, 300));
    hand.input(at('move', 104, 260));
    hand.step(out, false);
    expect(out.jump).toBe(true);
    hand.step(out, true);
    expect(out.jump).toBe(false);
    hand.input(at('move', 60, 262));
    hand.input(at('up', 60, 262));
    hand.step(out, true);
    expect(out.spin).toBe(-1);
    for (let i = 0; i < 30; i++) hand.step(out, true);
    expect(out.spin).toBe(0);
  });
  it('leaves the thumb when a key is pressed: one hand plays', () => {
    const hand = createHand();
    const out = { ...REST };
    hand.input(at('down', 100, 300));
    hand.input(at('move', 158, 300));
    hand.input({ type: 'action', action: 'left', phase: 'down' });
    hand.input(at('move', 170, 300));
    for (let i = 0; i < 30; i++) hand.step(out, false);
    expect(out.steer).toBeLessThan(-0.5);
    expect(hand.ring).toBeNull();
  });
  it('plays all of it with the keys too', () => {
    const hand = createHand();
    const out = { ...REST };
    const key = (action: 'up' | 'right' | 'primary', phase: 'down' | 'up' = 'down') => hand.input({ type: 'action', action, phase });
    key('up');
    hand.step(out, false);
    expect(out.tuck).toBe(true);
    key('primary');
    hand.step(out, false);
    expect(out.jump).toBe(true);
    key('up', 'up');
    hand.step(out, true);
    expect(out.grab).toBe(true);
    key('right');
    hand.step(out, true);
    expect(out.spin).toBe(1);
  });
});
