import { expect, it } from 'vitest';
import { createShelfPacker, rasterSize } from './atlas';

it('packs boxes without overlap, then reports a full atlas', () => {
  const packer = createShelfPacker(100);
  expect(packer.place(60, 30)).toEqual({ x: 0, y: 0 });
  expect(packer.place(40, 40)).toEqual({ x: 60, y: 0 });
  expect(packer.place(50, 60)).toEqual({ x: 0, y: 40 });
  expect(packer.place(60, 10)).toBeNull();
  packer.clear();
  expect(packer.place(100, 100)).toEqual({ x: 0, y: 0 });
  expect(packer.place(101, 1)).toBeNull();
});

it('never rasterises text below the requested size, up to the limit', () => {
  for (let size = 4; size <= 256; size += 0.5) expect(rasterSize(size)).toBeGreaterThanOrEqual(size);
  expect(rasterSize(1000)).toBe(256);
});
