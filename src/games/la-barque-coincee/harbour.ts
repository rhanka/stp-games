import { withAlpha } from '../../gl/color';
import type { Renderer3D } from '../../gl3d/types';
import type { Thing } from '../../tiles/around';
import { hash } from '../../tiles/numbers';
import { C } from './view2d';

function beacon(r: Renderer3D, x: number, z: number, high: number, light: number) {
  r.push();
  r.translate(x, 0.12, z);
  r.material('enamel');
  r.cylinder(0, high / 2, 0, 0.119, high, C.red);
  r.cylinder(0, high / 2, 0, 0.122, high * 0.38, C.sail);
  r.cylinder(0, high, 0, 0.15, 0.05, C.ink);
  r.cone(0, high + 0.21, 0, 0.16, 0.12, C.ink);
  r.glow(light);
  r.cylinder(0, high + 0.09, 0, 0.104, 0.16, C.gold);
  r.halo(0, high + 0.09, 0.09, 0.94, [1, 0.69, 0.2, light * 0.48]);
  r.pop();
}

function jetty(r: Renderer3D) {
  r.push();
  r.material('wood');
  for (let i = -5; i <= 5; i++) r.box(0, 0.04, i * 0.24, 1.2, 0.13, 0.225, i % 2 ? C.deck : C.wood, 0.014);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) r.cylinder(side * 0.51, 0.08, end * 1.14, 0.095, 0.53, C.wood);
    r.box(side * 0.42, 0.54, -0.6, 0.06, 0.93, 0.06, C.ink, 0);
  }
  r.material('cloth');
  for (let i = -2; i <= 2; i++) for (const side of [-1, 1]) {
    r.push();
    r.translate(i * 0.238, 0.88, -0.6 + side * 0.29);
    r.rotateX(side * 0.39);
    r.box(0, 0, 0, 0.24, 0.052, 0.64, i % 2 ? C.sail : C.red, 0);
    r.pop();
  }
  r.pop();
}

const glints = Array.from({ length: 155 }, (_, i) => {
  const gleam = Math.sin(i * 7);
  return {
    x: (hash(i * 13) - 0.5) * 16 + 0.09 * gleam, z: (hash(i * 47) - 0.5) * 16,
    width: 0.25 + 0.12 * gleam, color: withAlpha(C.foam, 0.32 + 0.16 * gleam),
  };
});

export function harbourPlace(w: number, d: number, gate: number): Thing[] {
  // The lights sit on the actual wall, even when the rest of the place scales up.
  const unit = 10 / (w + d);
  return [
    [0, 0, 0, r => {
      r.scale(unit);
      const light = r.theme.dark ? 1.35 : 0.25;
      beacon(r, w/2+0.16, gate-d/2-0.73, 0.53, light);
      beacon(r, w/2+0.16, gate-d/2+0.86, 0.14, light);
      beacon(r, -w/2+0.6, -d/2-0.16, 0.82, light);
    }],
    [-4.07, 0, 0, jetty],
    [1.4, -4.58, 0, jetty],
    [0, 0, 0, r => {
      r.scale(unit);
      r.material('water');
      for (const g of glints) r.box(g.x, 0.006, g.z, g.width, 0.006, 0.028, g.color, 0);
    }],
  ];
}
