/**
 * What is painted on the ninth table: slate-blue castle courtyard floor (`#273E49`), warm sandstone flagstones across the lower and middle
 * court, curling briar vines and tiny rosebuds, faint carved stone thresholds for the spindle and three sleeping-court spots (never painted as
 * open dark holes), and the three-socket court crest between the slings. Shared by 3D and 2D.
 */
import type { Color } from '../../../gl/types';
import { arcOf, hex, type Painter } from '../kit';
import type { Place } from '../tables/types';
import { COURT_MARKS, DOVE, HORSE, HOUND, ROSE_L_MID, ROSE_R_MID, SPINDLE, TOWER_MOUTH } from './sleeping-beauty.journey';

export const [
  FLOOR, FLOOR_DARK, SLATE, STONE, STONE_LIGHT, FLAGSTONE, BRIAR, LEAF, ROSE, ROSE_LIGHT, GOLD, CREAM,
  IRON, IRON_LIGHT, WOOD, SHUTTER, NIGHT, ROOF_SLATE, DOVE_WHITE, HORSE_COAT, HOUND_COAT, APRON_CREAM, COPPER, MOON, RUNNER,
] = [
  '273e49', '1b2d36', '3d5b68', '8c8279', 'c9bcab', '6c7e84', '26463c', '386552', '99455b', 'db7a91', 'f3c689', 'f6ead8',
  '374049', '7f8e9a', '5c3d2d', '7a4042', '152028', '24384c', 'f4f2ec', '8a4e30', 'a86b3e', 'f2e8d6', 'c46d3a', 'eceae0', '4f3a46',
].map(hex);

/** One pointed briar leaf diamond for floor vine scrollwork. */
export function leafShape(p: Painter, x: number, z: number, long: number, wide: number, angle: number, color: Color) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (u: number, v: number): Place => [x + u * c - v * s, z + u * s + v * c];
  p.fill([at(-long * 0.5, 0), at(0, -wide * 0.5), at(long * 0.5, 0), at(0, wide * 0.5)], color);
}

/** Dashed thin stone inlay line so courtyard sightlines read quietly rather than shouting louder than targets. */
function inlayDash(p: Painter, ax: number, az: number, bx: number, bz: number, steps: number, width: number, color: Color) {
  for (let i = 0; i < steps; i++) {
    const u0 = i / steps;
    const u1 = (i + 0.56) / steps;
    p.line(ax + (bx - ax) * u0, az + (bz - az) * u0, ax + (bx - ax) * u1, az + (bz - az) * u1, width, color);
  }
}

/**
 * The sleeping castle courtyard playfield floor, grouped cleanly by colour so the painted surface is rich, warm, and crisp while the
 * polished steel ball pops across every seat, open and under the tower rail.
 */
export function castleFloor(p: Painter) {
  const fine = p.cut < 2;
  const under = (s: number, r: number): Place => [Math.cos(Math.PI * (1 - s)) * r, 5 - Math.sin(Math.PI * (1 - s)) * r];

  // 1. Deep slate-blue castle courtyard base (#273E49).
  p.fill([...arcOf([0, 5], 5, 180, 0, fine ? 40 : 20), [5, 21.4], [-5, 21.4]], FLOOR, [0, 8]);

  // 2. Deeper twilight courtyard bays beneath the upper rose urns only (keep lower ball-crossing floor bright & clear).
  for (const [x, z, r] of [[-1.55, 2.6, 1.5], [2.1, 2.6, 1.5]] as const) {
    p.circle(x, z, r, FLOOR_DARK, 14);
  }

  // 3. Stone castle-arch border and slate launcher terrace.
  const bow = fine ? 32 : 16;
  for (let i = 0; i < bow; i++) p.fill([under(i / bow, 4.96), under((i + 1) / bow, 4.96), under((i + 1) / bow, 4.22), under(i / bow, 4.22)], SLATE);
  p.fill([[4.26, 5], [4.98, 5], [4.98, 21.4], [4.26, 21.4]], SLATE);

  // 4. Crisp warm sandstone & pale-slate courtyard flagstones across the middle and lower court (lighter where the ball crosses!).
  const slabs: readonly [x: number, z: number, w: number, h: number, color: Color][] = [
    // Middle ball-crossing courtyard paving (lighter flagstones so the steel ball pops clearly at every crossing).
    [-2.4, 10.6, 1.25, 0.86, FLAGSTONE], [-0.95, 10.6, 1.3, 0.86, STONE], [0.55, 10.6, 1.3, 0.86, FLAGSTONE],
    [-3.1, 11.6, 1.25, 0.88, SLATE], [-1.65, 11.6, 1.3, 0.88, FLAGSTONE], [-0.15, 11.6, 1.35, 0.88, STONE], [1.35, 11.6, 1.3, 0.88, FLAGSTONE],
    // Lower courtyard flagstones with clear mortar separation.
    [-2.8, 12.65, 1.3, 0.9, FLAGSTONE], [-1.3, 12.65, 1.3, 0.9, STONE], [0.2, 12.65, 1.3, 0.9, FLAGSTONE], [1.7, 12.65, 1.3, 0.9, SLATE],
    [-2.1, 13.75, 1.3, 0.9, STONE], [-0.6, 13.75, 1.35, 0.9, FLAGSTONE], [0.9, 13.75, 1.3, 0.9, STONE], [2.4, 13.75, 1.1, 0.9, FLAGSTONE],
    [-2.4, 14.85, 1.2, 0.85, FLAGSTONE], [-0.4, 14.85, 1.4, 0.72, FLAGSTONE], [1.5, 14.85, 1.2, 0.85, FLAGSTONE],
    [-2.0, 16.9, 1.3, 0.85, FLAGSTONE], [-0.4, 17.0, 1.4, 0.85, STONE], [1.2, 16.9, 1.3, 0.85, FLAGSTONE],
    [-1.1, 18.0, 1.2, 0.78, SLATE], [0.3, 18.0, 1.2, 0.78, FLAGSTONE],
    // Courtyard lane carpet strips under west, tower climb, and east.
    [-4.5, 6.9, 0.88, 4.4, SLATE], [1.62, 7.4, 1.56, 4.0, SLATE], [3.7, 7.0, 0.88, 4.6, SLATE],
  ];
  for (const [cx, cz, w, h, color] of slabs) {
    p.fill([[cx - w / 2, cz - h / 2], [cx + w / 2, cz - h / 2], [cx + w / 2, cz + h / 2], [cx - w / 2, cz + h / 2]], color);
  }
  // Crisp recessed mortar joint lines framing the flagstones.
  if (fine) {
    for (const z of [10.15, 11.1, 12.12, 13.2, 14.3, 16.4, 17.45]) p.line(-3.4, z, 2.8, z, 0.065, FLOOR_DARK);
    for (const [x1, z1, x2, z2] of [
      [-1.7, 10.15, -1.7, 12.12], [-0.2, 10.15, -0.2, 12.12], [1.25, 10.15, 1.25, 12.12],
      [-2.05, 12.12, -2.05, 14.3], [-0.55, 12.12, -0.55, 14.3], [0.95, 12.12, 0.95, 14.3],
      [-1.2, 16.4, -1.2, 18.4], [0.4, 16.4, 0.4, 18.4],
    ] as const) {
      p.line(x1, z1, x2, z2, 0.065, FLOOR_DARK);
    }
  }

  // 5. Delicate thin dashed courtyard stone inlay lines (quiet architectural pattern, never a loud red V).
  inlayDash(p, -0.55, 14.2, -1.43, 10.5, 4, 0.085, RUNNER);
  inlayDash(p, -0.25, 14.2, 1.5, 9.9, 5, 0.085, RUNNER);
  inlayDash(p, -3.5, 12.3, -1.8, 11.5, 3, 0.08, RUNNER);
  if (fine) {
    inlayDash(p, -1.5, 9.3, -2.2, 8.2, 2, 0.075, RUNNER);
    inlayDash(p, -1.25, 9.3, -0.55, 7.4, 3, 0.075, RUNNER);
  }

  // 6. Faint carved stone threshold rings at the spindle and the three sleeping-court spots (never painted as open dark holes).
  for (const [x, z, r] of [[SPINDLE[0], SPINDLE[1], 0.62], [HORSE[0], HORSE[1], 0.62], [HOUND[0], HOUND[1], 0.62], [DOVE[0], DOVE[1], 0.62]] as const) {
    p.circle(x, z, r, SLATE, 14);
    p.circle(x, z, r - 0.09, FLOOR, 14);
  }
  // Subtle inlaid rose-lane paving arcs behind the two one-way gates (quiet until step 1 lights them).
  for (const [rx, rz] of [ROSE_L_MID, ROSE_R_MID] as const) {
    p.circle(rx, rz, 0.3, RUNNER, 10);
    p.circle(rx, rz, 0.18, FLOOR, 10);
  }

  // 7. Curling briar vines, dark foliage leaves, and tiny rosebud accents framing the courtyard edges & lower floor.
  const vines: readonly [number, number, number, number, number, number][] = [
    [-4.0, 15.6, -2.8, 16.4, -1.9, 17.9], [3.5, 14.4, 2.2, 15.3, 1.3, 16.6],
    [3.0, 17.9, 1.8, 17.5, 0.9, 17.9], [-4.1, 10.2, -3.2, 10.8, -2.7, 11.6],
    [-3.1, 4.3, -2.1, 4.7, -1.2, 4.4], [2.8, 4.2, 1.8, 4.6, 0.8, 4.5],
  ];
  for (const [x, z, bx, bz, tx, tz] of vines) {
    p.line(x, z, bx, bz, 0.12, BRIAR);
    p.line(bx, bz, tx, tz, 0.08, BRIAR);
  }
  const leaves: readonly [number, number, number, number, number][] = [
    [-3.7, 13.4, 0.72, 0.28, -0.45], [3.0, 13.4, 0.7, 0.28, 0.45],
    [-2.85, 11.1, 0.68, 0.26, -0.35], [2.85, 10.9, 0.68, 0.26, 0.48],
    [-2.9, 3.7, 0.72, 0.28, 0.4], [1.1, 1.35, 0.72, 0.28, -0.25], [-0.9, 1.25, 0.7, 0.28, 0.3],
    [-2.3, 14.2, 0.66, 0.26, 0.5], [-2.0, 16.6, 0.76, 0.28, -0.5],
    [0.65, 13.1, 0.72, 0.28, -0.6], [1.6, 15.1, 0.68, 0.26, 0.6],
    [-0.9, 17.7, 0.66, 0.26, -0.4], [0.7, 18.5, 0.66, 0.24, 0.45],
  ];
  for (const [x, z, len, wide, ang] of leaves) leafShape(p, x, z, len, wide, ang, BRIAR);
  for (const [x, z, len, wide, ang] of leaves) leafShape(p, x + 0.16, z + 0.22, len * 0.65, wide * 0.78, -ang, LEAF);

  // Small crimson-rosebud accents nestled among the vines (strictly small 0.08..0.11 dots, never ball-sized white discs).
  const buds: readonly [number, number][] = [
    [-3.4, 13.2], [-2.75, 11.2], [-2.25, 14.35], [-1.95, 16.5],
    [2.75, 13.3], [2.65, 11.0], [1.55, 15.2], [1.25, 16.7],
    [-2.6, 4.1], [0.95, 1.5], [-0.85, 1.45], [0.6, 18.35],
  ];
  for (const [bx, bz] of buds) p.circle(bx, bz, 0.105, ROSE, 7);
  for (const [bx, bz] of buds) p.circle(bx - 0.02, bz - 0.02, 0.055, ROSE_LIGHT, 6);

  // 8. Ornamental castle rose-crest medallion between the slings (houses the three live court sockets).
  p.circle(-0.4, 15.6, 0.96, RUNNER, 20);
  p.circle(-0.4, 15.6, 0.88, ROSE, 20);
  p.circle(-0.4, 15.6, 0.8, FLOOR_DARK, 20);
  for (const [mx, mz] of COURT_MARKS) p.circle(mx, mz, 0.2, SLATE, 10);

  // 9. Tower stair mouth steps & subtle golden chevron leading up the right ramp.
  for (const z of [9.5, 10.1, 10.7]) p.line(1.2, z, 2.04, z, 0.13, STONE);
  if (fine) {
    p.line(TOWER_MOUTH[0] - 0.3, 9.75, TOWER_MOUTH[0], 9.35, 0.08, GOLD);
    p.line(TOWER_MOUTH[0], 9.35, TOWER_MOUTH[0] + 0.3, 9.75, 0.08, GOLD);
    for (const [x, z] of [[3.7, 6.6], [3.7, 8.2], [-4.5, 6.8], [-4.5, 8.2]] as const) {
      p.line(x - 0.22, z, x, z - 0.22, 0.055, GOLD);
      p.line(x, z - 0.22, x + 0.22, z, 0.055, GOLD);
    }
  }
  // Launcher stone steps.
  for (let z = 6.2; z < 20; z += 1.8) p.fill([[4.36, z - 0.06], [4.88, z - 0.06], [4.88, z + 0.06], [4.36, z + 0.06]], FLOOR_DARK);
}
