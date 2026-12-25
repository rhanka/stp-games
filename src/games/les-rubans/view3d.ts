import { hex, mix, withAlpha } from '../../gl/color';
import { DAY, EVENING } from '../../gl3d/moods';
import { lathe, plate, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D } from '../../gl3d/types';
import { solidFrame } from '../../grids/marks';
import { centre, indexOf } from './layout';
import { gold, ink, ivory, joint, maple, mat, type Needle, type Picture, rim, shineAt, sign, silk, weave } from './view';

let flange: Mesh | undefined, crease: Mesh | undefined, disc: Mesh | undefined;
const underside = silk.map(c => mix(c, ink, 0.32));
const shine = Array.from({ length: 17 }, (_, i) => withAlpha(hex(0xffe6ad), i / 16));
const thread = hex(0xc3ab7a);

export function drawScene(r: Renderer3D, camera: Camera, picture: Picture) {
  const { grid: { side: n, pairs }, active, paths, cursor, finish, point } = picture;
  const dark = r.theme.dark;
  r.begin(camera, { mood: dark ? EVENING : DAY, whole: true, stage: { min: [-n, -0.5, -n], max: [n, 1, n] } });
  r.material('felt');
  r.box(0, -0.43, 0, 80, 0.26, 80, mat[Number(dark)], 0);
  r.material('varnish');
  r.box(0, -0.18, 0, n + 0.3, 0.27, n + 0.3, rim, 0.06);
  r.box(0, -0.055, 0, n + 0.17, 0.06, n + 0.17, joint, 0);
  r.material('brass');
  solidFrame(r, 0, -0.047, 0, n + 0.21, n + 0.21, 0.046, gold, 0.028);
  // Long seams on the cutting mat, with backstitches in the corners.
  r.material('cloth');
  for (const d of [-1, 1]) for (let k = -18; k <= 18; k++) {
    const edge = d * (n / 2 + 0.54);
    r.box(k * 0.31, -0.295, edge, 0.17, 0.014, 0.027, thread, 0);
    r.box(edge, -0.295, k * 0.31, 0.027, 0.014, 0.17, thread, 0);
  }
  r.push();
  r.translate(-n / 2, 0, -n / 2);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    r.material('wood', x + n * y);
    r.box(x + 0.5, -0.026, y + 0.5, 0.966, 0.052, 0.966, maple[(x + y) % 2], 0);
  }
  const coin = disc ??= lathe([[0, 0], [1, 0], [1, 1], [0, 1]], 12);
  const pen: Needle = {
    bar(x, z, width, depth, angle, color, h) {
      r.push();
      r.translate(x, h, z);
      r.rotateY(-angle);
      r.box(0, -0.009, 0, width, 0.018, depth, color, 0);
      r.pop();
    },
    dot(x, z, radius, color, h) {
      r.push();
      r.translate(x, h - 0.016, z);
      r.scale(radius, 0.016, radius);
      r.mesh(coin, 0, 0, 0, color);
      r.pop();
    },
    fold(x, z, slope, i) {
      // Two triangular faces meet at a raised diagonal selvedge.
      const half = crease ??= plate([[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26]], 0.032, 0.004);
      r.push();
      r.translate(x, 0.022, z);
      if (slope < 0) r.rotateY(Math.PI / 2);
      r.rotateX(Math.PI / 2);
      r.mesh(half, 0, 0, 0, underside[i]);
      r.rotateZ(Math.PI);
      r.mesh(half, 0, 0, -0.016, silk[i]);
      r.pop();
    },
    shine(x, z, amount) { if (amount) r.halo(x, 0.09, z, 1.6, shine[Math.round(16 * amount)], true); },
  };
  r.material('satin');
  weave(pen, picture, r.reducedMotion);

  const lip = flange ??= lathe([[0, 0], [0.37, 0], [0.4, 0.018], [0.4, 0.052], [0.375, 0.068], [0, 0.068]], 24);
  pairs.forEach((pair, i) => pair.forEach(at => {
    const { x, y: z } = centre(n, at);
    const path = paths[i];
    const unwinding = path[0] === at;
    let length = unwinding ? path.length - 1 : 0;
    if (point && active === i && indexOf(n, point) === cursor && !r.reducedMotion) {
      const tip = centre(n, cursor);
      const dx = point.x - tip.x, dz = point.y - tip.y;
      if (cursor === at && path.length <= 1) length = Math.max(Math.abs(dx), Math.abs(dz));
      else if (unwinding && path.length > 1 && path.at(-1) === cursor && !pair.includes(cursor)) {
        const prev = centre(n, path.at(-2)!);
        const along = dx * (tip.x - prev.x) + dz * (tip.y - prev.y);
        const across = Math.abs(dx * (tip.y - prev.y) - dz * (tip.x - prev.x));
        length += Math.min(0, along) + Math.max(along, across);
      }
    }
    r.push();
    r.translate(x, 0, z);
    r.shadow(0, 0.003, 0, 0.91, 0.91);
    r.material('turned');
    r.mesh(lip, 0, 0.002, 0, rim);
    r.material('cloth', i);
    r.cylinder(0, 0.151, 0, Math.max(0.18, 0.35 - length * 0.01), 0.18, silk[i]);
    r.material('turned');
    r.mesh(lip, 0, 0.235, 0, active === i ? gold : ivory);
    r.material('enamel');
    r.cylinder(0, 0.305, 0, 0.324, 0.025, silk[i]);
    r.material('matte');
    sign(pen, i, 0, 0, 0.51, 0.346);
    r.material('brass');
    if (!r.reducedMotion) r.rotateY(length * 2.7);
    for (let j = 0; j < 3; j++) {
      r.rotateY(2 * Math.PI / 3);
      r.box(0.355, 0.305, 0, 0.048, 0.014, 0.084, ink, 0);
    }
    r.pop();
    if (active === i) solidFrame(r, x, 0.04, z, 0.97, 0.97, 0.06, ink);
    const lit = r.reducedMotion ? 0 : shineAt(finish, i, n, Number(!unwinding));
    if (lit) r.halo(x, 0.36, z, 1.6, shine[Math.round(16 * lit)], true);
  }));
  if (cursor >= 0) {
    const { x, y } = centre(n, cursor);
    r.material('matte');
    solidFrame(r, x, 0.08, y, 1, 1, 0.115, ink);
    r.glow(0.4);
    solidFrame(r, x, 0.12, y, 0.95, 0.95, 0.066, gold);
  }
  r.pop();
}
