import { hex, withAlpha } from '../../gl/color';
import type { Renderer3D } from '../../gl3d/types';
import { drawSolidMarks } from '../../grids/marks';
import { DAYLIGHT, NIGHT } from '../../grids/outdoors';
import type { Solid } from '../../grids/solid';
import { GRASS, HUT, pairs, type Glade } from './rules';
import { cedar, edge, ink, light, pine, plate, roof, smoke } from './view';

const moss = hex(0x729556);
const tiles = [hex(0xbace86), hex(0xabc379)];
const stone = hex(0xb4a994);
const bark = hex(0x593723);
const lit = withAlpha(light, 0.54);
const puff = hex(0xefe7d9);
const morning = { ...DAYLIGHT, sky: [0.48, 0.57, 0.72] as const };
const crown = 0.72;

function fir(r: Renderer3D, x: number, z: number, scale: number) {
  r.material('wood');
  r.box(x, 0.12 * scale, z, 0.14 * scale, 0.28 * scale, 0.14 * scale, bark, 0);
  r.material('leaf');
  for (let k = 0; k < 3; k++) {
    r.cone(x, (crown - 0.14 - (2 - k) * 0.14) * scale, z, (0.35 - 0.07 * k) * scale, 0.28 * scale, pine[k]);
  }
}

function hut(r: Renderer3D, age: number, rise: number) {
  const warm = r.reducedMotion ? 1 : Math.min(1, age * 4);
  r.translate(0, 0.14 * (1 - warm) ** 2, 0);
  r.material('wood');
  for (let k = 0; k < 3; k++) r.box(0, 0.06 + k * 0.116, 0, 0.59, 0.11, 0.48, cedar, 0);
  r.box(-0.15, 0.13, 0.25, 0.14, 0.26, 0.03, bark, 0);
  r.box(0.2, 0.45, -0.1, 0.1, 0.33, 0.11, bark, 0);
  for (const side of [-1, 1]) {
    r.push();
    r.translate(side * 0.18, 0.43, 0);
    r.rotateZ(-side * 0.56);
    r.box(0, 0, 0, 0.45, 0.07, 0.64, roof, 0);
    r.box(0, 0, 0.32, 0.46, 0.08, 0.04, bark, 0);
    r.pop();
  }
  r.box(0, 0.555, 0, 0.065, 0.045, 0.66, cedar, 0);
  // The front window and a roof light visible from directly above.
  r.box(0.11, 0.16, 0.247, 0.21, 0.2, 0.04, bark, 0);
  r.material('enamel');
  r.glow(warm);
  for (const side of [-1, 1]) r.box(0.11 + side * 0.044, 0.16, 0.27, 0.068, 0.14, 0.018, light, 0);
  r.push();
  r.translate(-0.17, 0.49, 0.04);
  r.rotateZ(0.56);
  r.box(0, 0, 0, 0.14, 0.024, 0.16, light, 0);
  r.pop();
  r.halo(0.11, 0.14, 0.3, 0.56 * warm, lit);
  if (rise) {
    r.material('matte');
    r.glow(0.2);
    for (let k = 1; k <= 3; k++) r.sphere(0.2 + Math.sin(2 * k) * 0.06 * rise, 0.61 + k * 0.15 * rise, -0.1, (0.048 + k * 0.017) * rise, puff);
  }
}

export function forest(pitch: () => number): Solid<Glade> {
  return {
    tallest: crown,
    pitch: Math.PI * 0.37,
    look: ({ dark }, { halfWidth: w, halfDepth: d }) => ({
      whole: true, mood: dark ? NIGHT : morning,
      stage: { min: [-w - 5, -1, -d - 5], max: [w + 5, 3, d + 5] },
    }),
    draw(r, s) {
      const { board: b, puzzle: p, values, finish, gifts } = s;
      const { halfWidth: w, halfDepth: d } = b;
      const n = p.rows;
      // As the eye drops, shorten the pieces so the next square stays visible.
      const height = Math.min(1, Math.tan(Math.min(pitch(), 1.3)) * 0.5);
      const x = (i: number) => b.x(i % n);
      const z = (i: number) => b.z(Math.floor(i / n));
      r.push();
      r.scale(1, height, 1);
      r.material('grass');
      r.box(0, -0.36, 0, 80, 0.48, 80, moss, 0);
      for (let i = 0; i < 48; i++) {
        const u = (i * 7.3 % 19) - 9.5;
        const v = (i * 5.7 % 17) - 8.5;
        if (Math.abs(u) > w + 1.1 || v < -d - 1 || v > d + 2.3) fir(r, u, v, 1.1 + i % 4 * 0.32);
      }
      r.material('stone');
      for (let i = 0; i < 28; i++) {
        const u = w + 0.76 + Math.sin(i * 0.34) * 0.3;
        r.box(u, -0.1, i * 0.48 - 6, 0.47, 0.08, 0.39, stone, 0);
      }
      for (let i = 0; i < Math.min(6, gifts); i++) {
        const u = b.x(i * (n - 1) / 5);
        r.box(u, 0.07, -d - 0.32, 0.08, 0.38, 0.08, bark, 0);
        r.box(u, 0.28, -d - 0.32, 0.22, 0.19, 0.22, light, 0);
        r.halo(u, 0.28, -d - 0.32, 0.55, lit);
      }
      r.material('wood');
      r.box(b.x((n - 1) / 2), -0.17, b.z((n - 1) / 2), n + 0.14, 0.28, n + 0.14, bark, 0);
      values.forEach((v, i) => {
        const [u, y] = [x(i), z(i)];
        r.material('grass', i % 7);
        r.box(u, -0.035, y, 0.965, 0.07, 0.965, tiles[(i % n + Math.floor(i / n)) % 2], 0);
        if (p.given[i]) fir(r, u, y + 0.085, 1);
        else if (v === HUT) {
          r.push();
          r.translate(u, 0, y + 0.055);
          hut(r, s.since[i], smoke(finish, r.reducedMotion));
          r.pop();
        } else if (v === GRASS) {
          r.material('wood');
          for (const side of [-1, 1]) {
            r.push();
            r.translate(u, 0.04 + side * 0.014, y);
            r.rotateY(side * Math.PI / 4);
            r.box(0, 0, 0, 0.58, 0.052, 0.09, bark, 0);
            r.pop();
          }
        }
      });
      if (finish >= 0) {
        r.material('earth');
        pairs(p, values)?.forEach((h, t) => {
          r.box((x(h) + x(t)) / 2, 0.012, (z(h) + z(t)) / 2, x(h) === x(t) ? 0.16 : 0.88, 0.024, z(h) === z(t) ? 0.16 : 0.88, cedar, 0);
        });
      }
      r.material('stone');
      p.clues.forEach((_, part) => {
        const [col, row] = edge(n, part);
        r.cylinder(b.x(col), -0.04, b.z(row), 0.41, 0.16, ink);
        if (s.right[part] >= 0) r.halo(b.x(col), 0.05, b.z(row), 1, lit);
      });
      drawSolidMarks(r, s, () => 0.01);
      r.pop();
    },
    over(r, s, see, least) {
      s.puzzle.clues.forEach((_, part) => {
        const [col, row] = edge(s.puzzle.rows, part);
        const { x, y, unit } = see(s.board.x(col), 0.05, s.board.z(row));
        plate(r, s, part, x, y, unit, Math.max(16, least));
      });
    },
  };
}

export const solid = forest(() => Math.PI * 0.37);
