import { expect, it } from 'vitest';
import { trace } from './trace';

const origin = { x: 0.5, y: 0.5 };
const stroke = (wall = -1) => trace(5, [0], origin, at => at !== wall);

it('walks every edge of a shallow segment and retraces it', () => {
  const move = stroke();
  expect(move({ x: 4.5, y: 1.5 })).toEqual([0, 1, 2, 7, 8, 9]);
  expect(move(origin)).toEqual([0]);
});

it('resolves exact corners in both directions even beside a wall', () => {
  const move = stroke(1);
  expect(move({ x: 2.5, y: 2.5 })).toEqual([0, 5, 6, 7, 12]);
  expect(move(origin)).toEqual([0]);
});

it('can slide past the very corner of a blocked square', () => {
  expect(stroke(1)({ x: 1.54, y: 1.5 })).toEqual([0, 5, 6]);
  expect(stroke(1)({ x: 1.9, y: 1.1 })).toEqual([0]);
});

it('pauses outside, rejoins and never tunnels through a wall', () => {
  const move = stroke(3);
  expect(move({ x: 1.5, y: 0.5 })).toEqual([0, 1]);
  expect(move({ x: 9, y: -2 })).toEqual([0, 1]);
  expect(move({ x: 4.5, y: 0.5 })).toEqual([0, 1, 2]);
  expect(move({ x: 2.5, y: 2.5 })).toEqual([0, 1, 2, 7, 12]);
});

it('cannot draw without a starting square', () => {
  expect(trace(5, [], origin, () => true)({ x: 1.5, y: 1.5 })).toEqual([]);
});

it('retracts a loop all the way to a previously visited square', () => {
  const move = stroke();
  move({ x: 2.5, y: 0.5 });
  move({ x: 2.5, y: 1.5 });
  move({ x: 1.5, y: 1.5 });
  expect(move({ x: 1.5, y: 0.5 })).toEqual([0, 1]);
});
