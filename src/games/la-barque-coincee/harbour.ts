import type { Renderer3D } from '../../gl3d/types';
import type { Color } from '../../gl/types';
import type { Thing } from '../../tiles/around';
import { C } from './view2d';

const sides = [-1, 1];
const halo: readonly Color[] = [[1, 0.69, 0.2, 0.25 * 0.48], [1, 0.69, 0.2, 1.35 * 0.48]];

function beacon(r: Renderer3D, x: number, z: number, high: number) {
  r.push();
  r.translate(x, 0.12, z);
  r.material('enamel');
  r.cylinder(0, high / 2, 0, 0.119, high, C.red);
  r.cylinder(0, high / 2, 0, 0.122, high * 0.38, C.sail);
  r.cylinder(0, high, 0, 0.15, 0.05, C.ink);
  r.cone(0, high + 0.21, 0, 0.16, 0.12, C.ink);
  r.glow(r.theme.dark ? 1.35 : 0.25);
  r.cylinder(0, high + 0.09, 0, 0.104, 0.16, C.gold);
  r.halo(0, high + 0.09, 0.09, 0.94, halo[+r.theme.dark]);
  r.pop();
}

function jetty(r: Renderer3D) {
  r.push();
  r.material('wood');
  for (let i = -5; i <= 5; i++) r.box(0, 0.04, i * 0.24, 1.2, 0.13, 0.225, i % 2 ? C.deck : C.wood);
  for (const side of sides) {
    for (const end of sides) r.cylinder(side * 0.51, 0.08, end * 1.14, 0.095, 0.53, C.wood);
    r.box(side * 0.42, 0.54, -0.6, 0.06, 0.93, 0.06, C.ink, 0);
  }
  r.material('cloth');
  for (let i = -2; i <= 2; i++) for (const side of sides) {
    r.push();
    r.translate(i * 0.238, 0.88, -0.6 + side * 0.29);
    r.rotateX(side * 0.39);
    r.box(0, 0, 0, 0.24, 0.052, 0.64, i % 2 ? C.sail : C.red, 0);
    r.pop();
  }
  r.pop();
}

export function harbourPlace(w: number, d: number, gate: number): Thing[] {
  // The lights sit on the actual wall, even when the rest of the place scales up.
  const unit = 10 / (w + d);
  return [
    [0, 0, 0, r => {
      r.scale(unit);
      beacon(r, w/2+0.16, gate-d/2-0.73, 0.53);
      beacon(r, w/2+0.16, gate-d/2+0.86, 0.14);
      beacon(r, -w/2+0.6, -d/2-0.16, 0.82);
    }],
    [-4.07, 0, 0, jetty],
    [1.4, -4.58, 0, jetty],
  ];
}
