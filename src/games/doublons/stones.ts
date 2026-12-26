import { mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import { type Mesh, type Point2, plate } from '../../gl3d/shapes';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
const DARK_INK = hex(0x1f1812);
const LIGHT_INK = hex(0xfffaf0);
const WHITE = hex(0xffffff);
const BLACK = hex(0x0b080a);

export interface StoneSpec {
  readonly rank: number;
  readonly sides: number;
  /** Offset in radians in 2D (y down); 3D flips y to -z. */
  readonly phase: number;
  readonly radius: number;
  readonly fill: Color;
  readonly crown: Color;
  readonly rim: Color;
  readonly table: Color;
  readonly ink: Color;
  readonly unit: readonly number[];
}

function makeStone(rank: number, sides: number, phase: number, radius: number, color: number, darkText: boolean, ink = darkText ? DARK_INK : LIGHT_INK): StoneSpec {
  const fill = hex(color);
  const unit: number[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = phase + (i * Math.PI * 2) / sides;
    unit.push(Math.cos(angle), Math.sin(angle));
  }
  return {
    rank, sides, phase, radius, fill, ink, unit,
    crown: mix(fill, WHITE, darkText ? 0.2 : 0.28),
    rim: mix(fill, BLACK, 0.42),
    table: darkText ? mix(fill, WHITE, 0.18) : mix(fill, BLACK, 0.16),
  };
}

export const PLINTH_SIZE = 0.9;
export const STONE_TARGET_3D = PLINTH_SIZE * 0.86;
const STONE_HEIGHT = 0.22;

/** Eleven distinct cut stones: growing side count, own colour, and written rank. */
export const STONES: readonly StoneSpec[] = [
  // Smoky slate quartz stands out clearly against the ivory plinth in 3D.
  makeStone(1, 3, -Math.PI / 2, 0.41, 0x5d6e7e, false),
  makeStone(2, 4, -Math.PI / 2, 0.42, 0x94212e, false),
  makeStone(3, 5, -Math.PI / 2, 0.42, 0x1b498c, false),
  makeStone(4, 6, Math.PI / 6, 0.43, 0x115c3c, false),
  makeStone(5, 7, -Math.PI / 2, 0.43, 0xf2b938, true),
  makeStone(6, 8, Math.PI / 8, 0.44, 0x5c3091, false),
  makeStone(7, 9, -Math.PI / 2, 0.44, 0xa61c4f, false),
  makeStone(8, 10, Math.PI / 10, 0.45, 0x5bc9d4, true, hex(0x122326)),
  makeStone(9, 11, -Math.PI / 2, 0.45, 0x78cc5c, true, hex(0x162b14)),
  makeStone(10, 12, Math.PI / 12, 0.46, 0xa3370c, false),
  makeStone(11, 14, Math.PI / 14, 0.47, 0xf7f4ec, true, hex(0x1d2838)),
];

const meshes: (Mesh | null)[] = Array<Mesh | null>(STONES.length).fill(null);

export function stoneMesh(rank: number): Mesh {
  const index = Math.max(0, Math.min(STONES.length - 1, rank - 1));
  const cached = meshes[index];
  if (cached) return cached;
  const { sides, phase } = STONES[index];
  const raw: readonly Point2[] = Array.from({ length: sides }, (_, i) => {
    const angle = -phase + (i * Math.PI * 2) / sides;
    return [Math.cos(angle), Math.sin(angle)] as const;
  });
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of raw) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const fit = STONE_TARGET_3D / Math.max(maxX - minX, maxY - minY);
  const points: Point2[] = raw.map(([x, y]) => [x * fit, y * fit] as const);
  const bevel = sides === 3 ? 0.065 : 0.085;
  return (meshes[index] = plate(points, STONE_HEIGHT, bevel));
}
