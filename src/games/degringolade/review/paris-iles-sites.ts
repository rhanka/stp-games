import { cap, hex } from '../../../cities/mason';
import { frame, gilt, limestone, prepare, recess, row, shade, sides, slate, trim } from '../parts/streets/architecture';
import data from '../parts/streets/data/ilesSites.json';
import type { Point } from '../parts/streets/layout';
import { piece } from '../parts/streets/monument';
import type { Sites } from '../parts/streets/part';
import { banks, river } from '../parts/streets/seine';

type Draw = Sites['sites'][number]['draw'];
const lead = hex(0x798698);

// ND-S, ND-W, Notre2025, Spire2025, West2025. Keep both belfries
// separate. The lead nave roof crosses the transept under the spire.
const cathedral: Draw = (site, y, parts) => {
  const { m, detail } = site, close = detail > 1, angle = parts[0][7];
  for (const p of parts.slice(0, 7)) piece(site, p, y);
  for (const [, x, z, w, d, h] of parts.slice(0, 2)) {
    for (let k = 0; k < 4; k++) {
      const f = frame(site, x, y, z, angle + k * 90);
      const span = k % 2 ? d : w, depth = (k % 2 ? w : d) / 2;
      f.box(limestone, 0, h / 2, depth, span, h, .34, 'f');
      for (const side of sides) {
        f.panel(2, side * span * .186, 46.31, depth + .26, span * .38, 20.43);
        f.box(limestone, side * (span / 2 - .41), 48.26, depth + .2, 1.42, 39.53, 1.49, 'lrfu');
        if (close) {
          f.box(trim, side * (span / 2 - .42), 66, depth + .46, 1.86, .59, 1.71);
          f.box(trim, side * (span / 2 - .42), 45, depth + .56, 1.91, .67, 1.56);
        }
      }
      if (k % 2 === 0) {
        f.panel(4, 0, 35.74, depth + .24, span - 1.3, 8.02, shade);
        f.panel(2, 0, 19, depth + .25, span - 3.2, 14.91);
        for (const h of [14.3, 19.23, 35.28]) f.box(trim, 0, h, depth + .21, span + .87, .68, 1.38);
      }
      for (const h of [45, 67.53]) f.box(trim, 0, h, depth, span + 1.53, .97, 1.67, 'lrfu');
      f.panel(4, 0, 67.93, depth + .27, span, 1.07);
    }
  }
  const west = frame(site, -116.86, y, 63.92, angle + 90);
  west.box(limestone, 0, 22.5, 7.33, 42.2, 45, 2.52);
  row(3, 41, (u, i) => {
    west.panel(2, u, .07, 8.71, i === 1 ? 13.5 : 11.4, 14, shade);
    west.box(recess, u, 3.87, 8.82, i === 1 ? 8.1 : 6.5, 7.74, .18);
    west.box(limestone, u, 3.95, 8.94, .71, 7.9, .63);
    if (i === 1) west.panel(3, u, 20, 8.72, 13.9, 13.9);
    else for (const k of sides) west.panel(2, u + k * 2.47, 20.2, 8.73, 4.96, 13.64);
    west.panel(4, u, 14.63, 8.81, 13.62, 4.34);
    west.panel(4, u, 35.7, 8.82, 13.62, 8.18);
  });
  for (const k of sides) {
    west.panel(3, k * 13.65, 28.73, 8.91, 4.71, 4.71);
    for (const h of [16.55, 38.5]) west.box(trim, k * 20.41, h, 9.37, 2.35, 1.38, 2.53);
  }
  for (const u of [-20.24, -6.79, 6.79, 20.24]) west.box(trim, u, 22.2, 8.82, 1.49, 44.4, 2.32);
  for (const h of [14.3, 19.23, 35.28, 44]) west.box(trim, 0, h, 9, 42.86, .78, 1.89);
  const [, nx, nz, width, depth, rise, base] = parts[7];
  const nave = frame(site, nx, y, nz, angle);
  nave.roof(lead, 0, base, 0, width + 1, depth + 3, rise, .92, .02);
  nave.box(slate, 0, base + rise, 0, width * .94, .46, .32);
  for (const k of sides) {
    const f = frame(site, nx, y, nz, angle + (k === 1 ? 0 : 180));
    row(12, 87, u => {
      f.panel(2, u, 25, 7.41, 4.87, 7.75);
      f.panel(2, u, 11, 11.76, 5.34, 13);
      const v = u + 3.5;
      f.box(limestone, v, 9.34, 14.03, 1.02, 18.68, 2.46, 'lrfu');
      f.bar(trim, v, 18.46, 14.41, v, 27.22, 7.21, .97);
      if (close) {
        f.bar(limestone, v, 16.82, 14.12, v, 24.64, 10.32, .68);
        f.bar(slate, v, 33.05, 7.52, v, 45, .05, .17);
        m.turn(trim, f.at(v, 0, 14.3), [[.72, 18.66], [0, 22.8]], 5);
      }
    });
    const [, x, z, , depth] = parts[k > 0 ? 5 : 4];
    const cross = frame(site, x, y, z, angle + (k === 1 ? 0 : 180)), d = depth / 2 + .31;
    cross.box(limestone, 0, 16.52, 0, 15.3, 33.1, depth + .38);
    cross.peak(limestone, 0, 33, d, 7.79, 11.98);
    cross.panel(3, 0, 17.85, d + .02, 14.36, 14.36);
    cross.panel(3, 0, 34.31, d + .03, 5, 5);
    cross.panel(2, 0, 0, d + .13, 9, 11.65);
    row(7, 14.12, u => cross.panel(2, u, 12.1, d, 1.89, 5.12));
    for (const j of sides) {
      cross.box(limestone, j * 7.58, 17.33, d, 1.79, 34.69, 2);
      m.turn(trim, cross.at(j * 7.58, 0, d), [[1, 34], [0, 42]], 6);
    }
  }
  m.turn(limestone, nave.at(43.6, 0), [[11.55, 0], [11.53, 24.8], [7.34, 25], [7.32, 33], [0, 33]], 12);
  m.turn(lead, nave.at(43.6, 0), [[7.64, 33], [0, 43]], 12);
  const [, x, z, , , tall, foot] = parts[8], tip = tall + foot;
  const spire = frame(site, x, y, z, angle);
  spire.roof(lead, 0, 33, 0, 14.7, 41, 12, .03, .96);
  m.turn(slate, spire.at(0, 0), [[3.36, 42], [3.33, 48], [2.68, 50], [2.38, 61], [2.82, 62], [.32, tip - 4], [0, tip]], 8);
  for (const h of [49, 55, 61]) m.turn(lead, spire.at(0, h), [[2.64, -.35], [3.28, 0], [2.7, .44]], 8);
  row(8, 360, a => {
    const f = frame(site, x, y, z, 22.5 + a);
    for (const h of [49.38, 55.41]) f.panel(2, 0, h, 2.66, 2.1, 5.16, lead);
    f.bar(lead, 1.11, 48, 2.71, .99, 62, 2.5, .36);
    f.bar(lead, .99, 62, 2.5, .18, tip - 4, .37, .21);
    if (close) f.bar(slate, 1.2, 59, 2.55, 1.12, 66, 2.52, .28);
  });
  for (let h = 64; h < tip - 3; h += close ? 2.27 : 4.54) {
    const r = .28 + (tip - h) * .086;
    m.turn(slate, spire.at(0, h), [[r, -.16], [r + .24, 0], [r, .22]], 8);
  }
  spire.box(gilt, 0, tip - 2.44, 0, .26, 5.1, .26);
  spire.box(gilt, 0, tip - 1.72, 0, 1.82, .22, .18);
};

// CON-N, CON-NE. From west to east, Bonbec, Argent, César, Horloge.
const palace: Draw = (site, y) => {
  const { m, detail } = site;
  const f = frame(site, -389.2, y, -293.64, -153.72);
  f.box(limestone, 0, 10.48, -.9, 104, 20.98, 2.4);
  for (const h of [5.4, 10.2, 15.4, 21]) f.box(trim, 0, h, .49, 104, .36, .84);
  row(25, 103.2, u => {
    for (const h of [1.17, 6.28, 10.96, 16.12]) f.panel(1, u, h, .4, 2.42, 3.89);
    f.panel(0, u, 21.5, .37, 2.64, 3.23);
    if (detail > 1) f.peak(trim, u, 24.6, .52, 1.46, 1.36);
  });
  for (const [x, z, r, top] of [[-436, -311, 4.3, 30.5], [-399.8, -298.7, 4.85, 32], [-387.9, -292.4, 4.67, 31.68]]) {
    const n = detail > 1 ? 16 : 9;
    // These cylinders follow the round ends of the mapped wall, including
    // the section above the adjacent gutter. Hide the flat roof behind them.
    m.turn(limestone, [x, y, z], [[r + .22, -.2], [r + .23, 24.91], [r + .43, 26.13], [0, 26.13]], n);
    m.turn(slate, [x, y, z], [[r + .62, 26.05], [.27, top + 2], [0, top + 4.19]], n);
    for (const h of detail > 1 ? [6, 11, 16, 21, 25] : [11, 25]) m.turn(trim, [x, y, z], [[r + .22, h - .35], [r + .53, h], [r + .22, h + .29]], n);
    for (const a of [-206, -155, -104]) {
      const g = frame(site, x, y, z, a);
      for (const h of [6.6, 11.96, 16.98, 22]) g.box(recess, 0, h + 1, r + .26, .71, 2.52, .21, 'f');
    }
  }
  const clock = frame(site, -339.8, y, -267.5, -153.72);
  const east = frame(site, -341.58, y, -252.42, -64.97);
  row(8, 22.66, u => {
    for (const h of [1.17, 6.28, 10.96, 16.12]) east.panel(1, u, h, .14, 1.97, 3.89);
    east.panel(0, u, 21.5, .28, 2.22, 3.23);
  });
  for (const h of [5.4, 10.2, 15.4, 21]) east.box(trim, 0, h, .29, 22.66, .34, .58, 'fud');
  clock.box(limestone, 0, 15, 0, 9.12, 30, 9.12);
  clock.roof(slate, 0, 30, 0, 10.37, 10.37, 7, .34, .34);
  clock.box(recess, 0, 38.7, 0, 2.74, 3.51, 2.74);
  m.turn(gilt, clock.at(0, 0), [[2.1, 40.31], [.36, 42.64], [0, 44]], 8);
  for (const a of [-153.72, -63.72]) {
    const g = frame(site, -339.8, y, -267.5, a);
    for (const h of [10.1, 16.9, 23.1]) g.panel(1, 0, h, 4.62, 1.81, 4.22);
    for (const h of [8.77, 15.4, 21.7, 29.81]) g.box(trim, 0, h, 4.65, 9.78, .49, .84);
    if (a > -90) g.panel(6, 0, 3.34, 5.1, 4.03, 4.18);
  }
};

// HV-S, HV-S2, HV-W. The river elevation steps forward at both ends.
const townHall: Draw = (site, y) => {
  const main = frame(site, 104, y, -230.3, 19.93);
  function front(x: number, z: number, span: number, n: number, angle: number, pavilion: boolean) {
    const f = frame(site, x, y, z, angle);
    f.box(limestone, 0, 10.73, -1.45, span, 21.5, 3.1);
    for (const h of [4.8, 9.85, 15.05, 21.5]) f.box(trim, 0, h, .32, span, h > 21 ? .75 : .27, 1.37, site.detail > 1 ? 'fud' : 'f');
    f.box(slate, 0, 24.74, -.18, span, 6.47, .72);
    row(n, span, u => {
      for (const h of [1, 5.5, 10.63, 15.9, 22.46]) f.panel(h > 15 ? 0 : 1, u, h, .26, h > 21 ? 2.3 : 2.79, h > 21 ? 3.13 : 3.99);
      if (site.detail > 1) {
        f.peak(trim, u, 25.64, .38, 1.43, 1.4);
        f.box(trim, u + 1.73, 13.11, .31, .33, 15.73, .54);
      }
    });
    if (!pavilion) return;
    f.roof(slate, 0, 21.73, -7.29, span + .36, 16, 11.81, .48, .61);
    f.box(shade, 0, 33.8, -7.27, span * .54, .5, 10.4);
    for (const k of sides) {
      f.box(trim, k * span * .4, 27.2, -2.4, 1.31, 12.86, 1.78);
      f.box(shade, k * span * .4, 33.64, -2.42, 1.54, .54, 2.21);
    }
    f.panel(0, 0, 22.15, .75, 4.23, 6.27);
    f.peak(trim, 0, 28.41, .83, 2.28, 2.45);
  }
  front(104, -230.3, 48, 13, 19.93, false);
  front(72.76, -235.6, 16.43, 4, 19.93, true);
  front(133.55, -214.04, 16.74, 4, 19.93, true);
  front(84.28, -299.77, 113.7, 29, 109.93, false);
  front(69.57, -245.48, 15.8, 4, 109.93, true);
  front(100.66, -331.01, 15.8, 4, 109.93, true);
  main.box(trim, 0, 21.62, .38, 48.62, 1.33, 1.18);
};
const hospital: Draw = (site, y) => {
  const { m } = site;
  const rings = data.hospital as Point[][];
  for (const ring of rings) ring.forEach(([x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length];
    const out = [b - z, 0, x - a] as const;
    m.face(limestone, out, [x, -.1, z], [a, -.1, b], [a, y + 19, b], [x, y + 19, z]);
    m.face(lead, out, [x, y + 19, z], [a, y + 19, b], [a, y + 22, b], [x, y + 22, z]);
  });
  cap(m, rings, y + 22, lead);
  // Quai de la Corse, looking south from the opposite bank (Dieu).
  const f = frame(site, -113.45, y, -167.96, -155.6);
  for (const [u, span, n, high, d] of [[-47, 41, 10, 15, .32], [0, 53, 10, 19, 1.43], [47, 41, 10, 15, .34]]) {
    f.box(limestone, u, high / 2, d - .57, span, high, 1.62);
    f.roof(lead, u, high, d - 5, span + .7, 12, 3.5, .83);
    for (const h of [0, high / 3, high * 2 / 3, high]) f.box(trim, u, h, d + .34, span, .34, .9);
    row(n, span, x => {
      for (let i = 0; i < 3; i++) f.panel(i === 2 && !u ? 5 : 0, u + x, .4 + i * high / 3, d + .32, span / n * .81, high / 3 - .67);
    });
  }
};
export default {
  prepare, objects: data.objects, banks, river,
  sites: [{ at: [-62.18, 89.83], draw: cathedral, reach: 640, detailedTo: 250 },
    { at: [-390, -295], draw: palace, reach: 430 }, { at: [104, -230.3], draw: townHall, reach: 440 },
    { at: [-143, -128], draw: hospital, reach: 390 }],
} satisfies Sites;
