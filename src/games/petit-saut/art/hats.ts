/**
 * Hats, and how they sit on a head. A hat is drawn on its own, five cubes wide, its foot on the ground. Its colours are digits, so
 * that they never meet the letters of a hero. See model.ts for how to read the drawings.
 */
import type { HeroId } from '../heroes';
import { HAT_IDS, type HatId } from '../path';
import { HERO_ART, type HeroArt } from './heroes';
import type { Paint, Part } from './model';
import type { Rig, Twin } from './twin';
import { CUBE, readVoxels, type View } from './voxels';

/** Columns of a hat drawing. */
const WIDE = 5;

export const HAT_PAINT: Paint = {
  1: 0xf6d27a, 2: 0xd9534f, 3: 0xfff4e4, 4: 0x3f8fc4, 5: 0xff8fb0, 6: 0xffd24a, 7: 0x5fae5a, 8: 0xd8e2f0, 9: 0x8a5fc0, 0: 0x3b8a52,
};

/** Whether a letter of a drawing belongs to a hat. */
export const isHat = (letter: string): boolean => letter in HAT_PAINT;

const petal = (color: string, angle: number, radius = 0.21): Part => ['ball', color, Math.cos(angle) * radius, 0.06, Math.sin(angle) * radius, 0.09, 0.08, 0.09];

export const HATS: Readonly<Record<HatId, Twin>> = {
  paille: {
    soft: [['can', '1', 0, 0.03, 0, 0.35, 0.05], ['can', '1', 0, 0.14, 0, 0.2, 0.2], ['can', '2', 0, 0.09, 0, 0.21, 0.07]],
    cubes: [[0, 1, '11111'], [2, 2, '.111.'], [0, 1, `
      .111.
      .222.
      .....`]],
  },
  bonnet: {
    soft: [
      ['can', '3', 0, 0.06, 0, 0.25, 0.12], ['ball', '2', 0, 0.13, 0, 0.23, 0.22, 0.23], ['ball', '3', 0, 0.38, 0, 0.09, 0.09, 0.09],
    ],
    cubes: [[0, 1, '33333'], [2, 2, '.333.'], [0, 1, `
      .222.
      .....`], [0, 0, `
      ..3..
      .222.
      .....
      .....`]],
  },
  fleurs: {
    soft: [
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => petal((['5', '3', '6'] as const)[i % 3], (i * Math.PI * 2) / 7, 0.22)),
      ['can', '7', 0, 0.03, 0, 0.22, 0.05],
    ],
    cubes: [[2, 2, '.565.'], [1, 1, '5...3'], [0, 0, '6...5'], [2, 2, `
      ..3..
      .....`], [0, 0, `
      5...6
      .....`]],
  },
  bateau: {
    soft: [
      ['box', '3', 0, 0.08, 0, 0.6, 0.12, 0.26], ['tip', '8', 0, 0.24, 0, 0.16, 0.26],
      ['box', '8', 0.27, 0.15, 0, 0.1, 0.09, 0.2], ['box', '8', -0.27, 0.15, 0, 0.1, 0.09, 0.2], ['box', '4', 0, 0.08, 0.135, 0.42, 0.04, 0.01],
    ],
    cubes: [[0, 1, `
      8...8
      33333`], [0, 0, `
      ..8..
      .888.
      .....`], [2, 2, '.343.']],
  },
  toque: {
    soft: [
      ['can', '3', 0, 0.1, 0, 0.19, 0.2], ['ball', '3', 0.1, 0.28, 0.06, 0.16, 0.13, 0.16], ['ball', '3', -0.1, 0.28, 0.06, 0.16, 0.13, 0.16],
      ['ball', '8', 0, 0.3, -0.1, 0.17, 0.14, 0.15], ['can', '8', 0, 0.04, 0, 0.2, 0.05],
    ],
    cubes: [[0, 1, `
      .333.
      .888.`], [0, 1, `
      33333
      .....
      .....`], [2, 2, `
      .383.
      .....
      .....`], [0, 0, `
      .333.
      .....
      .....
      .....`]],
  },
  feuille: {
    soft: [
      ['ball', '7', -0.05, 0.05, 0, 0.33, 0.045, 0.24], ['box', '0', -0.05, 0.085, 0, 0.5, 0.02, 0.03], ['tip', '7', 0.3, 0.05, 0, 0.12, 0.22, 1.57],
      ['box', '0', -0.4, 0.14, 0, 0.05, 0.18, 0.05],
    ],
    cubes: [[0, 1, '7777.'], [0, 0, '00007'], [2, 2, '.77..'], [0, 0, `
      0....
      .....`]],
  },
  helice: {
    soft: [
      ['ball', '4', 0, 0.02, 0, 0.24, 0.2, 0.24], ['box', '6', 0.24, 0.04, 0, 0.22, 0.04, 0.26, 0.015], ['can', '2', 0, 0.26, 0, 0.025, 0.12],
      ['box', '2', 0, 0.33, 0.15, 0.09, 0.03, 0.26, 0.01], ['box', '6', 0, 0.33, -0.15, 0.09, 0.03, 0.26, 0.01],
    ],
    cubes: [[0, 1, '44466'], [2, 2, '.44..'], [0, 1, `
      .44..
      .....`], [0, 0, `
      ..2..
      .....
      .....`], [0, 2, `
      ..6..
      .....
      .....
      .....`], [0, 0, `
      ..2..
      .....
      .....
      .....`]],
  },
  champignon: {
    soft: [
      ['can', '3', 0, 0.05, 0, 0.13, 0.1], ['ball', '9', 0, 0.12, 0, 0.32, 0.2, 0.32], ['ball', '3', 0.14, 0.26, 0.1, 0.07, 0.05, 0.07],
      ['ball', '3', -0.14, 0.26, 0.08, 0.06, 0.05, 0.06], ['ball', '3', 0, 0.3, -0.12, 0.07, 0.04, 0.07],
    ],
    cubes: [[0, 2, '99999'], [2, 2, '93939'], [0, 1, `
      .999.
      .....`], [1, 1, `
      .3.3.
      .....`], [0, 0, `
      ..3..
      .....`]],
  },
};

/** Column of the head under the middle of a hat, and how much the hat grows. The height is read from the drawing of the hero. */
export interface Head {
  readonly column: number;
  readonly on?: 'head';
  readonly size: number;
  readonly sink?: number;
}
const HEADS: Readonly<Record<HeroId, Head>> = {
  herisson: { column: 4, size: 1, sink: 1 },
  lapin: { column: 5, on: 'head', size: 0.82 },
  tortue: { column: 7, on: 'head', size: 0.72 },
  girafe: { column: 5, on: 'head', size: 0.72 },
  cactus: { column: 3, size: 0.9 },
  flamant: { column: 6, on: 'head', size: 0.7 },
  pieuvre: { column: 4, size: 1 },
  bonhomme: { column: 4, on: 'head', size: 1 },
};

/** Height of the drawings above a column, in cubes. */
function topAt(views: readonly View[], column: number): number {
  const { nx, ny, nz, cells } = readVoxels(views);
  for (let y = ny - 1; y >= 0; y--) if (cells[column + nx * (y + ny * ((nz - 1) / 2))] || cells[column + nx * (y + ny * ((nz + 1) / 2))]) return y + 1;
  return 0;
}

const move = (part: Part, [x, y, z]: readonly [number, number, number]): Part => {
  const [kind, color, px, py, pz, ...rest] = part;
  return [kind, color, px + x, py + y, pz + z, ...rest] as unknown as Part;
};

const known = new Map<HeroArt, (HeroArt | undefined)[]>();

/** A drawing with a hat in the place of its own hat or flower. The same object comes back for the same pair. */
export function crowned(art: HeroArt, { column, on, sink = 0 }: Head, hat: HatId | null): HeroArt {
  if (!hat) return art;
  let hats = known.get(art);
  if (!hats) known.set(art, (hats = []));
  let found = hats[HAT_IDS.indexOf(hat)];
  if (!found) {
    const { rig, paint } = art;
    const up = topAt(on && rig.head ? rig.head.cubes : rig.body.cubes, column) - sink;
    const left = column - (WIDE - 1) / 2;
    const pivot = [(left + WIDE / 2 - rig.columns / 2) * CUBE, up * CUBE, 0] as const;
    const place = ([from, to, rows]: View): View => {
      const lines = rows.trim().split('\n').map((line) => '.'.repeat(left) + line.trim());
      return [from, to, [...lines, ...Array<string>(up).fill('.'.repeat(left + WIDE))].join('\n')];
    };
    const { soft, cubes } = HATS[hat];
    const top: Rig['top'] = { pivot, on, soft: soft.map((part) => move(part, pivot)), cubes: cubes.map(place) };
    found = { paint: { ...paint, ...HAT_PAINT }, rig: { ...rig, top } };
    hats[HAT_IDS.indexOf(hat)] = found;
  }
  return found;
}

export const wearing = (hero: HeroId, hat: HatId | null): HeroArt => crowned(HERO_ART[hero], HEADS[hero], hat);

export const hatSize = (hero: HeroId): number => HEADS[hero].size;
