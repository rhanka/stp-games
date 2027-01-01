/**
 * What is painted on the eighth table: deep fir-wood floor (`#214C49`), woodland earth path dotted with breadcrumbs, moonlit stream under the
 * duck bridge and lanes, lock thresholds, and the homecoming lantern medallion between the slings. Shared by 3D and 2D.
 */
import type { Color } from '../../../gl/types';
import { arcOf, hex, type Painter } from '../kit';
import type { Place } from '../tables/types';
import { DUCK_MOUTH, STREAM_MARKS } from './hansel-and-gretel.journey';

export const [
  FLOOR, FLOOR_DARK, MOSS, EARTH, PATH, STREAM, FOAM, GINGER, CRUST, WAFER, HONEY, SUGAR, ICING,
  IRON, IRON_LIGHT, BARK, PINE, PINE_DARK, DUCK_WHITE, BEAK, BIRD_WING, NIGHT, BERRY, MINT, MOON,
] = [
  '214c49', '173836', '2c6053', '7d6040', '8a6748', '2b6b7d', 'a9d6df', 'b05439', '7c3824', 'c97848', 'f6cd7a', 'ffe3a0', 'f5ead4',
  '3e4a52', '8c9ea8', '4a2e20', '1c443c', '122d29', 'f5f2ea', 'f07e1c', '9a6b4e', '162226', 'c94556', '65a18d', 'dcebf3',
].map(hex);

/** One convex pine bough / needle frond for floor & medallion trim. */
export function needleShape(p: Painter, x: number, z: number, long: number, wide: number, angle: number, color: Color) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (u: number, v: number): Place => [x + u * c - v * s, z + u * s + v * c];
  p.fill([at(-long * 0.5, 0), at(0, -wide * 0.5), at(long * 0.5, 0), at(0, wide * 0.5)], color);
}

/**
 * The deep pine-forest playfield floor, grouped by colour for compact flat layers (`y < 0.02`, clear of the launcher lane).
 * Floor colours stay rich medium-dark so the polished steel ball pops across every seat, open and under the duck rail.
 */
export function forestFloor(p: Painter) {
  const fine = p.cut < 2;
  const under = (s: number, r: number): Place => [Math.cos(Math.PI * (1 - s)) * r, 5 - Math.sin(Math.PI * (1 - s)) * r];

  // 1. Deep pine-teal forest clearing base (#214C49).
  p.fill([...arcOf([0, 5], 5, 180, 0, fine ? 40 : 20), [5, 21.4], [-5, 21.4]], FLOOR, [0, 8]);

  // 2. Darker fir-shadow hollows around the upper clearing and center.
  for (const [x, z, r] of [[-1.5, 2.6, 1.65], [1.9, 2.4, 1.55], [-0.4, 15.6, 1.2]] as const) {
    p.circle(x, z, r, FLOOR_DARK, 14);
  }

  // 3. Mossy arch edge and launcher pine strip.
  const bow = fine ? 32 : 16;
  for (let i = 0; i < bow; i++) p.fill([under(i / bow, 4.96), under((i + 1) / bow, 4.96), under((i + 1) / bow, 4.22), under(i / bow, 4.22)], MOSS);
  p.fill([[4.26, 5], [4.98, 5], [4.98, 21.4], [4.26, 21.4]], MOSS);

  // 4. Moonlit woodland stream under the right lane, the duck bridge mouth, and the left lane.
  p.fill([[3.24, 4.4], [4.16, 4.4], [4.16, 9.6], [3.24, 9.6]], STREAM);
  p.circle(3.7, 4.4, 0.46, STREAM, 12);
  p.circle(3.7, 9.6, 0.46, STREAM, 12);
  p.fill([[0.82, 5.4], [2.42, 5.4], [2.42, 9.5], [0.82, 9.5]], STREAM);
  p.circle(1.62, 5.4, 0.8, STREAM, 14);
  p.circle(1.62, 9.5, 0.8, STREAM, 14);
  p.fill([[-4.96, 4.6], [-4.04, 4.6], [-4.04, 9.2], [-4.96, 9.2]], STREAM);
  p.circle(-4.5, 4.6, 0.46, STREAM, 12);
  p.circle(-4.5, 9.2, 0.46, STREAM, 12);

  // 5. Winding woodland earth path with rounded bends leading from the slings toward the two stacked locks.
  p.line(-0.4, 15.2, -1.3, 12.2, 0.92, EARTH);
  p.line(-1.3, 12.2, -1.9, 9.4, 0.82, EARTH);
  p.line(-1.9, 9.4, -1.97, 8.15, 0.64, EARTH);
  p.line(-1.97, 8.15, -1.55, 6.95, 0.65, EARTH);
  p.line(-1.55, 6.95, -0.98, 5.75, 0.63, EARTH);
  p.line(-3.7, 12.3, -1.5, 11.8, 0.58, EARTH);
  for (const [x, z, r] of [[-1.3, 12.2, 0.46], [-1.9, 9.4, 0.41], [-1.97, 8.15, 0.32], [-1.55, 6.95, 0.32], [-0.98, 5.75, 0.32],
    [-3.5, 12.25, 0.34], [-0.4, 15.6, 0.92]] as const) {
    p.circle(x, z, r, EARTH, 12);
  }

  // 6. Soft gingerbread threshold pad tucked under Lock 1 (`crust`), iron threshold under Lock 2 (`bolt`), and duck bridge inlays.
  p.circle(-1.96, 8.98, 0.46, GINGER, 12);
  p.circle(-0.95, 5.75, 0.42, IRON, 12);
  for (const z of [9.6, 10.2, 10.8]) p.line(1.22, z, 2.02, z, 0.14, PATH);
  // Subtle pale stream ripple chevrons (small, never wide bright discs).
  for (const [x, z] of [[1.62, 7.2], [1.62, 8.4], [3.7, 6.4], [3.7, 8.2], [-4.5, 6.8], [-4.5, 8.2]] as const) {
    p.line(x - 0.24, z, x, z - 0.24, 0.06, FOAM);
    p.line(x, z - 0.24, x + 0.24, z, 0.06, FOAM);
  }

  // 7. Root fans and leaf litter at the edges of the clearing.
  const roots = [
    [-3.9, 15.5, -2.6, 16.5, -1.9, 18.1], [3.6, 14.2, 2.1, 15.1, 1.3, 16.3],
    [3.1, 17.9, 1.9, 17.45, 1.0, 17.8], [-4.1, 10.2, -3.1, 10.6, -2.7, 11.4],
  ];
  for (const [x, z, bx, bz, tx, tz] of roots) {
    p.line(x, z, bx, bz, 0.14, EARTH);
    p.line(bx, bz, tx, tz, 0.08, EARTH);
  }
  for (const [, , bx, bz] of roots) p.line(bx, bz, bx * 0.82, bz - 0.44, 0.05, PATH);
  const boughs: readonly [number, number, number, number, number][] = [
    [-3.7, 13.5, 0.78, 0.3, -0.5], [3.1, 13.4, 0.74, 0.28, 0.45],
    [-2.8, 10.8, 0.72, 0.28, -0.35], [2.8, 10.8, 0.74, 0.28, 0.5],
    [-3.0, 3.6, 0.78, 0.3, 0.4], [1.1, 1.3, 0.76, 0.3, -0.25], [-0.9, 1.2, 0.72, 0.28, 0.3],
    [-2.25, 14.15, 0.7, 0.28, 0.5], [-1.95, 16.8, 0.86, 0.3, -0.5],
    [0.55, 12.9, 0.82, 0.32, -0.65], [1.5, 15.2, 0.72, 0.29, 0.65],
    [-0.85, 17.8, 0.72, 0.28, -0.4], [0.68, 18.6, 0.74, 0.24, 0.45],
  ];
  for (const [x, z, length, width, angle] of boughs) needleShape(p, x, z, length, width, angle, MOSS);
  // Paint each colour together. Splitting the same colour into layers would raise the launcher paint.
  for (const color of [MOSS, PINE, EARTH, PATH]) {
    boughs.forEach(([x, z, length, width, angle], i) => {
      if (color === (i % 3 ? PINE : EARTH)) needleShape(p, x + 0.2, z + 0.28, length * 0.65, width * 0.8, -angle, color);
      if (fine && (color === MOSS || color === PINE)) for (let j = color === MOSS ? 0 : 1; j < 5; j += 2) {
        p.circle(x + Math.sin(j * 3.5 + i) * 0.48, z + Math.cos(j * 2.3 + i) * 0.38, 0.04 + j * 0.009, color, 6);
      }
    });
    roots.forEach(([, , x, z], i) => {
      for (let j = 0; j < (fine ? 11 : 5); j++) {
        const cx = x + Math.sin(j * 2.39 + i) * (0.23 + j * 0.068);
        const cz = z + Math.cos(j * 2.39 + i) * (0.26 + j * 0.072);
        if (color === (j % 3 ? MOSS : PINE)) p.circle(cx, cz, 0.09 + (j % 4) * 0.031, color, 7);
        if (color === PATH && j % 2 === 0) needleShape(p, cx + 0.16, cz + 0.1, 0.33, 0.13, i + j * 0.6, color);
      }
    });
  }

  // 8. Center medallion between the slings, ringed in toasted gingerbread.
  p.circle(-0.4, 15.6, 0.82, GINGER, 18);
  p.circle(-0.4, 15.6, 0.68, NIGHT, 18);
  // Subtle two-child notch outlines inside the center medallion (filled live during step 4).
  for (const [mx, mz] of STREAM_MARKS) p.circle(mx, mz, 0.24, FLOOR_DARK, 12);

  // 9. Golden breadcrumb trail speckles leading from the left bread target toward the gingerbread clearing (small 0.08..0.11 dots).
  const crumbs: readonly [number, number][] = [
    [-3.45, 12.25], [-2.95, 12.0], [-2.45, 11.75], [-1.95, 11.45],
    [-1.65, 10.9], [-1.55, 10.35], [-0.95, 13.0], [-0.72, 13.6],
    [-0.55, 14.22], [0.25, 16.55], [0.48, 17.1], [0.17, 17.55],
  ];
  for (const [cx, cz] of crumbs) p.circle(cx, cz, 0.105, WAFER, 6);
  for (const [cx, cz] of crumbs) p.circle(cx - 0.024, cz - 0.018, 0.059, HONEY, 6);
  // Launcher wooden rungs.
  for (let z = 6.2; z < 20; z += 1.8) p.fill([[4.36, z - 0.06], [4.88, z - 0.06], [4.88, z + 0.06], [4.36, z + 0.06]], BARK);
  // Subtle golden guiding chevron at the foot of the duck ramp mouth.
  if (fine) {
    p.line(DUCK_MOUTH[0] - 0.3, 9.75, DUCK_MOUTH[0], 9.35, 0.08, HONEY);
    p.line(DUCK_MOUTH[0], 9.35, DUCK_MOUTH[0] + 0.3, 9.75, 0.08, HONEY);
  }
}
