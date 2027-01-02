import { dim, hex } from '../../../cities/mason';
import { frame, gilt, limestone, prepare, recess, row, shade, sides, slate, trim } from '../parts/streets/architecture';
import data from '../parts/streets/data/invalidesSites.json';
import { piece } from '../parts/streets/monument';
import type { Sites } from '../parts/streets/part';

type Draw = Sites['sites'][number]['draw'];
// W33956121, W81661201 and W5531204. The two drums, paired
// columns, dome ribs and lantern are concentric with the mapped parts.
const dome: Draw = (site, y, parts) => {
  const { m, detail } = site, close = detail > 1;
  for (const p of parts.slice(0, 3)) piece(site, p, y);
  const [, x, z, , , , , angle] = parts[0];
  const { at, box, peak, panel } = frame(site, x, y, z, angle);
  const n = close ? 32 : 16;
  for (const h of [3.2, 13.1, 24.9, 27.3]) box(h === 13.1 ? shade : trim, 0, h, 0, 37.39, .54, 51.08);
  for (const k of sides) {
    const g = frame(site, x, y, z, angle + 90 * k);
    for (const u of [-20, -14, 18]) {
      g.panel(1, u, 3.67, 18.24, 3.47, 8.21);
      g.panel(1, u, 15, 18.24, 3.36, 8.13);
    }
  }
  m.turn(limestone, at(0, 0), [[16.3, 27.9], [16.1, 39], [15.12, 39.32], [15.06, 48], [0, 48]], n);
  for (const [h, r] of [[28, 17.1], [38.6, 17.5], [40, 16.5], [47.7, 15.95], [49, 14.63]]) {
    m.turn(trim, at(0, h), [[r - 1, -.76], [r, -.43], [r, .26], [r - .92, .32]], n);
  }
  row(16, 360, a => {
    const f = frame(site, x, y, z, a);
    f.panel(1, 0, 29.11, 16.18, 3.13, 8.7);
    f.panel(0, 0, 40.34, 15.26, 3.89, 6.47);
    if (close) {
      for (const k of sides) m.turn(trim, f.at(k * 2.46, 0, 16.3), [[.56, 28.3], [.42, 36.99], [.63, 38.4]], 6);
      f.peak(trim, 0, 36.6, 16.4, 2.25, 1.12);
    } else f.box(trim, 3.17, 33.56, 15.91, 1.16, 9.7, .75, 'lrf');
  });
  m.use('satin');
  const profile: [number, number][] = [[13.62, 48], [13.31, 54], [12.07, 59], [9.72, 64.44], [6.34, 69], [4.3, 71.42], [4.2, 73], [0, 73.1]];
  m.turn((_, j) => j % 2 ? hex(0xa1844b) : hex(0xcb9d42), at(0, 0), profile, n);
  row(16, Math.PI * 2, a => {
    const p = ([r, h]: number[]) => at(Math.cos(a) * r, h, Math.sin(a) * r);
    if (close) {
      for (let i = 1; i < profile.length - 1; i++) m.bar(gilt, p(profile[i - 1]), p(profile[i]), .59);
      for (const [r, h] of [[13.49, 53.21], [12.61, 57.71], [10.75, 62.11]]) {
        const t = a + .195;
        m.turn(gilt, at(Math.cos(t) * r, h, Math.sin(t) * r), [[.27, -.77], [.76, .02], [0, .94]], 5);
      }
    }
  });
  m.turn(gilt, at(0, 0), [[4.47, 72], [4.47, 74], [3.24, 74.7], [3, 81], [3.86, 82], [2.46, 85], [.61, 90], [.22, 107], [0, 107]], 12);
  row(8, Math.PI * 2, a => m.box(recess, at(Math.sin(a) * 3.11, 78, Math.cos(a) * 3.11), [1.56, 5.3, .44], a + .074));
  box(gilt, 0, 103, 0, 4.34, .58, .56);
  m.use('stone');
  for (const k of sides) {
    panel(1, k * 13.7, 3, 25.12, 3.61, 7.23);
    panel(1, k * 13.7, 16.5, 25.14, 3.43, 6.91);
  }
  for (const h of [1, 14.12, 26.8]) box(trim, 0, h, 26.31, h === 14.12 ? 38 : 21, 1.13, 3.64);
  for (const h of [1.5, 14.77]) {
    panel(5, 0, h, 25.06, 5.79, 11.27);
    box(shade, 0, h + 11.57, 26.67, 21, .57, 3.1);
    for (const k of [-9, -6.58, -3.69, 3.69, 6.58, 9]) {
      box(shade, k, h + 5.32, 25.12, 2.31, 10.62, .3, 'f');
      m.turn(trim, at(k, h, 26.76), close ? [[.91, 0], [.72, .74], [.57, 10.45], [.96, 11.07], [.91, 12]] :
        [[.79, 0], [.62, 12]], close ? 8 : 5);
    }
  }
  peak(shade, 0, 27.27, 27.87, 10.46, 3.96);
};

// North entrance, W108273710, W25614885. Follow the steps in the
// mapped frontage instead of stretching a single cornice over the court.
const court: Draw = (site, y) => {
  for (const [x, z, span, n] of [[-80.38, 147.66, 17, 3], [-63.49, 153.42, 54.2, 10], [36.65, 161.18, 66.52, 12], [103.27, 161.42, 17.2, 3]]) {
    const f = frame(site, x, y, z, -175.75);
    f.box(limestone, -span / 2, 9.65, .62, span, 19.3, 1.28);
    for (const h of [7.4, 13.43, 19.28]) f.box(trim, -span / 2, h, 1.19, span, .46, 1.17);
    f.box(slate, -span / 2, 22.72, .42, span, 6.56, 1.41);
    row(n, span, (u, i) => {
      u -= span / 2;
      for (const h of [1.4, 8.54, 14.32]) f.panel(1, u, h, 1.33, 2.6, h < 13 ? 4.79 : 3.09);
      f.panel(0, u, 19.69, 1.32, 2.89, 3.67);
      if (site.detail > 1) {
        f.peak(trim, u, 23.24, 1.37, 1.54, 1.69);
        for (const h of [1.32, 8.42, 14.21]) f.box(trim, u, h, 1.51, 3.18, .23, .7, 'fud');
      }
      if (i % 3 === 1) f.box(shade, u, 26.32, -4, 1.84, 3.17, 1.39);
    });
  }
  const f = frame(site, 20.5, y, 154.15, -175.75);
  for (const [u, w] of [[-13.95, 5.17], [21.04, 18.79]]) {
    f.box(limestone, u, 9.65, -3.57, w, 19.3, 6);
    f.box(slate, u, 22.64, -3.57, w, 6.5, 6);
    row(Math.round(w / 5.2), w, x => {
      for (const h of [1.4, 8.54, 14.32]) f.panel(1, x + u, h, -.46, 2.6, 3.79);
    });
  }
  f.box(limestone, 0, 12.97, 1.4, 24, 26, 5.49);
  f.panel(5, 0, 0, 4.28, 9.48, 13.28);
  for (const k of sides) {
    f.panel(1, k * 7.51, 3.1, 4.31, 3.37, 6.77);
    f.box(trim, k * 5, 6.7, 4.57, .99, 13.4, 1.54);
    f.box(trim, k * 10.1, 12.71, 4.27, 1.44, 25.54, 1.52);
  }
  f.panel(0, 0, 14.82, 4.34, 18.41, 12.22, limestone);
  f.panel(6, 0, 16.72, 4.44, 6.67, 6.68, shade);
  if (site.detail > 1) {
    row(21, 9.26, u => f.box(recess, u, 4.41, 4.74, .14, 8.83, .18));
    for (const h of [1.29, 6.64, 8.66]) f.box(gilt, 0, h, 4.82, 9.43, .24, .2);
    for (const k of sides) {
      f.box(trim, k * 7.41, 12.28, 4.68, 4.48, .56, 1.02);
      f.box(shade, k * 7.41, 14.24, 4.73, 3.56, 2.85, .95);
      f.peak(trim, k * 7.41, 10.1, 4.8, 2, 1.68);
    }
  }
  f.box(trim, 0, 14.55, 4.37, 23.5, .8, 1.64);
  f.roof(slate, 0, 25.92, -.4, 24, 16, 5.77, .34, .7);
};

// The lower structure is behind the banks in the Alexandre III view.
// Keep only the silhouette above the roofs, with the two visible decks.
const tower: Draw = (site) => {
  const steel = dim(slate, .51);
  const stages = [[64, 31], [115.73, 20.43], [157, 13.16], [216, 9.1], [276.13, 5.73]];
  for (const yaw of [42, 132, 222, 312]) {
    const f = frame(site, -1320.76, 0, 26.65, yaw);
    for (let i = 1; i < stages.length; i++) {
      const [a, u] = stages[i - 1], [b, v] = stages[i];
      f.bar(steel, u, a, u, v, b, v, i === 1 ? 6 : 3.5);
      const n = i === 1 ? 3 : 4;
      for (let j = 0; j < n; j++) {
        const r = u + (v - u) * j / n, t = u + (v - u) * (j + 1) / n;
        const h = a + (b - a) * j / n, top = a + (b - a) * (j + 1) / n;
        for (const k of sides) f.bar(steel, k * r, h, r, -k * t, top, t, 1.26);
      }
    }
    if (yaw === 42) {
      f.box(steel, 0, 115.73, 0, 45, 5.8, 45);
      f.box(steel, 0, 276.13, 0, 18, 8.14, 18);
      site.m.turn(steel, f.at(0, 0), [[8.84, 279], [5.37, 292], [1.59, 300], [0, 330]], 8);
    }
  }
};
export default {
  objects: data.objects, prepare,
  sites: [{ at: [3.17, 386.24], draw: dome, reach: 810, detailedTo: 260 }, { at: [20.5, 154.15], draw: court, reach: 640 },
    { at: [-1320.76, 26.65], draw: tower, spans: data.spans }],
} satisfies Sites;
