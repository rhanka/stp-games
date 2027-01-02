import { cap, dim, hex, type Paint } from '../../../cities/mason';
import { bronze, frame, gilt, limestone, motif, prepare, recess, row, shade, sides, slate, trim } from '../parts/streets/architecture';
import data from '../parts/streets/data/operaSites.json';
import type { Sites } from '../parts/streets/part';

// The seven arches, paired columns, portrait roundels and the two gilded
// groups belong to the south elevation (G, OS). Close the sides and rear
// on the surveyed ring. The shade inside the loggia comes from its recess.
const garnier: Sites['sites'][number]['draw'] = (site, y, parts, rings, fronts) => {
  const { m, detail } = site, close = detail > 1;
  const { at, panel, box, roof, bar, peak } = frame(site, -1.54, y, -601.63, -15.9);
  const [, ground, gallery, top] = fronts[0][3][3];
  for (const ring of rings) ring.forEach(([x, z], i) => {
    if (ring === rings[0] && i < 63) return;
    const [a, b] = ring[(i + 1) % ring.length];
    m.face(limestone, [b - z, 0, x - a], [x, y, z], [a, y, b], [a, y + top, b], [x, y + top, z]);
  });
  cap(m, rings, y + top, slate);
  const marble = hex(0xb17756), gold = hex(0xe2ac58);
  box(limestone, 0, top / 2, -3.24, 55.9, top, 5.1);
  for (let i = 0; i < 3; i++) box(limestone, 0, i * .17, .32, 55, .19, 4 - i * .64);
  for (const [h, w, d] of [[ground, .54, 2.7], [gallery, .84, 2.62], [top - .33, .72, 2.8], [top, .32, 3.17]])
    box(trim, 0, h, -.08, 56, w, d);
  box(shade, 0, gallery + .46, .06, 55, .29, 2.25);
  row(7, 46, (u, i) => {
    const end = i === 0 || i === 6, d = end ? .89 : 0;
    // Preserve the measured aperture widths behind the tall colonnade.
    const w = Math.max(...fronts[i][3][2]);
    panel(5, u, .37, d + .08, 6.34, ground - .61);
    // Dark railings behind the arcade, and the mullions of the glazed
    // openings behind the balustrade, both visible in G.
    if (close) {
      row(9, 4.14, a => box(hex(0x58463b), u + a, 2.64, d + .16, .07, 4.63, .07, 'f'));
      for (const h of [1.24, 3.92, 4.92]) box(shade, u, h, d + .19, 4.21, .08, .09, 'f');
      for (const h of [11.6, 14.82]) box(shade, u, h, -.14, 3.2, .11, .2);
      for (const k of sides) box(shade, u + .59 * k, 12.84, -.14, .09, 6.13, .21);
      box(trim, u, 15.96, d + .21, 4.89, .32, .89);
    }
    panel(5, u, ground, -.62, 5.8, gallery - ground - .1);
    box(recess, u, 12.9, -.51, w, 6.4, .14, 'f');
    panel(4, u, ground + .13, d + .91, 4.26, 1.52, trim);
    panel(6, u, 16.23, d + .28, 2.79, 2.67, limestone);
    m.turn(gold, at(u, 17.05, d + .5), [[.49, 0], [.32, .45], [.41, .9], [0, 1.23]], 6);
    for (const k of sides) {
      const x = u + k * 2.66;
      if (close) {
        box(marble, u + k * 1.85, 12.94, d + .1, .46, 6.24, .46);
        box(trim, x, ground + .87, d + .58, 1.08, 1.4, 1.18);
        box(gold, x, 18.52, d + .54, 1.14, .47, 1.12);
      }
      m.turn(trim, at(x, 0, d + .57), close ?
        [[.59, 9.8], [.43, 10.23], [.37, 17.88], [.6, 18.39], [.65, 19.32]] : [[.48, 9.1], [.39, 19.35]], close ? 8 : 5);
    }
    if (end) {
      peak(shade, u, 19.8, 1.56, 5.3, 2.98);
      if (close) row(9, 9.43, a => {
        const high = Math.sqrt(Math.max(0, 1 - a * a / 24.2));
        box(limestone, u + a, 20.37 + high, 1.58, .65, 1.52 * high, .39);
      });
      box(trim, u, 20, 1.21, 10.7, .47, 1.5);
      box(limestone, u, 24.76, 0, 5.4, 1.36, 4);
      box(gold, u, 25.64, 0, 5.12, .52, 3.7);
      figure(u, 25.82, 0, gilt, 1.07);
    } else {
      panel(6, u, 20.83, .39, 2.44, 2.4);
      if (close) for (const k of sides) {
        const x = u + k * 1.59;
        box(trim, x, 21.92, .42, .53, 2.63, .39);
        box(gold, x, 23.15, .51, .89, .36, .53);
        bar(shade, x, 21.82, .48, u + k * 3.31, 21.29, .36, .28);
      }
    }
  });
  for (const k of sides) {
    box(limestone, k * 25.19, 9.83, -.16, 4.82, 19.66, 2.25);
    panel(1, k * 25.21, 10.11, 1.02, 3.14, 6.95);
    figure(k * 23.1, .56, 1.08, shade, .94);
  }
  if (close) {
    row(35, 55, u => box(gold, u, 24.39, .89, .81, .63, .74));
    row(64, 55, u => box(shade, u, 23.47, .89, .39, .57, .67, 'fud'));
  }
  function figure(u: number, h: number, d: number, color: Paint, scale: number) {
    m.turn(color, at(u, h, d), [[1.61, 0], [.83, 1.34], [.43, 2.74], [.61, 3.48], [.31, 3.83], [.42, 4.34], [0, 4.72]], 7);
    for (const k of sides) {
      bar(color, u, h + 2.96, d, u + k * 1.51, h + 3.98, d + .24, .26);
      if (h > 20) m.face(color, [-.21, 0, 1], at(u, h + 1.8, d), at(u + k * 1.36, h + 3.21, d - .4),
        at(u + k * 2.17, h + 5.66 * scale, d - .77), at(u + k * .53, h + 3.78, d - .42));
      if (close) m.turn(color, at(u + k * 1.27, h, d), [[.7, 0], [.34, 1.37], [.47, 1.84], [0, 2.36]], 6);
    }
  }
  const [, x, z, width] = parts[10];
  const r = width / 2;
  m.turn(hex(0x589283), [x, y, z], [[r + 1, top], [r, 30], [r - 1, 33], [8, 36.8], [3, 39], [0, 39.2]], close ? 24 : 14);
  m.turn(gold, [x, y, z], [[r + .1, 30], [r + .1, 30.6], [r - .05, 30.7]], 18);
  if (close) row(16, Math.PI * 2, a => {
    const p = (radius: number, h: number) => [x + Math.cos(a) * radius, y + h, z + Math.sin(a) * radius] as const;
    m.bar(gold, p(13.1, 33), p(8.2, 36.87), .22);
    m.bar(gold, p(8.2, 36.87), p(3, 39.2), .22);
  });
  figure(8, 39, -43, bronze, .83);
  const stage = frame(site, parts[11][1], y, parts[11][2], -15);
  stage.box(limestone, 0, 35.75, 0, 42, 22.5, 38);
  // In G and OS only a crest shows behind the dome. Keep the earlier
  // envelope for the survey. The private study supplies its own roof.
  if (site.theme?.id !== 'streetsDetail') {
    stage.roof(slate, 0, 47, 0, 42.6, 38.5, 23, .11, .08);
    if (close) row(11, 42, u => stage.bar(dim(slate, 1.28), u, 47, 19.34, u * .11, 70, 1.63, .12));
  }
  roof(slate, 0, top, -17, 47, 22, 4, .89);
};

// VC, V1 and V9. A winding ribbon, with each turn sharing the next
// one's lower edge. Relief strokes suggest the bronze at driver scale.
const column: Sites['sites'][number]['draw'] = (site, y, parts) => {
  const { m, detail } = site, [, x, z, w, , h, , angle] = parts[0];
  const { box, at, bar } = frame(site, x, y, z, angle);
  const patina = hex(0x315454), dark = dim(bronze, .59);
  m.use('satin');
  box(bronze, 0, h / 2, 0, w, h, w);
  for (const [height, width, tall] of [[.3, 6.3, .69], [.96, 5.81, .48], [5.72, 5.64, .3], [6.36, 6.17, .58], [36.43, 4.45, .74], [37.23, 4.05, .83]])
    box(patina, 0, height, 0, width, tall, width);
  for (let i = 0; i < 4; i++) {
    const f = frame(site, x, y, z, angle + i * 90);
    f.box(dark, 0, 3.37, 2.65, 4.83, 3.54, .13);
    if (detail > 1) f.panel(7, 0, 1.68, 2.76, 4.79, 3.31, hex(0x8fabb5));
  }
  const n = detail > 1 ? 18 : 9;
  m.turn(bronze, at(0, 0), [[2.37, h], [2, 7.5], [1.71, 7.91], [1.46, 35.52], [1.97, 36.14]], n);
  const point = (a: number, offset: number) => {
    const t = a / n, b = Math.max(7.8, Math.min(35.73, 7.81 + (t + offset) * 1.33));
    const r = 1.79 - (b - 7.8) * .009;
    return at(Math.sin(t * 6.2831853) * r, b, Math.cos(t * 6.2831853) * r);
  };
  m.use('matte');
  const metal = hex(0x8199a6);
  for (let j = -n; j < 21 * n; j++) {
    const p = point(j, 0), q = point(j + 1, 0);
    m.face(metal, [p[0] - x, 0, p[2] - z], p, q, point(j + 1, 1), point(j, 1));
    motif(site, 7);
  }
  m.turn(patina, at(0, 0), [[1.71, 37.6], [1.4, 38.86], [.72, 40.2], [0, 40.22]], n);
  for (const k of sides) {
    box(bronze, 0, 38.39, 2.02 * k, 4.12, .09, .1);
    box(bronze, 2.02 * k, 38.39, 0, .1, .09, 4.12);
    if (detail > 1) row(10, 4.07, u => {
      box(bronze, u, 38, 2.02 * k, .07, .86, .07);
      box(bronze, 2.02 * k, 38, u, .07, .86, .07);
    });
  }
  m.turn(dark, at(0, 0), [[.65, 40.2], [.48, 41.11], [.42, 42.31], [.58, 43.18], [.23, 43.48], [.34, 43.91], [0, 44.3]], 8);
  bar(dark, -.3, 43, 0, -.56, 41.38, .26, .26);
  bar(dark, .42, 43.06, 0, .98, 42.69, .23, .25);
  bar(dark, .91, 42.13, .21, .96, 44.03, .2, .16);
  box(dark, .96, 43.95, .2, .53, .17, .19);
};

// V02, V3, V4, V8, V12, V20, V23 and VW. Read each surveyed
// wall independently, including the short returns around the octagon.
const square: Sites['sites'][number]['draw'] = (site, y) => {
  for (const { a: [x, z], b: [u, v], bays, widths, levels, dormers, central } of data.vendome) {
    const f = frame(site, x, y, z, Math.atan2(v - z, u - x) * 180 / Math.PI);
    const span = Math.hypot(u - x, v - z), h = levels.at(-1)!;
    const unit = span / bays.reduce((a, b) => a + b, 0), close = site.detail > 1;
    const warm = hex(0xe2c79d);
    for (const at of [levels[1], h]) f.box(trim, span / 2, at, .44, span, .36, .66, 'fud');
    let s = 0;
    for (const [i, bay] of bays.entries()) {
      const wide = bay * unit, centre = s + wide / 2;
      if (widths[i]) {
        f.panel(0, centre, .05, .32, wide, levels[1] - .16, warm);
        f.box(limestone, s + .08, (h + levels[1]) / 2, .29, .42, h - levels[1], .5, 'lrf');
        for (let j = 1; j < levels.length - 1; j++) {
          const height = levels[j + 1] - levels[j];
          f.panel(1, centre, levels[j] + .43, .34, widths[i] * 1.22, height * .82, warm);
        }
        if (close) {
          f.box(trim, s + .08, h - .67, .33, .74, .48, .55, 'lrf');
          f.box(trim, centre, levels[2] - .53, .31, widths[i] * 1.4, .19, .54, 'fud');
          f.box(shade, centre, h - .3, .28, wide, .17, .39, 'f');
        }
        if (dormers[i] !== '-') f.panel(0, centre, h + .08, .48, 1.86, 2.54);
      }
      s += wide;
    }
    if (central && span > 9) f.peak(limestone, span / 2, h, .6, span / 2, 2.42);
  }
};

export default {
  prepare, objects: data.objects,
  sites: [{ at: [-1.54, -601.63], draw: garnier }, { at: [-188, -163.8], draw: column },
    { at: [-188, -163.8], draw: square, reach: 285 }],
} satisfies Sites;
