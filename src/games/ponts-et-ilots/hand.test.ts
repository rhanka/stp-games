import { expect, it } from 'vitest';
import { flatEye } from '../../tiles/eye';
import { upright } from '../../tiles/layout';
import { Hand, touch, tray } from './hand';
import { read } from './rules';

const map = read('131/.../.1.');
const plan = touch(map, flatEye(upright, 3, 3, tray), upright);

it('takes a fast drag slightly off course once, even with no move events', () => {
  const hand = new Hand();
  const [p, q] = plan.points;
  const end = { x: q.x, y: q.y + 18 };
  expect(hand.pointer(map, plan, 'down', p)).toBeUndefined();
  expect(hand.pointer(map, plan, 'up', end)).toEqual({ a: 0, b: 1 });
  expect(hand.pointer(map, plan, 'up', end)).toBeUndefined();
  hand.pointer(map, plan, 'down', p);
  hand.pointer(map, plan, 'move', q);
  hand.key(map, 'right');
  expect(hand.pointer(map, plan, 'up', end)).toBeUndefined();
});

it('accepts two taps and leaves jumps for the rules to reject', () => {
  const hand = new Hand();
  const tap = (at: number) => {
    hand.pointer(map, plan, 'down', plan.points[at]);
    return hand.pointer(map, plan, 'up', plan.points[at]);
  };
  expect(tap(0)).toBe('select');
  expect(tap(2)).toEqual({ a: 0, b: 2 });
  expect(tap(1)).toBe('select');
  expect(tap(3)).toEqual({ a: 1, b: 3 });
});
