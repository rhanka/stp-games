/** The diver in volumes: a grown woman, seven heads tall, in wet oilskins with straps and a lantern at her belt. Her feet are at the origin and she looks along x. */
import type { Mesh } from '../../gl3d/shapes';
import { soup, tube } from '../../gl3d/surfaces';
import type { Renderer3D } from '../../gl3d/types';
import type { Point, Pose } from './pose';
import { ball } from './ruin3d';
import { INK, tone } from './theme';

/** A slice of her: how high, then metres to the front, to the back and to each side of the axis. */
type Slice = readonly [y: number, front: number, back: number, side: number];
/** A skin over slices, from the lowest to the highest, closed at both ends. `fold`: metres added at an angle and a height, for creases that the wet light catches. */
function loft(slices: readonly Slice[], sides: number, fold: (angle: number, y: number) => number = () => 0): Mesh {
  const [first, last] = [slices[0], slices[slices.length - 1]];
  const rows: readonly Slice[] = [[first[0], 0, 0, 0], ...slices, [last[0], 0, 0, 0]];
  const at = (row: number, i: number): readonly [number, number, number] => {
    const [y, front, back, side] = rows[row];
    const angle = (i / sides) * Math.PI * 2;
    const more = front || back || side ? fold(angle, y) : 0;
    const cos = Math.cos(angle);
    // Between a front and a back that differ, the middle moves and the outline stays round.
    return [(front - back) / 2 + ((front + back) / 2 + more) * cos, y, (side + more) * Math.sin(angle)];
  };
  const [points, normals, indices]: number[][] = [[], [], []];
  rows.forEach((_, row) => {
    for (let i = 0; i <= sides; i++) {
      const [a, b] = [at(Math.max(0, row - 1), i), at(Math.min(rows.length - 1, row + 1), i)];
      const [c, d] = [at(row, i - 1), at(row, i + 1)];
      const [up, along] = [b.map((v, k) => v - a[k]), d.map((v, k) => v - c[k])];
      let normal = [up[1] * along[2] - up[2] * along[1], up[2] * along[0] - up[0] * along[2], up[0] * along[1] - up[1] * along[0]];
      const size = Math.hypot(...normal);
      if (row === 0 || row === rows.length - 1 || size < 1e-9) normal = [0, row < rows.length / 2 ? -1 : 1, 0]; else normal = normal.map((v) => v / size);
      points.push(...at(row, i)); normals.push(...normal);
      if (row === 0 || i === 0) continue;
      const [here, under] = [row * (sides + 1) + i, (row - 1) * (sides + 1) + i];
      if (row > 1) indices.push(under - 1, here, under);
      if (row < rows.length - 1) indices.push(under - 1, here - 1, here);
    }
  });
  return soup(points, normals, indices);
}

/** The jacket, from the hips to the collar: its slices also say where the straps lie. */
const TORSO: readonly Slice[] = [[-0.03, 0.125, 0.135, 0.178], [0.06, 0.122, 0.12, 0.165], [0.13, 0.118, 0.108, 0.15], [0.2, 0.124, 0.108, 0.152], [0.28, 0.146, 0.116, 0.166], [0.35, 0.142, 0.122, 0.178], [0.42, 0.112, 0.118, 0.182], [0.465, 0.085, 0.1, 0.15], [0.5, 0.066, 0.078, 0.092]];
const onTorso = (angle: number, y: number, more: number): readonly [number, number, number] => {
  let i = 1;
  while (i < TORSO.length - 1 && TORSO[i][0] < y) i++;
  const [a, b] = [TORSO[i - 1], TORSO[i]];
  const part = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
  const [front, back, side] = [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * part);
  return [(front - back) / 2 + ((front + back) / 2 + more) * Math.cos(angle), y, (side + more) * Math.sin(angle)];
};
const ring = (count: number, height: (angle: number) => number, more: number) => Array.from({ length: count }, (_, i) => { const angle = (-i / count) * Math.PI * 2; return onTorso(angle, height(angle), more); });

const build = () => ({
  torso: loft(TORSO, 18, (a, y) => 0.009 * Math.sin(a * 3 + y * 46) + 0.005 * Math.sin(a * 5 - y * 61)),
  tail: loft([[-0.25, 0.146, 0.158, 0.194], [-0.24, 0.148, 0.16, 0.196], [-0.15, 0.142, 0.152, 0.192], [-0.05, 0.134, 0.142, 0.184], [0.05, 0.126, 0.13, 0.17]], 20, (a, y) => 0.02 * Math.sin(a * 6 + 1) * Math.max(0, 0.05 - y) * 4),
  collar: loft([[0.44, 0.09, 0.1, 0.1], [0.5, 0.082, 0.09, 0.086], [0.55, 0.08, 0.088, 0.082], [0.56, 0.07, 0.078, 0.072]], 14),
  thigh: loft([[-0.05, 0.05, 0.05, 0.05], [0, 0.088, 0.092, 0.088], [0.1, 0.09, 0.09, 0.088], [0.25, 0.077, 0.076, 0.076], [0.38, 0.066, 0.064, 0.066], [0.43, 0.066, 0.062, 0.064], [0.475, 0.034, 0.034, 0.034]], 12, (a, y) => 0.008 * Math.sin(a * 2 + y * 40)),
  shin: loft([[-0.045, 0.034, 0.034, 0.034], [0, 0.064, 0.062, 0.064], [0.06, 0.064, 0.07, 0.064], [0.14, 0.064, 0.072, 0.064], [0.2, 0.058, 0.064, 0.06]], 12, (a, y) => 0.007 * Math.sin(a * 2 - y * 52)),
  // Boots up to the calf: a turned cuff, then a leg that is wide at the calf and narrow at the ankle.
  boot: loft([[0.13, 0.064, 0.07, 0.066], [0.135, 0.078, 0.084, 0.079], [0.175, 0.078, 0.084, 0.079], [0.18, 0.068, 0.076, 0.07], [0.27, 0.058, 0.064, 0.058], [0.36, 0.047, 0.05, 0.046], [0.42, 0.048, 0.054, 0.046], [0.46, 0.04, 0.045, 0.04]], 12),
  // Along the foot, from the heel to the toes: under, over and beside its axis.
  foot: loft([[-0.082, 0.05, 0.02, 0.026], [-0.066, 0.062, 0.045, 0.038], [-0.01, 0.062, 0.066, 0.043], [0.05, 0.062, 0.05, 0.047], [0.11, 0.062, 0.022, 0.053], [0.16, 0.061, 0.002, 0.048], [0.188, 0.052, -0.012, 0.03]], 12),
  upper: loft([[-0.035, 0.034, 0.034, 0.034], [0, 0.061, 0.061, 0.058], [0.08, 0.056, 0.058, 0.055], [0.2, 0.049, 0.05, 0.049], [0.3, 0.048, 0.049, 0.048], [0.335, 0.026, 0.026, 0.026]], 11, (a, y) => 0.007 * Math.sin(a * 2 + y * 58)),
  fore: loft([[-0.03, 0.028, 0.028, 0.028], [0, 0.048, 0.048, 0.047], [0.1, 0.046, 0.046, 0.045], [0.19, 0.043, 0.043, 0.042], [0.2, 0.05, 0.05, 0.049], [0.235, 0.051, 0.051, 0.05], [0.24, 0.03, 0.03, 0.03]], 11, (a, y) => 0.006 * Math.sin(a * 2 - y * 66)),
  // Half closed: a palm, then fingers that bend.
  palm: loft([[-0.05, 0.021, 0.021, 0.025], [0, 0.022, 0.02, 0.034], [0.045, 0.021, 0.019, 0.041], [0.075, 0.018, 0.017, 0.038]], 10),
  fingers: loft([[0, 0.015, 0.017, 0.038], [0.035, 0.013, 0.016, 0.036], [0.075, 0.008, 0.01, 0.027]], 8),
  // A face with a brow, a round chin and a jaw that goes softly back to the ear.
  head: loft([[-0.122, 0.058, -0.02, 0.022], [-0.112, 0.071, 0.002, 0.038], [-0.088, 0.077, 0.034, 0.053], [-0.055, 0.079, 0.066, 0.063], [-0.02, 0.079, 0.085, 0.069], [0.01, 0.077, 0.094, 0.072], [0.035, 0.085, 0.097, 0.073], [0.07, 0.078, 0.092, 0.068], [0.105, 0.05, 0.064, 0.046]], 16),
  nose: loft([[-0.036, 0.018, 0.02, 0.016], [-0.028, 0.026, 0.02, 0.016], [0.022, 0.006, 0.02, 0.009]], 8),
  neck: loft([[-0.2, 0.05, 0.075, 0.066], [-0.155, 0.036, 0.062, 0.05], [-0.09, 0.034, 0.064, 0.046], [-0.04, 0.03, 0.07, 0.044]], 12),
  hair: loft([[-0.105, -0.03, 0.062, 0.028], [-0.075, -0.012, 0.078, 0.05], [-0.05, -0.002, 0.092, 0.066], [0, 0.012, 0.106, 0.077], [0.05, 0.03, 0.108, 0.079]], 12),
  plait: tube([[-0.09, -0.02, 0], [-0.118, -0.07, 0.012], [-0.116, -0.13, 0.028], [-0.1, -0.19, 0.04], [-0.095, -0.225, 0.045]], [0.03, 0.033, 0.029, 0.024, 0.011], 8),
  // A knitted cap with a rolled edge.
  cap: loft([[0.034, 0.093, 0.107, 0.083], [0.04, 0.1, 0.115, 0.089], [0.066, 0.099, 0.114, 0.088], [0.072, 0.09, 0.107, 0.081], [0.1, 0.076, 0.096, 0.07], [0.124, 0.048, 0.07, 0.047], [0.135, 0.014, 0.034, 0.02]], 14),
  belt: tube(ring(20, (a) => 0.045 + 0.012 * Math.cos(a), 0.008), 0.017, 6, true),
  strap: tube(ring(22, (a) => 0.24 - 0.2 * Math.sin(a + 0.25), 0.009), 0.013, 6, true),
});
let meshes: ReturnType<typeof build> | undefined;
/** A sleeve one metre long and one metre wide, open at both ends: nobody sees them. */
let sleeve: Mesh | undefined;

/** Puts what follows along a bone: its beginning at the origin, its end up. */
const along = (r: Renderer3D, [ax, ay]: Point, [bx, by]: Point, z: number) => { r.translate(ax, ay, z); r.rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2); };
const angleOf = ([ax, ay]: Point, [bx, by]: Point) => Math.atan2(by - ay, bx - ax) - Math.PI / 2;

/** What must stand out from the walls behind her. */
export const WORN = { coat: INK.coat, shade: tone(INK.coat, 0.92), trousers: tone(INK.stone, 0.84), boots: INK.boots, cap: INK.scarf, skin: INK.skin } as const;
const { shade: SHADE, trousers: TROUSERS, boots: BOOTS } = WORN;
/** Light of her own, from her lantern: without it she melts into the wall as soon as she is in a shadow. */
export const LIFT = 0.21;
const STRAPS = tone(INK.scarf, 0.3);
const HAIR = tone(INK.coat, 0.28);

const roll = (r: Renderer3D, spin: number) => { if (spin) { r.translate(0, 0.42, 0); r.rotateZ(-spin); r.translate(0, -0.42, 0); } };

/** Metres of dark line around her. */
const LINE = 0.032;
/** The dark line around her: a flat and larger shape of her, that the eye finds just behind her. What passes before her hides it, as it hides her. */
export function drawEdge(r: Renderer3D, { hip, chest, head, knees, feet, elbows, hands, spin, wind }: Pose): void {
  sleeve ??= loft([[-0.5, 0.36, 0.36, 0.36], [-0.44, 0.5, 0.5, 0.5], [0.44, 0.5, 0.5, 0.5], [0.5, 0.36, 0.36, 0.36]], 8);
  roll(r, spin);
  r.material('cloth');
  // Half as deep as wide: only its outline counts.
  const bone = (from: Point, to: Point, z: number, wide: number, side = wide) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) + 2 * LINE;
    r.push(); along(r, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to, z); r.scale(2 * (wide + LINE), long, 2 * (side + LINE)); r.mesh(sleeve!, 0, 0, 0, INK.outline); r.pop();
  };
  const between = ([ax, ay]: Point, [bx, by]: Point, part: number): Point => [ax + (bx - ax) * part, ay + (by - ay) * part];
  const shoulder: Point = [chest[0], chest[1] - 0.04];
  for (const i of [0, 1] as const) {
    const [leg, arm] = i ? [-0.088, -0.196] : [0.088, 0.196];
    const [thigh, calf] = [between(hip, knees[i], 0.55), between(knees[i], feet[i], 0.65)];
    bone(hip, thigh, leg, 0.086); bone(thigh, knees[i], leg, 0.07); bone(knees[i], calf, leg, 0.074); bone(calf, feet[i], leg, 0.054);
    bone([feet[i][0] - 0.05, feet[i][1] - 0.02], [feet[i][0] + 0.17, feet[i][1] - 0.035], leg, 0.045);
    bone(shoulder, elbows[i], arm, 0.054); bone(elbows[i], hands[i], arm, 0.048); bone(hands[i], between(elbows[i], hands[i], 1.3), arm, 0.03, 0.036);
  }
  bone(between(hip, chest, -0.08), between(hip, chest, 0.3), 0, 0.122, 0.166); bone(between(hip, chest, 0.3), between(hip, chest, 0.9), 0, 0.128, 0.17);
  bone([hip[0] - 0.05 - 0.1 * wind, hip[1] - 0.22], hip, 0, 0.142, 0.186);
  bone(chest, head, 0, 0.066); bone([head[0] - 0.008, head[1] - 0.08], [head[0] - 0.008, head[1] + 0.1], 0, 0.098, 0.082);
}

export function drawDiver(r: Renderer3D, { hip, chest, head, knees, feet, elbows, hands, spin, wind, sink }: Pose, flutter: number): void {
  const m = (meshes ??= build());
  r.glow(LIFT);
  roll(r, spin);
  // The nearer leg and arm are those of the side of the eye.
  for (const i of [1, 0] as const) {
    const z = i ? -0.088 : 0.088;
    r.push(); r.material('enamel', i);
    r.push(); along(r, hip, knees[i], z); r.mesh(m.thigh, 0, 0, 0, TROUSERS); r.pop();
    r.push(); along(r, knees[i], feet[i], z);
    // Seen from the knee, the front of the leg is on the other side of the bone.
    r.rotateY(Math.PI);
    r.mesh(m.shin, 0, 0, 0, TROUSERS); r.material('ceramic'); r.mesh(m.boot, 0, 0, 0, BOOTS); r.pop();
    r.push(); r.material('ceramic'); r.translate(feet[i][0], feet[i][1], z); r.rotateZ(Math.min(0.1, angleOf(feet[i], knees[i]) * 0.55 - (feet[i][1] - 0.08) * 2.2)); r.rotateY(i ? 0.1 : -0.22);
    r.push(); r.rotateZ(-Math.PI / 2); r.mesh(m.foot, 0, 0, 0, BOOTS); r.pop();
    r.material('rubber'); r.box(0.05, -0.067, 0, 0.262, 0.026, 0.098, STRAPS, 0.012); r.pop();
    r.pop();
  }
  // The weight on one leg: the hips lean to it, the shoulders the other way.
  r.push(); r.translate(hip[0], hip[1], 0); r.rotateZ(angleOf(hip, chest)); r.rotateX(sink * 0.05);
  r.push(); r.material('enamel', 3); r.mesh(m.torso, 0, 0, 0, INK.coat); r.mesh(m.collar, 0, 0, 0, SHADE); r.pop();
  r.push(); r.material('cloth', 2); r.mesh(m.strap, 0, 0, 0, STRAPS); r.mesh(m.belt, 0, 0, 0, STRAPS); r.pop();
  r.push(); r.material('brass'); r.box(0.137, 0.057, 0.02, 0.018, 0.05, 0.062, INK.bronze, 0.006); r.box(0.139, 0.29, 0.035, 0.016, 0.046, 0.04, INK.bronze, 0.006); r.pop();
  r.pop();
  // The tails of the jacket follow the thighs, and fly behind when she runs.
  const thighs: Point = [(knees[0][0] + knees[1][0]) / 2, (knees[0][1] + knees[1][1]) / 2];
  r.push(); r.material('enamel', 4); r.translate(hip[0], hip[1] + 0.01, 0); r.rotateZ(angleOf(thighs, hip) * 0.6 - wind * (0.22 + 0.06 * flutter)); r.mesh(m.tail, 0, 0, 0, INK.coat); r.pop();
  const shoulder: Point = [chest[0], chest[1] - 0.04];
  for (const i of [1, 0] as const) {
    const z = i ? -0.196 : 0.196;
    r.push(); r.material('enamel', 5 + i);
    r.push(); along(r, shoulder, elbows[i], z); r.mesh(m.upper, 0, 0, 0, i ? SHADE : INK.coat); r.pop();
    r.push(); along(r, elbows[i], hands[i], z); r.mesh(m.fore, 0, 0, 0, i ? SHADE : INK.coat);
    r.material('skin'); r.translate(0, 0.27, 0); r.mesh(m.palm, 0, 0, 0, INK.skin);
    r.push(); r.translate(0, 0.068, 0); r.rotateZ(0.75); r.mesh(m.fingers, 0, 0, 0, INK.skin); r.pop();
    r.push(); r.translate(-0.012, 0.01, i ? -0.032 : 0.032); r.rotateZ(0.55); r.scale(0.3, 0.85, 0.3); r.mesh(m.palm, 0, 0.03, 0, INK.skin); r.pop();
    r.pop(); r.pop();
  }
  r.push(); r.translate(head[0], head[1], 0); r.rotateZ(-Math.min(0.2, (chest[0] - hip[0]) * 0.3));
  r.push(); r.material('skin'); r.mesh(m.neck, 0, 0, 0, tone(INK.skin, 0.86)); r.pop();
  // She looks a little down, to where she goes.
  r.rotateZ(-0.1 - sink * 0.09);
  r.push(); r.material('skin'); r.mesh(m.head, 0, 0, 0, INK.skin); r.mesh(m.nose, 0.081, 0, 0, INK.skin);
  r.box(0.081, -0.071, 0, 0.012, 0.012, 0.038, tone(INK.coat, 0.7), 0.005); r.pop();
  for (const side of [-1, 1]) { r.push(); r.translate(0.069, 0.007, side * 0.031); r.scale(0.55, 0.62, 1); ball(r, 0, 0, 0, 0.014, INK.outline); r.pop(); r.box(0.079, 0.028, side * 0.033, 0.01, 0.008, 0.032, HAIR, 0); }
  r.push(); r.material('varnish'); r.mesh(m.hair, 0, 0, 0, HAIR); r.push(); r.translate(-0.09, -0.02, 0); r.rotateZ(-wind * 0.9); r.mesh(m.plait, 0.09, 0.02, 0, HAIR); r.pop(); r.pop();
  r.push(); r.material('felt', 7); r.mesh(m.cap, 0, 0, 0, INK.scarf); r.pop();
  r.pop();
  // The lantern at her belt, on the side of the eye: a cage of bronze around a flame.
  r.push(); r.translate(hip[0] - 0.075, hip[1] - 0.085, 0.235); r.rotateZ(-wind * 0.35);
  r.push(); r.material('brass'); r.cylinder(0, 0.066, 0, 0.044, 0.02, INK.bronze); r.cylinder(0, 0.09, 0, 0.024, 0.032, INK.bronze); r.cylinder(0, -0.072, 0, 0.047, 0.024, INK.bronze);
  for (let k = 0; k < 4; k++) r.box(0.04 * Math.cos(k * 1.57 + 0.78), 0, 0.04 * Math.sin(k * 1.57 + 0.78), 0.008, 0.13, 0.008, INK.bronze, 0); r.pop();
  r.push(); r.glow(1); r.cylinder(0, -0.003, 0, 0.031, 0.118, INK.lantern); r.pop();
  r.pop();
}
