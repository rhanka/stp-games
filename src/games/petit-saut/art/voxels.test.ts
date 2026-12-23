import { describe, expect, it } from 'vitest';
import type { Part } from './model';
import { CUBE, mergeVoxels, readVoxels, spriteOf, stretch, type View, type Voxels } from './voxels';
import { HERO_ART } from './heroes';
import { WORLDS } from '../worlds';
import { CART_SIZES, LOG_SIZES } from '../rules';

const BLOCK: View[] = [[0, 1, `
  aaaa
  abba
  aaaa`]];

/** Fills a grid again from the boxes, and counts how many times each cube is covered. */
function fill({ nx, ny, nz, letters }: Voxels, parts: readonly Part[]) {
  const colors = Array.from({ length: nx * ny * nz }, () => new Set<string>());
  for (const [, color, x, y, z, width, height, depth = 0] of parts) {
    const from = [x / CUBE + nx / 2 - width / CUBE / 2, (y - height / 2) / CUBE, z / CUBE + nz / 2 - (depth as number) / CUBE / 2].map(Math.round);
    const size = [width, height, depth as number].map((value) => Math.round(value / CUBE));
    for (let dz = 0; dz < size[2]; dz++) {
      for (let dy = 0; dy < size[1]; dy++) {
        for (let dx = 0; dx < size[0]; dx++) colors[from[0] + dx + nx * (from[1] + dy + ny * (from[2] + dz))].add(color);
      }
    }
  }
  return { colors, letters };
}

/** Each cube that can be seen has its colour, once, and no box goes where there is no cube. */
function check(voxels: Voxels): number {
  const parts = mergeVoxels(voxels);
  const { nx, ny, nz, cells, letters } = voxels;
  const at = (x: number, y: number, z: number) => (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? 0 : cells[x + nx * (y + ny * z)]);
  const { colors } = fill(voxels, parts);
  for (let i = 0; i < cells.length; i++) {
    const [x, y, z] = [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))];
    const seen = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([dx, dy, dz]) => !at(x + dx, y + dy, z + dz));
    if (!cells[i]) expect(colors[i].size).toBe(0);
    else if (seen) expect([...colors[i]]).toEqual([letters[cells[i] - 1]]);
  }
  return parts.length;
}

describe('cubes from text', () => {
  it('reads side views on both sides of the middle, the last line on the ground', () => {
    const voxels = readVoxels([[0, 1, `
      aa
      ab`], [1, 1, `
      .c`]]);
    expect([voxels.nx, voxels.ny, voxels.nz, voxels.letters]).toEqual([2, 2, 3, 'abc']);
    expect([...voxels.cells]).toEqual([1, 3, 1, 1, 1, 2, 1, 1, 1, 3, 1, 1]);
    expect([...readVoxels([[1, 1, 'a']], 1).cells]).toEqual([0, 0, 1]);
    expect([...readVoxels([[0, 1, 'a'], [1, 1, '_']]).cells]).toEqual([0, 1, 0]);
  });

  it('makes a drawing longer without breaking its ends', () => {
    expect(stretch('xabcy', 1, 4, 9)).toBe('xabcabcay');
    expect(stretch('xabcy', 1, 4, 5)).toBe('xabcy');
  });

  it('merges neighbours, and spends nothing on what is hidden', () => {
    expect(mergeVoxels(readVoxels([[0, 2, 'aaaa\naaaa\naaaa']]))).toEqual([['box', 'a', 0, 0.1875, 0, 0.5, 0.375, 0.625]]);
    expect(check(readVoxels(BLOCK))).toBeLessThanOrEqual(7);
  });

  it('keeps every visible cube of every model, with few boxes', () => {
    const twins = WORLDS.flatMap((world) => [
      ...Object.values(world.blocks), ...world.decor, ...world.sides, ...world.behind, ...world.far, ...(world.spring ? [world.spring] : []),
      ...CART_SIZES.flatMap((size) => ([1, 2, 3] as const).flatMap((kind) => [false, true].map((belt) => world.cart(size, kind, belt)))),
      ...LOG_SIZES.flatMap((size) => [false, true].map((dives) => world.float(size, dives))),
    ]);
    for (const { cubes, soft } of twins) {
      expect(check(readVoxels(cubes))).toBeLessThan(75);
      expect(soft.length).toBeGreaterThan(0);
    }
    for (const { rig } of Object.values(HERO_ART)) check(readVoxels(rig.body.cubes));
  });

  it('makes what moves exactly as long as the rules say, in both looks', () => {
    for (const world of WORLDS) {
      const things = [
        ...CART_SIZES.flatMap((size) => ([1, 2, 3] as const).flatMap((kind) => [false, true].map((belt) => [size, world.cart(size, kind, belt)] as const))),
        ...LOG_SIZES.flatMap((size) => [false, true].map((dives) => [size, world.float(size, dives)] as const)),
      ];
      for (const [size, { cubes, soft }] of things) {
        expect(readVoxels(cubes).nx * CUBE).toBe(size);
        // A shaft or a nose may go out by less than the half width of the hero.
        const reach = Math.max(...soft.map((part) => Math.abs(part[2]) + (part[0] === 'box' ? part[5] / 2 : part[0] === 'ball' ? part[5] : part[0] === 'can' ? (part[7] === 'x' ? part[6] / 2 : part[5]) : 0)));
        expect(reach).toBeGreaterThan(size / 2 - 0.2);
        expect(reach).toBeLessThanOrEqual(size / 2 + 0.22);
      }
    }
  });

  it('gives flat pictures from four sides, the front darker than the top', () => {
    const voxels = readVoxels([[0, 0, `
      a.
      ab`]]);
    const [right, left, up, down] = (['right', 'left', 'up', 'down'] as const).map((facing) => spriteOf(voxels, facing));
    expect(right.letters.length).toBeGreaterThan(2);
    expect([...right.runs].length / 4).toBe(right.letters.length);
    expect(Math.max(...right.runs.filter((_, i) => i % 4 === 0))).toBe(-Math.min(...left.runs.filter((_, i) => i % 4 === 0)) - 1);
    expect(up.letters).toContain('a');
    expect(down.letters).toContain('b');
    expect(new Set(right.tops)).toEqual(new Set([0, 1]));
  });
});
