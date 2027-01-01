/**
 * What is painted on the eighth table: deep fir-wood floor (`#214C49`), woodland earth path dotted with breadcrumbs, moonlit stream under the
 * duck bridge and lanes, dark-ringed lock cups for house and stall, and the homecoming lantern medallion between the slings. Shared by 3D and 2D.
 */
import type { Color } from '../../../gl/types';
import { arcOf, hex, type Painter } from '../kit';
import type { Place } from '../tables/types';
import { DUCK_MOUTH, HOUSE, STALL, STREAM_MARKS } from './hansel-and-gretel.journey';

export const [
  FLOOR, FLOOR_DARK, MOSS, EARTH, PATH, STREAM, FOAM, GINGER, CRUST, WAFER, HONEY, SUGAR, ICING,
  IRON, IRON_LIGHT, BARK, PINE, PINE_DARK, DUCK_WHITE, BEAK, BIRD_WING, NIGHT,
] = [
  '214c49', '173836', '2c6053', '6c5038', '8a6748', '2b6b7d', 'a9d6df', 'b05439', '7c3824', 'c97848', 'f6cd7a', 'ffe3a0', 'f5ead4',
  '3e4a52', '8c9ea8', '4a2e20', '1c443c', '122d29', 'f5f2ea', 'f07e1c', '9a6b4e', '162226',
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
  for (const [x, z, r] of [[-1.5, 2.6, 1.65], [1.9, 2.4, 1.55], [-2.0, 8.2, 1.3], [-0.95, 4.91, 1.2], [-0.4, 15.6, 1.2]] as const) {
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
  p.line(-0.4, 15.2, -1.3, 12.2, 1.08, EARTH);
  p.line(-1.3, 12.2, -1.9, 9.4, 0.98, EARTH);
  p.line(-1.85, 7.6, -1.0, 5.8, 0.9, EARTH);
  p.line(-3.7, 12.3, -1.5, 11.8, 0.58, EARTH);
  for (const [x, z, r] of [[-1.3, 12.2, 0.62], [-1.9, 9.4, 0.52], [-1.0, 5.8, 0.48], [-3.5, 12.25, 0.34], [-0.4, 15.6, 0.92]] as const) {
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

  // 7. Scattered pine boughs around the clearing perimeter.
  const boughs: readonly [number, number, number, number, number][] = [
    [-3.7, 13.5, 0.78, 0.3, -0.5], [3.1, 13.4, 0.74, 0.28, 0.45],
    [-2.8, 10.8, 0.72, 0.28, -0.35], [2.8, 10.8, 0.74, 0.28, 0.5],
    [-3.0, 3.6, 0.78, 0.3, 0.4], [1.1, 1.3, 0.76, 0.3, -0.25], [-0.9, 1.2, 0.72, 0.28, 0.3],
  ];
  for (const [x, z, l, w, a] of boughs) needleShape(p, x, z, l, w, a, PINE);

  // 8. Dark rings around both lock cups (`house` and `stall`) + center homecoming medallion.
  p.circle(HOUSE[0], HOUSE[1], 0.82, GINGER, 18);
  p.circle(HOUSE[0], HOUSE[1], 0.7, NIGHT, 18);
  p.circle(STALL[0], STALL[1], 0.82, IRON, 18);
  p.circle(STALL[0], STALL[1], 0.7, NIGHT, 18);

  // Center medallion between the slings: dark forest dial ringed in toasted gingerbread & warm gold.
  p.circle(-0.4, 15.6, 0.82, GINGER, 18);
  p.circle(-0.4, 15.6, 0.68, NIGHT, 18);
  // Subtle two-child notch outlines inside the center medallion (filled live during step 4).
  for (const [mx, mz] of STREAM_MARKS) p.circle(mx, mz, 0.24, FLOOR_DARK, 12);

  // 9. Golden breadcrumb trail speckles leading from the left bread target toward the gingerbread clearing (small 0.08..0.11 dots).
  const crumbs: readonly [number, number][] = [
    [-3.45, 12.25], [-2.95, 12.0], [-2.45, 11.75], [-1.95, 11.45],
    [-1.65, 10.9], [-1.55, 10.35], [-0.95, 13.0], [-0.72, 13.6],
  ];
  for (const [cx, cz] of crumbs) p.circle(cx, cz, 0.09, HONEY, 6);
  // Launcher wooden rungs.
  for (let z = 6.2; z < 20; z += 1.8) p.fill([[4.36, z - 0.06], [4.88, z - 0.06], [4.88, z + 0.06], [4.36, z + 0.06]], BARK);
  // Subtle golden guiding chevron at the foot of the duck ramp mouth.
  if (fine) {
    p.line(DUCK_MOUTH[0] - 0.3, 9.75, DUCK_MOUTH[0], 9.35, 0.08, HONEY);
    p.line(DUCK_MOUTH[0], 9.35, DUCK_MOUTH[0] + 0.3, 9.75, 0.08, HONEY);
  }
}
