import { cap, dim, hex } from '../../../cities/mason';
import { frame, limestone, prepare, row, shade, sides, slate, trim } from './streets/architecture';
import data from './streets/data/montmartreSites.json';
import type { Point } from './streets/layout';
import type { Sites } from './streets/part';

type Draw = Sites['sites'][number]['draw'];
const timber = hex(0x785b40), chalk = hex(0xe7dcc4);
const mill: Draw = (site, y, parts) => {
  const { m, detail } = site;
  const [, x, z, w, depth, h, base] = parts[1];
  const radet = parts[0][0] === 'box';
  const { at, box, roof, bar } = frame(site, x, y, z, radet ? -31.4 : 6.74);
  const high = base + h, tip = parts[2][5], r = radet ? 5.5 : 6.5;
  // Le Radet sits on the mapped low building w77780866. The other
  // mill has its own cylindrical socle on the slope by rue Lepic.
  if (!radet) {
    m.turn(hex(0x788262), at(0, 0), [[2.73, -y - .5], [2.7, base], [0, base]], 12);
    m.turn(timber, at(0, 0), [[2.86, base - .3], [2.86, base], [0, base]], 12);
    row(32, Math.PI * 2, a => {
      const p = (a: number, h: number) => at(2.8 * Math.sin(a), base + h, 2.8 * Math.cos(a));
      m.bar(timber, p(a, 0), p(a, .88), .047);
      m.bar(timber, p(a, .86), p(a + Math.PI / 16, .86), .069);
    });
  } else {
    box(shade, 0, base / 2, 0, 3.05, base, 3.05);
  }
  m.use('wood');
  box(timber, 0, base + h / 2, 0, w, h, depth);
  const cladding = radet ? hex(0x503724) : hex(0x8e7358);
  if (detail > 1) for (let i = 0; i < 29; i++) {
    box(dim(cladding, .79 + (i % 5) * .06), 0, base + h * (i + .5) / 29, 0, w + .08, h / 31, depth + .08, 'lrfb');
  }
  for (const k of sides) {
    box(timber, k * (w / 2 - .05), base + h / 2, depth / 2, .14, h, .19);
    bar(cladding, k * w * .58, high, 0, 0, high + tip, 0, .13);
  }
  roof(dim(timber, .73), 0, high, 0, w + .64, depth + .4, tip, .06, .68);
  const hub = high + .29, plane = depth / 2 + .76;
  box(dim(timber, .69), 0, hub, plane + .11, .73, .76, .48);
  for (const i of sides) bar(cladding, i * w / 2, high - 1.06, depth / 2 + .2, 0, hub, plane, .15);
  bar(timber, 0, hub, -.12, 0, hub, plane + .23, .45);
  for (let i = 0; i < 4; i++) {
    const a = (radet ? .49 : .76) + i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    const p = (l: number, d: number) => at(c * l - s * d, hub + s * l + c * d, plane);
    const color = radet ? dim(chalk, .67) : chalk;
    m.bar(color, p(0, 0), p(r, 0), .145);
    m.bar(color, p(r * .38, -.85), p(r, -.85), .062);
    if (detail > 1) for (const d of [-.28, -.56]) m.bar(color, p(r * .38, d), p(r, d), .031);
    const n = detail > 1 ? 11 : 6;
    for (let j = 0; j <= n; j++) {
      const t = r * (.38 + .62 * j / n);
      m.bar(color, p(t, -.94), p(t, .12), .055);
    }
  }
};

// The mapped dome and campanile tops stand well beyond the ordinary
// building strip. Only the parts above the intervening roofs are needed.
const basilica: Draw = (site) => {
  const { m } = site;
  m.use('stone');
  const base = 39;
  const wall = (x: number, z: number, u: number, v: number, h: number, roof: number) => {
    for (const k of sides) {
      const n = [k * (v - z), 0, k * (x - u)] as const;
      m.face(roof ? dim(limestone, .76) : limestone, n, [x, -2, z], [u, -2, v], [u, h - roof, v], [x, h - roof, z]);
      if (roof) m.face(slate, n, [x, h - roof, z], [u, h - roof, v], [u, h, v], [x, h, z]);
    }
  };
  const outline = data.basilica as Point[];
  outline.forEach(([x, z], i) => {
    const [u, v] = outline[(i + 1) % outline.length];
    wall(x, z, u, v, base + 24, 0);
  });
  cap(m, [outline], base + 24, trim);
  for (const [x, z, u, v, h] of data.screen) wall(x, z, u, v, h, 3);
  for (const [x, z, h, r] of [[604.3, -93.8, 73, 10.42], [591.49, -79.2, 46, 5.27], [618.7, -80.94, 46, 5.28],
    [617.47, -108.67, 46, 5.27], [588.78, -106.55, 46, 5.24]]) {
    const centre = [x, base, z] as const;
    const b = h - r * 2.1;
    m.turn(trim, centre, [[r, 19], [r, b], [r * 1.06, b + .67], [.89 * r, b + .81 * r], [.62 * r, h - 4], [.2 * r, h], [0, h]], 16);
    m.turn(limestone, centre, [[r * .22, h - .54], [r * .17, h + 3], [0, h + (h === 73 ? 10 : 7)]], 7);
    if (h === 73) row(16, Math.PI * 2, a => {
      const p = (r: number, h: number) => [x + Math.sin(a) * r, base + h, z + Math.cos(a) * r] as const;
      const f = frame(site, x, base, z, -a * 180 / Math.PI);
      f.panel(5, 0, b - 8, r + .09, 2.89, 7.61, shade);
      m.bar(limestone, p(r * 1.06, b + .67), p(r * .89, b + .81 * r), .46);
      m.bar(limestone, p(r * .89, b + .81 * r), p(r * .2, h), .52);
    });
  }
  m.box(limestone, [600, base + 30, -148], [14, 68, 14]);
  for (const yaw of [0, 90, 180, 270]) {
    const f = frame(site, 600, base, -148, yaw);
    f.panel(5, 0, 46, 7.2, 8.1, 14.3);
    f.box(trim, 0, 61, 7, 15, 1.23, 2.01);
  }
  m.turn(trim, [600, base, -148], [[8, 62], [6, 65], [5.8, 73], [1.5, 80], [0, 84]], 8);
};
export default {
  objects: data.objects, prepare,
  sites: [{ at: [110.452, -203.068], draw: mill }, { at: [169.728, -174.907], draw: mill },
    { at: [604.3, -93.8], spans: data.spans, draw: basilica }],
} satisfies Sites;
