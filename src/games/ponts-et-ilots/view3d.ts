import { hex } from '../../gl/color';
import type { Color } from '../../gl/types';
import { lathe } from '../../gl3d/shapes';
import type { Camera, Renderer3D } from '../../gl3d/types';
import { drawDot, isAtRest, lightOf } from '../../tiles/around';
import { hash } from '../../tiles/numbers';
import { total } from './rules';
import { boards, decks, gold, grass, ink, light, rope, sand, type Picture } from './view';

const reef = lathe([[0, -0.12], [0.41, -0.08], [0.38, 0.01], [0.32, 0.064], [0, 0.065]], 14);
const turf = lathe([[0, 0.06], [0.29, 0.061], [0.25, 0.097], [0, 0.098]], 12);
const sea = hex(0x198ea8), pool = hex(0x39bdbe), gleam = hex(0x99e2df);
const leaves = hex(0x377646), flame: Color = [1, 0.68, 0.21, 0.68];

function shore(r: Renderer3D, i: number, lit: boolean) {
  r.material('water');
  r.cylinder(0, -0.086, 0, 0.455, 0.022, pool);
  r.shadow(0, -0.072, 0, 0.84, 0.84);
  r.material('earth', i);
  r.mesh(reef, 0, 0, 0, sand);
  r.material('grass', i);
  r.mesh(turf, 0, 0, 0, grass);
  r.material('stone');
  r.cylinder(0, 0.096, 0, 0.217, 0.03, light);
  // Keep all four landings clear.
  r.material('leaf');
  for (let k = -1; k <= 1; k++) {
    r.push();
    r.translate(-0.211, 0.063, -0.185);
    r.rotateZ(k * 0.64);
    r.box(0, 0.053, k * 0.019, 0.043, 0.15, 0.031, k ? leaves : grass, 0);
    r.pop();
  }
  r.material('stone');
  drawDot(r, -0.21, 0.079, 0.19, 0.056, sand);
  drawDot(r, -0.26, 0.074, 0.16, 0.036, light);
  if (lit) {
    r.material('wood');
    r.box(0.218, 0.14, -0.18, 0.047, 0.18, 0.047, rope, 0);
    r.material('enamel');
    r.glow(0.95);
    r.cylinder(0.218, 0.245, -0.18, 0.061, 0.125, gold);
    r.glow(0);
    r.box(0.218, 0.317, -0.18, 0.15, 0.036, 0.15, ink, 0);
    r.halo(0.218, 0.25, -0.18, r.theme.dark ? 0.72 : 0.46, flame);
  }
}

export function drawSea(r: Renderer3D, s: Picture, camera: Camera) {
  const { width, height, islands } = s.map;
  const x = (i: number) => islands[i].x + 0.5 - width / 2;
  const z = (i: number) => islands[i].y + 0.5 - height / 2;
  r.begin(camera, {
    whole: true, mood: lightOf(r.theme.dark, [2.2, 1.97, 1.66]),
    stage: { min: [-5, -0.5, -5], max: [5, 1, 5] },
  });
  r.material('water');
  r.box(0, -0.19, 0, 60, 0.22, 60, sea, 0);
  const t = isAtRest(r) ? 0 : s.time;
  r.material('matte');
  for (let i = 0; i < 165; i++) {
    const px = (hash(i) - 0.5) * width * 2 + Math.sin(t + i) * 0.065;
    const pz = (hash(i * i) - 0.5) * height * 3;
    r.box(px, -0.074, pz, 0.14 + 0.07 * Math.cos(t * 0.8 + i), 0.004, 0.018, i % 4 ? pool : gleam, 0);
    if (i % 4 === 0) r.box(px + 0.1, -0.073, pz + 0.055, 0.115, 0.006, 0.015, pool, 0);
  }
  islands.forEach((island, i) => {
    r.push();
    r.translate(x(i), 0, z(i));
    shore(r, i, total(island, s.values) === island.need);
    r.pop();
  });
  decks(s, r.reducedMotion, (a, b, shift, count, shown, reverse) => {
    const across = z(a) === z(b);
    const step = (x(b) - x(a) + z(b) - z(a) - 0.55) / count;
    r.push();
    r.translate(x(a) + (across ? 0 : shift), 0, z(a) + (across ? shift : 0));
    if (across) r.rotateY(Math.PI / 2);
    r.material('wood', a);
    for (let i = 0; i < shown; i++) {
      const k = reverse ? count - 1 - i : i;
      const along = 0.275 + (k + 0.5) * step;
      r.box(0, 0.098, along, 0.148, 0.046, step * 0.94, boards[k % 3], 0);
      for (const side of [-1, 1]) {
        if (k % 5 === 0 || k === count - 1) r.box(side * 0.065, 0.126, along, 0.03, 0.145, 0.035, rope, 0);
        const sag = 0.018 * Math.sin(Math.PI * (k % 5) / 5);
        r.box(side * 0.065, 0.18 - sag, along, 0.016, 0.017, step * 1.04, rope, 0);
      }
    }
    r.pop();
  });
}
