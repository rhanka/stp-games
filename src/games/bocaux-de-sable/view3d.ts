import { hex, withAlpha } from '../../gl/color';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { lathe } from '../../gl3d/shapes';
import { drawDot, lightOf } from '../../tiles/around';
import { type Jar, pitch, unit } from './layout';
import { gleam, gold, ink, paint, type Painter, type Picture, sand, white } from './sand';

// A hollow blown shell. Thick heel, rounded shoulders and an open ring
// with its own depth, so the near edge hides grains inside the jar.
const shell = (neck: number, n = 4) => lathe([
  [0, -0.22], [0.85, -0.22], [1, -0.09], [1, n + 0.04], [neck, n + 0.34], [neck, n + 0.52],
  [neck - 0.06, n + 0.52], [neck - 0.06, n + 0.36], [0.94, n + 0.02], [0.94, -0.045], [0, -0.045],
], 28);
const normal = shell(0.94), narrow = shell(0.46), tall = shell(0.94, 5);
const ring = lathe([[0.9, -1], [1.04, -0.7], [1.05, 0.45], [1, 1], [0.88, 1], [0.84, 0.4], [0.84, -0.7], [0.9, -1]], 28);
const pane = withAlpha(hex(0x90e2ec), 0.105);
const reflection = withAlpha(white, 0.63);
const aqua = hex(0x9de1eb);
const wall = hex(0x245361), board = hex(0x995138), trim = hex(0xffca7c);
const room = (dark: boolean): SceneLook => ({
  whole: true, mood: lightOf(dark, [2.2, 1.96, 1.56], [0.59, 0.68, 0.82]),
  stage: { min: [-9, -6, -3], max: [9, 7, 4] },
  lamp: { at: [-2, 4, 3], color: dark ? [2.2, 1.46, 0.82] : [0.7, 0.66, 0.5], reach: 7 },
});
const day = room(false), evening = room(true);

export function solid(r: Renderer3D, pic: Picture) {
  const { plan: { camera, spots, radius: w, layer: h, layout: { board: area, width, height } } } = pic;
  r.begin(camera, r.theme.dark ? evening : day);
  r.push();
  r.scale(1 / unit);
  const xAt = (x: number) => x - width / 2;
  const yAt = (y: number, z = 0) => (height / 2 - y + z * Math.sin(pitch)) / Math.cos(pitch);
  r.material('cloth');
  const depth = (row: number) => (row - 1) * 2.7 * w;
  const stream = depth(spots[pic.flight?.to ?? 0].row);
  r.box(0, 0, -213, width * 4, height * 4, 12, wall, 0);
  // Reed panelling behind the glass, and brass inlay along each shelf.
  for (let i = -10; i <= 10; i++) {
    r.material('wood', i + 10);
    r.box(i * 65, 0, -203, 61, height * 3, 5, hex(0x38737a), 0);
  }
  for (const p of spots) {
    const z = depth(p.row);
    const y = yAt(p.y + p.area.height - 0.35 * h, z) - 0.225 * h;
    if (spots[p.row * pic.plan.columns] === p) {
      const x = xAt(area.x + area.width / 2);
      r.material('varnish', p.row);
      r.box(x, y - 5, z, area.width, 10, w * 2.45, board, 1.5);
      r.material('brass');
      r.box(x, y - 4, z + w * 1.225 + 0.6, area.width - 6, 2, 1, trim, 0);
    }
    r.shadow(xAt(p.x), y + 0.35, z, 2.34 * w, 2.2 * w);
  }

  let jar: Jar;
  let strokeIndex = 0;
  const painter: Painter = {
    start(j) {
      jar = j;
      const z = depth(j.row) * (1 - j.lift) + stream * j.lift + w * 3.5 * Math.sin(Math.PI * j.lift);
      r.push();
      r.translate(xAt(j.x), yAt(j.foot, z), z);
      r.rotateZ(-j.turn);
      r.scale(j.scale);
      strokeIndex = 0;
    },
    layer(y, high, k) {
      r.material('earth', k);
      r.cylinder(0, y + high * 0.5, 0, w * 0.9, high * 0.986, sand[k]);
      r.material('matte');
      r.cylinder(0, y + high * 0.958, 0, w * 0.912, high * 0.055, gleam[k]);
    },
    mound(y, high, k) {
      r.material('earth', k);
      r.cone(0, y + high * 0.47, 0, w * 0.83, high, sand[k]);
    },
    stroke(x, y, u, v, size, color, inside) {
      const middle = (x + u) / 2;
      r.push();
      r.material('matte');
      r.glow(0.18);
      // Each stroke follows the tangent of the sand. Consecutive strokes
      // at a crossing stand a little apart.
      const angle = inside ? 0 : Math.asin(middle / (w * 0.92));
      const depth = w * ((inside ? 0 : 0.905) + (strokeIndex++ % 4) * 0.003);
      r.translate(middle, (y + v) / 2, depth * Math.cos(angle));
      r.rotateY(angle);
      const dx = (u - x) / Math.cos(angle);
      if (x === u && y === v) {
        r.scale(1, 1, 0.14);
        drawDot(r, 0, 0, 0, size / 2, color);
      } else {
        r.rotateZ(Math.atan2(v - y, dx));
        r.box(0, 0, 0, Math.hypot(dx, v - y) + size * 0.5, size, 0.028 * w, color, 0);
      }
      r.pop();
    },
    finish() {
      r.material('glass');
      r.push();
      r.scale(w, h, w);
      r.mesh(jar.narrow ? narrow : jar.size === 5 ? tall : normal, 0, 0, 0, pane);
      r.pop();
      r.push();
      r.translate(0, jar.height, 0);
      r.scale(jar.mouth, h * 0.111, jar.mouth);
      r.mesh(ring, 0, 0, 0, jar.narrow ? gold : aqua);
      r.pop();
      r.push();
      r.scale(w, h * 0.069, w);
      r.mesh(ring, 0, -2, 0, aqua);
      r.pop();
      for (const side of [-1, 1]) {
        r.box(side * w * 0.985, h * jar.size / 2, w * 0.17, w * 0.053, h * jar.size, w * 0.04, side === 1 ? ink : aqua, 0);
      }
      r.box(-w * 0.81, h * jar.size * 0.55, w * 0.61, w * 0.077, h * jar.size * 0.74, 0.6, reflection, 0);
      for (let i = 1; i <= jar.size; i++) r.box(w * 0.83, h * i, w * 0.59, w * 0.17, h * 0.06, 1, white, 0);
      r.pop();
    },
    grain(x, y, size, color) {
      r.material('earth');
      drawDot(r, xAt(x), yAt(y, stream), stream, size, color);
    },
  };
  paint(pic, painter, r.reducedMotion);
  r.pop();
}
