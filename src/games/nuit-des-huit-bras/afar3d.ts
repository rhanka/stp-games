/** The last picture: the lighthouse from the sea, the boats that come home, and the octopus that swims away. In later.ts: a round begins without it. */
import { bake } from '../../gl3d/bake';
import type { CameraRig } from '../../gl3d/camera';
import { lathe, type Mesh } from '../../gl3d/shapes';
import { sheet, tube } from '../../gl3d/surfaces';
import type { Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { INK } from './tones';
import { BAND, BEAM, bone, DARK, DEEP, HALO, meshOf, NIGHT, SKIN, WET } from './view3d';

/** The lighthouse from the sea: a scene of its own, for the last picture. */
const AWAY: SceneLook = { mood: NIGHT, whole: true, set: 'afar', stage: { min: [-8, -1, -8], max: [8, 20, 8] }, lamps: [{ at: [0, 13.4, 1.5], color: [3, 1.9, 0.9], reach: 6 }, { at: [0, 5, 4], color: [1.6, 0.95, 0.4], reach: 5 }] };

let shore: { tower: Mesh; hull: Mesh; sail: Mesh; head: Mesh; arm: Mesh } | null = null;
export function drawAfar(r3: Renderer3D, camera: CameraRig, t: number) {
  const time = r3.reducedMotion ? 3 : t;
  shore ??= { tower: lathe([[0, 0], [2, 0], [1.75, 0.5], [1.15, 12], [1.7, 12.3], [1.7, 12.6], [0, 12.6]], 32), hull: lathe([[0, 0], [0.5, 0.1], [0.9, 0.7], [0, 0.7]], 12),
    sail: sheet((u, v) => [u * 1.05 * (1 - v), v * 2.2, Math.sin(u * 3) * (1 - v) * 0.3], 8, 8),
    head: lathe([[0, -0.5], [0.62, -0.4], [0.86, 0], [0.95, 0.5], [0.8, 1], [0.45, 1.35], [0, 1.45]], 24),
    arm: tube(Array.from({ length: 24 }, (_, i): Vec3 => [-i * 0.16, 0.16 * Math.sin(i * 0.45), 0.12 * Math.sin(i * 0.3)]), Array.from({ length: 24 }, (_, i) => 0.24 * (1 - i / 25)), 10) };
  const { tower, hull, sail, head, arm } = shore;
  camera.moveTo(0, 7.4, 0);
  r3.begin(camera, AWAY);
  r3.still('lighthouse', bake, (r) => {
    r.material('matte');
    r.mesh(tower, 0, 0, 0, [0.52, 0.5, 0.46, 1]);
    r.mesh(lathe([[1.505, 0], [1.36, 2.9]], 32), 0, 5.2, 0, BAND);
    r.material('stone', 5);
    for (const [x, z, size] of [[-2, 1, 2.2], [2.4, 0.4, 2.6], [0, 2.4, 1.7], [-3.6, -1, 1.6], [4.4, 1, 1.3]]) {
      r.push();
      r.translate(x, -0.4, z);
      r.scale(size, size * 0.6, size);
      r.mesh(meshOf().rock, 0, 0, 0, WET);
      r.pop();
    }
    r.material('brass');
    r.cone(0, 15.2, 0, 1.7, 1.5, INK.boots);
    for (let i = 0; i < 8; i++) r.box(Math.cos(i * 0.785) * 1.2, 13.5, Math.sin(i * 0.785) * 1.2, 0.1, 1.9, 0.1, INK.iron);
  });
  r3.glow(1.5);
  r3.cylinder(0, 13.5, 0, 0.75, 1.5, INK.lampLight);
  for (let i = 0; i < 4; i++) r3.box(0, 2.2 + i * 2.6, 1.84 - i * 0.13, 0.7, 1.1, 0.2, INK.flame);
  r3.glow(0);
  r3.halo(0, 13.5, 1, 16, HALO);
  for (let i = 0; i < 4; i++) r3.halo(0, 2.2 + i * 2.6, 2.2, 4.5, HALO);
  r3.push();
  r3.translate(0, 13.5, 0);
  r3.rotateY(0.35 + time * 0.35);
  for (const side of [-1, 1]) for (const wide of [0.5, 1.1]) bone(r3, 0, 0, 0, side * 34, -0.6, 0, wide, BEAM);
  r3.pop();
  r3.under('sea', (r) => {
    r.push();
    r.material('water', 1);
    r.box(0, -1.5, -58, 260, 3, 136, DEEP, 0);
    r.pop();
  });
  // The boats come home by its light.
  for (const [x, z, side] of [[-6.4, -3, 1], [6.8, -8, -1], [-9, -17, 1]]) {
    r3.push();
    r3.translate(x + side * time * 0.35, 0.1 + 0.08 * Math.sin(time * 2 + x), z);
    r3.rotateZ(0.05 * Math.sin(time * 1.7 + x));
    r3.material('varnish');
    r3.scale(1.3, 0.8, 0.7);
    r3.mesh(hull, 0, 0, 0, INK.boots);
    r3.box(0, 1.7, 0, 0.09, 2.4, 0.09, INK.ledge);
    r3.material('sail');
    r3.push();
    r3.translate(-side * 0.06, 0.85, 0);
    r3.scale(-side, 0.9, 1);
    r3.mesh(sail, 0, 0, 0, INK.foam);
    r3.pop();
    r3.push();
    r3.translate(side * 0.1, 0.85, 0);
    r3.scale(side * 0.7, 0.75, 1);
    r3.mesh(sail, 0, 0, 0, INK.foam);
    r3.pop();
    r3.glow(1.2);
    r3.sphere(0, 2.95, 0, 0.13, INK.flame);
    r3.pop();
  }
  // It swims away, its arms behind it.
  const x = 1.5 + time * 0.45;
  r3.push();
  r3.translate(x, 0, 6);
  r3.material('enamel');
  r3.push();
  r3.rotateZ(-0.5);
  r3.mesh(head, 0, 0, 0, SKIN);
  r3.pop();
  for (const side of [0.05, 0.75]) {
    r3.sphere(side, 0.5, 0.72, 0.17, INK.sign);
    r3.box(side, 0.5, 0.88, 0.2, 0.06, 0.05, DARK, 0.02);
  }
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.translate(-0.4, -0.12, i * 0.3 - 0.7);
    r3.rotateY((i - 2.5) * 0.2);
    r3.rotateZ(0.1 * Math.sin(time * 2.4 + i * 1.7));
    r3.scale(0.8 + (i % 3) * 0.16, 1, 1);
    r3.mesh(arm, 0, 0, 0, SKIN);
    r3.pop();
  }
  r3.pop();
}
