/** The diver in volumes: a working coat, boots, a scarf, and the lantern at her belt. Her feet are at the origin and she looks along x. */
import type { Color } from '../../gl/types';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import type { Point, Pose } from './pose';
import { ball } from './ruin3d';
import { INK, tone } from './theme';

let meshes: { body: Mesh; skirt: Mesh; hood: Mesh } | undefined;
const made = () => (meshes ??= {
  body: lathe([[0, 0], [0.15, 0], [0.155, 0.1], [0.19, 0.36], [0.17, 0.48], [0.08, 0.56], [0, 0.56]], 14),
  skirt: lathe([[0, -0.4], [0.25, -0.4], [0.265, -0.38], [0.165, 0.02], [0, 0.02]], 14),
  hood: lathe([[0, -0.15], [0.12, -0.15], [0.165, -0.02], [0.14, 0.11], [0.06, 0.17], [0, 0.18]], 12),
});

/** A round bone from one point to another, `z` metres to the side. */
function limb(r: Renderer3D, [ax, ay]: Point, [bx, by]: Point, z: number, radius: number, color: Color): void {
  r.push();
  r.translate((ax + bx) / 2, (ay + by) / 2, z);
  r.rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2);
  r.cylinder(0, 0, 0, radius, Math.hypot(bx - ax, by - ay), color);
  r.pop();
  ball(r, bx, by, z, radius, color);
}
const between = ([ax, ay]: Point, [bx, by]: Point, part: number): Point => [ax + (bx - ax) * part, ay + (by - ay) * part];
const angleOf = ([ax, ay]: Point, [bx, by]: Point) => Math.atan2(by - ay, bx - ax) - Math.PI / 2;

const TROUSERS = tone(INK.bronze, 0.42);
const BOOTS = tone(INK.bronze, 0.26);
const DARKER = tone(INK.coat, 0.8);

export function drawDiver(r: Renderer3D, { hip, chest, head, knees, feet, elbows, hands, spin, wind }: Pose, flutter: number): void {
  const { body, skirt, hood } = made();
  if (spin) { r.translate(0, 0.42, 0); r.rotateZ(-spin); r.translate(0, -0.42, 0); }
  // The nearer leg and arm are those of the side of the eye.
  for (const i of [1, 0] as const) {
    const z = i ? -0.1 : 0.1;
    r.push(); r.material('cloth', i);
    limb(r, hip, knees[i], z, 0.095, TROUSERS);
    limb(r, knees[i], between(knees[i], feet[i], 0.4), z, 0.075, TROUSERS);
    r.material('rubber');
    limb(r, between(knees[i], feet[i], 0.36), feet[i], z, 0.085, BOOTS);
    r.push(); r.translate(feet[i][0], feet[i][1], z); r.rotateZ((angleOf(feet[i], knees[i])) * 0.55); r.box(0.06, -0.035, 0, 0.29, 0.11, 0.13, BOOTS, 0.045); r.pop();
    r.pop();
  }
  r.push(); r.material('cloth', 3);
  r.push(); r.translate(hip[0], hip[1], 0); r.rotateZ(angleOf(hip, chest)); r.scale(1, 0.87, 1.2); r.mesh(body, 0, -0.02, 0, INK.coat); r.pop();
  // The coat follows the thighs, and flies behind when she runs.
  const thighs = between(knees[0], knees[1], 0.5);
  r.push(); r.translate(hip[0], hip[1] + 0.02, 0); r.rotateZ(angleOf(thighs, hip) * 0.7 - wind * 0.3); r.scale(1.05, 1, 1.12); r.mesh(skirt, 0, 0, 0, DARKER); r.pop();
  const shoulder: Point = [chest[0], chest[1] - 0.04];
  for (const i of [1, 0] as const) {
    const z = i ? -0.21 : 0.21;
    ball(r, shoulder[0], shoulder[1], z, 0.085, INK.coat);
    limb(r, shoulder, elbows[i], z, 0.07, i ? DARKER : INK.coat);
    limb(r, elbows[i], hands[i], z, 0.055, i ? DARKER : INK.coat);
    r.push(); r.material('skin'); ball(r, hands[i][0], hands[i][1], z, 0.058, INK.skin); r.pop();
  }
  r.pop();
  r.push(); r.translate(head[0], head[1], 0);
  r.push(); r.material('skin'); r.translate(0.035, 0, 0); r.scale(1, 1.18, 0.92); r.sphere(0, 0, 0, 0.115, INK.skin); r.pop();
  r.push(); r.material('skin'); r.box(0.15, -0.01, 0, 0.045, 0.05, 0.035, INK.skin, 0.015); r.pop();
  for (const side of [-1, 1]) ball(r, 0.137, 0.022, side * 0.042, 0.014, INK.outline);
  // The hood, open before the face.
  r.push(); r.material('cloth', 5); r.translate(-0.045, 0.025, 0); r.rotateZ(0.16); r.mesh(hood, 0, 0, 0, INK.coat); r.pop();
  r.pop();
  r.push(); r.material('cloth', 7);
  r.push(); r.translate(chest[0] + 0.02, chest[1] + 0.08, 0); r.scale(1, 0.55, 1); ball(r, 0, 0, 0, 0.13, INK.scarf); r.pop();
  // Its two ends, behind.
  for (const i of [0, 1]) {
    r.push(); r.translate(chest[0] - 0.09, chest[1] + 0.08 - i * 0.03, 0.05 - i * 0.1);
    let turn = Math.PI * (1.45 - wind * 0.42) + i * 0.12;
    for (let k = 0; k < 3; k++) { const bend = flutter * 0.25 * Math.sin(flutter * 9 + k * 1.3 + i); r.rotateZ(turn + bend); r.box(0.075, 0, 0, 0.17, 0.075, 0.022, INK.scarf, 0.01); r.translate(0.15, 0, 0); turn = 0.06; }
    r.pop();
  }
  r.pop();
  // The lantern at her belt, on the side of the eye.
  r.push(); r.translate(hip[0] - 0.16, hip[1] - 0.06, 0.25);
  r.push(); r.material('brass'); r.cylinder(0, 0.1, 0, 0.055, 0.03, INK.bronze); r.cylinder(0, -0.1, 0, 0.06, 0.03, INK.bronze); r.pop();
  r.push(); r.glow(1); r.cylinder(0, 0, 0, 0.045, 0.17, INK.lantern); r.pop();
  r.pop();
}
