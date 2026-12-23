import { expect, it } from 'vitest';
import { createCount } from './count';

it('counts the frames of the last second, and keeps the longest one for a while', () => {
  const count = createCount();
  let now = 0;
  const frames = (total: number, each: number) => {
    for (let i = 0; i < total; i++) count.add((now += each));
  };
  expect(count.read(0)).toEqual({ perSecond: 0, longest: 0 });
  frames(120, 1000 / 60);
  expect(count.read(now)).toEqual({ perSecond: 60, longest: 17 });
  frames(1, 180);
  frames(120, 1000 / 30);
  expect(count.read(now)).toEqual({ perSecond: 30, longest: 180 });
  frames(200, 1000 / 30);
  expect(count.read(now).longest).toBe(33);
  now += 20_000; // a pause is not a frame
  frames(30, 20);
  expect(count.read(now)).toEqual({ perSecond: 50, longest: 20 });
});
