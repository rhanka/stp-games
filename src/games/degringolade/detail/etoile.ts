import { hex, type Paint, type V } from '../../../cities/mason';
import type { Site } from '../../../cities/street';
import { frame, limestone, row, shade, sides, stages, trim } from '../parts/streets/architecture';
import type { Structure } from '../parts/streets/layout';
import type { Sites } from '../parts/streets/part';

const hollow = hex(0x827666), seam = hex(0xb7aa93);

/** The main barrel has 21 coffers, each lateral barrel 45 (CMN, plate 41).
 * The rays run from one impost to the other. Widths and depths are estimates. */
function vault(site: Site, y: number, part: Structure, main: boolean) {
  const [, x, z, , depth, , base, angle, , opening, rise] = part;
  const { m } = site, r = opening / 2;
  const { at, out, box } = frame(site, x, y + base + rise - r, z, angle);
  const n = main ? 7 : 9, lanes = main ? 3 : 5;
  const p = (i: number, j: number, inset: number) => {
    const t = Math.PI * i / n;
    return at(Math.cos(t) * (r - inset), Math.sin(t) * (r - inset), (j / lanes - .5) * (depth - .62));
  };
  const inward: V = [0,-1,0];
  for (let i = 0; i < n; i++) for (let j = 0; j < lanes; j++) {
    const rim = (b: number, d: number) => [p(i + b, j + b, d), p(i + 1 - b, j + b, d),
      p(i + 1 - b, j + 1 - b, d), p(i + b, j + 1 - b, d)];
    const a = rim(.02, .21), b = rim(.115, .085);
    m.face(hollow, inward, b[0], b[1], b[2], b[3]);
    for (let k = 0; k < 4; k++) {
      const l = (k + 1) % 4;
      m.face(k === 1 ? shade : limestone, inward, a[k], a[l], b[l], b[k]);
    }
    const centre = p(i + .5, j + .5, .49), flower = rim(.33, .31);
    for (let k = 0; k < 4; k++) m.face(k % 2 ? trim : seam, inward, flower[k], flower[(k + 1) % 4], centre);
  }
  for (const k of sides) {
    const normal: V = [out[0] * k, 0, out[2] * k];
    const curve = (i: number, offset: number, d: number) => {
      const a = i * Math.PI / 32;
      return at((r + offset) * Math.cos(a), (r + offset) * Math.sin(a), k * (depth / 2 + d));
    };
    for (let i = 0; i < 32; i++) {
      for (const [lo, hi, d, t, colour] of [[0, .23, .23, .12, trim], [.23, .64, .12, .12, seam], [.64, .82, .12, .29, trim]] as const) {
        m.face(colour, normal, curve(i, lo, d), curve(i + 1, lo, d), curve(i + 1, hi, t), curve(i, hi, t));
      }
    }
    for (const s of sides) box(trim, s * (r + .57), 0, k * depth / 2, 1.53, .42, .94);
  }
}

/** Short strips in the upper narrative panels. The silhouette and group
 * density are estimated. No inscription or facial feature. */
function panel(site: Site, f: ReturnType<typeof frame>, u: number, w: number, d: number, side: boolean) {
  const { m } = site, { box, at, bar } = f;
  const relief = (paint: Paint, x: number, y: number, width: number, h: number, z: number) =>
    box(paint, u + x, y, d + z, width, h, .22, 'lrufd');
  if (side) relief(hollow, 0, 27.26, w, 5.6, .14);
  for (const k of sides) {
    relief(trim, 0, 27.26 + k * 2.59, w, .19, .38);
    relief(limestone, 0, 27.26 + k * 2.27, w - .47, .22, .49);
    relief(trim, k * (w / 2 - .09), 27.26, .18, 5.35, .38);
    relief(limestone, k * (w / 2 - .47), 27.26, .21, 4.5, .49);
  }
  row(side ? 15 : 8, w - 1.42, (s, i) => {
    const t = i % 2 ? 1 : -1, h = 25.54 + .23 * Math.sin(i * 2.5);
    if (side) m.turn(i % 2 ? limestone : seam, at(u + s, h, d + .44), [[.51, 0], [.28, 1.3], [.46, 2.16], [.2, 2.41], [0, 2.82]], 5);
    bar(trim, u + s, h + 1.91, d + .59, u + s + t * .68, h + 2.55, d + .65, .21);
    if (i % 3 === 0) bar(limestone, u + s - .42, h + .05, d + .73, u + s + .19, h + 3.37, d + .69, .11);
  });
}

export default (base: Sites): Sites => ({
  ...base,
  banks(add, road) {
    base.banks?.(add, road);
    // Saint-Pierre de Chaillot. Only the skyline above the mapped envelope.
    // P200s gives the side of the tower. Roof heights and setbacks are estimates.
    add([283, 710], ({ m }) => {
      m.use('felt');
      m.box(limestone, [282.5, 27.7, 711.1], [8.4, 21, 8.4], -.197);
      m.turn(limestone, [282.5, 38.1, 711.1], [[4.2, 0], [3.9, 2.2], [0, 4.1]], 8);
      m.use('satin');
      m.turn(seam, [263, 18, 697], [[9, 0], [8, 4.5], [5, 7.3], [0, 8.1]], 8);
      for (const i of sides) for (const j of sides) {
        m.turn(seam, [263 + 9 * i + 1.8 * j, 18, 697 + 9 * j - 1.8 * i], [[4.35, 0], [3, 2.8], [0, 3.9]], 8);
      }
    });
  },
  sites: base.sites.map(mark => ({ ...mark, detailedTo: 166,
    draw(site, y, parts, rings, fronts) {
      const jobs = [() => mark.draw(site, y, parts, rings, fronts)];
      const [, x, z, width, depth, , , angle] = parts[18];
      const close = site.detail > 1;
      if (close) for (const i of [0, 9, 18]) jobs.push(() => vault(site, y, parts[i], i === 18));
      for (let wall = 0; wall < 4; wall++) jobs.push(() => {
        const short = wall % 2 !== 0, span = short ? depth : width, d = (short ? width : depth) / 2;
        const f = frame(site, x, y, z, angle + wall * 90);
        const { at, box, out } = f;
        const course = (paint: Paint, h: number, t: number, reach: number) => {
          if (!short && h < 23) {
            for (const k of sides) box(paint, k * 14.9, h, d, 15.19, t, reach * 2, 'flrud');
          } else box(paint, 0, h, d, span + .52, t, reach * 2, 'flrud');
        };
        course(shade, 20.76, .68, .11);
        course(trim, 21.42, .38, .47);
        course(seam, 22.02, .21, .63);
        course(shade, 37.63, .23, .65);
        course(trim, 40.14, .19, .89);
        if (short) {
          if (close) panel(site, f, 0, 18.2, d, true);
          else box(shade, 0, 27.26, d, 18.2, 5.5, .49, 'f');
          row(5, 20.7, u => box(seam, u, 44.6, d, 3.38, 4.64, .51, 'flr'));
        } else if (close) for (const k of sides) panel(site, f, k * 14.85, 10.82, d, false);
        if (!close) return;
        // Offset notches in the continuous Greek key beneath the cornice.
        const n = Math.floor(span / .83);
        row(n, span, (u, i) => {
          if (!short && Math.abs(u) < 7.71) return;
          const step = span / n;
          const fillet = (a: number, b: number, y: number, h: number) => {
            const p = u + step * a, q = u + step * b;
            site.m.face(trim, out, at(p, y, d + .137), at(q, y, d + .137), at(q, y + h, d + .137), at(p, y + h, d + .137));
          };
          fillet(-.5, .38, 20.93, .1);
          fillet(-.5, -.38, 20.47, .46);
          fillet(.26, .38, 20.68, .25);
          fillet(-.16, .26, 20.68, .1);
          if (i % 2 === 0) box(limestone, u, 37.25, d + .47, .49, .53, .6, 'lrfd');
        });
        row(short ? 5 : 11, span - 1, u => {
          const p = (i: number, r: number, t: number) => at(u + r * Math.cos(i * Math.PI / 6), 44.68 + r * Math.sin(i * Math.PI / 6), d + t);
          for (let j = 0; j < 12; j++) {
            site.m.face(shade, out, p(j, 1.09, .41), p(j + 1, 1.09, .41), p(j + 1, .93, .57), p(j, .93, .57));
            site.m.face(trim, out, p(j, .93, .57), p(j + 1, .93, .57), p(0, 0, .84));
          }
        });
      });
      stages(site, jobs);
    },
  })),
});
