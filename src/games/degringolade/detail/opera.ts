import { hex, type Paint, type V } from '../../../cities/mason';
import type { Site } from '../../../cities/street';
import { bronze, frame, gilt, limestone, row, shade, sides, slate, trim } from '../parts/streets/architecture';
import data from '../parts/streets/data/operaSites.json';
import type { Sites } from '../parts/streets/part';
import { fixtures } from './fixtures';
import { road } from './road';

type Frame = ReturnType<typeof frame>;
const iron = hex(0x263534), ash = hex(0x776b5a), glass = hex(0x394858);
const patina = hex(0x396861), warm = hex(0xe2ccae);

// Radial stones with a deep inner return. The gap on each joint shows
// the shadow of the arch behind it. No atlas on the soffit.
function curve({ m }: Site, { at, out }: Frame, u: number, h: number, d: number, r: number, rise: number,
  width: number, depth: number, n: number, paint: Paint = limestone) {
  const point = (i: number, w: number, z: number) => {
    const a = i * Math.PI / n;
    return at(u + (r + w) * Math.cos(a), h + (rise + w) * Math.sin(a), d + z);
  };
  for (let i = 0; i < n; i++) {
    const top = .5 === (i + .5) / n, t = top ? .15 : 0;
    const a = point(i, 0, t), b = point(i + .985, 0, t);
    m.face(top ? trim : paint, out, a, b, point(i + .985, width + t, t), point(i, width + t, t));
    m.face(shade, [0, -1, 0], a, b, point(i + 1, 0, -depth), point(i, 0, -depth));
  }
}

function garnier(site: Site, y: number) {
  const { m } = site, f = frame(site, -1.54, y, -601.63, -15.9), { at, bar, box } = f;
  const close = site.detail > 1;
  row(7, 46, (u, i) => {
    const d = i === 0 || i === 6 ? .89 : 0;
    curve(site, f, u, 5.22, d + .85, 2.22, 2.19, .5, .76, close ? 15 : 7);
    for (const k of sides) {
      const x = u + k * 2.57;
      box(limestone, x, 2.78, d + .51, .72, 4.91, .76, 'lrf');
      box(trim, x, 5.24, d + .57, .92, .26, 1, 'flrud');
      if (!close) continue;
      box(shade, x, .92, d + .58, 1.04, 1.19, 1.12);
      box(trim, x, 1.47, d + .62, 1.19, .21, 1.13);
      row(7, 3.32, v => box(warm, x, 3.24 + v, d + .88, .8, .41, .15, 'lrfu'));
      // G, OS. Volutes, leaf tips and imposts at the tops of the paired shafts.
      for (const s of sides) {
        bar(gilt, x + s * .25, 17.81, d + .91, x + s * .54, 18.48, d + 1.11, .17);
        m.turn(gilt, at(x + s * .47, 18.3, d + 1.11), [[.17, 0], [.23, .23], [0, .38]], 5);
      }
      box(trim, x, 19.04, d + .66, 1.31, .34, 1.45);
    }
    if (!close) return;
    for (const v of [8.96, 10.06]) box(trim, u, v, d + 1.12, 4.32, .19, .51);
    row(10, 4.04, a => m.turn(warm, at(u + a, 9.02, d + 1.12),
      [[.15, 0], [.086, .33], [.155, .6], [.09, .9], [.16, .96]], 5));
    m.turn(gilt, at(u, 24.58, .42), [[.63, 0], [.49, .39], [.22, .43], [0, .98]], 7);
    for (const k of sides) {
      bar(gilt, u + k * 1.88, 24.51, .41, u + k * .86, 25.17, .38, .17);
      m.turn(ash, at(u + k * 1.74, 7.03, d + .58), [[.25, 0], [.34, .5], [0, .88]], 6);
    }
  });
  for (const k of sides) {
    const u = k * 19.72;
    curve(site, f, u, 20.22, 1.93, 5.1, 2.69, .42, .54, close ? 23 : 9, trim);
    for (const s of sides) {
      bar(gilt, u + s * .46, 27.59, .24, u + s * 2.19, 29.79, -.66, .37);
      if (close) row(5, 1.65, (a, i) => bar(gilt, u + s * .45, 28.63, -.4,
        u + s * (1.67 + a), 31.8 - i * .36, -.89, .2));
    }
    if (!close) continue;
    // Paired limestone groups at pavement level. No facial detail.
    for (const x of [u - 3.23 * k, u + 3.39 * k]) {
      box(shade, x, .71, 1.57, 2.08, .77, 1.61);
      box(trim, x, 1.13, 1.57, 2.29, .19, 1.76);
      for (const s of [-1, 0, 1]) {
        const a = x + s * .55, v = 1.23, scale = s ? .64 : 1;
        m.turn(s ? limestone : trim, at(a, v, 1.9 - Math.abs(s) * .29),
          [[.44, 0], [.27, scale * 1.33], [.45, scale * 2.63], [.16, scale * 2.92], [.31, scale * 3.23], [0, scale * 3.53]], 6);
        bar(trim, a, v + scale * 2.58, 1.83, a + k * .74, v + scale * (3.24 + s * .32), 2.01, .2);
      }
    }
  }
  // Lyre and crest above the roof lantern.
  for (const k of sides) {
    bar(gilt, 8, 42.4, -43, 8 + k * .99, 43.66, -42.87, .25);
    bar(gilt, 8 + k * .99, 43.66, -42.87, 8 + k * .83, 45.65, -42.74, .17);
  }
  bar(gilt, 7.16, 45.14, -42.73, 8.84, 45.14, -42.73, .14);
  const stage = frame(site, -18, y, -702, -15);
  stage.roof(slate, 0, 47, 0, 42.6, 38.5, 6.1, .84, .09);
  stage.box(patina, 0, 53.11, 0, 36.1, .42, 3.48);
  if (close) row(19, 42, u => stage.bar(patina, u, 47, 19.34, u * .84, 53.18, 1.72, .12));
}

function column(site: Site, y: number) {
  const { m } = site, f = frame(site, -188, y, -163.8, -58);
  if (site.detail < 2) return;
  // Narrow bronze lip winding in front of the cast figures on the shaft.
  const p = (i: number, dy: number, dr: number) => {
    const h = 7.81 + i * 1.33 / 18, r = 1.8 - (h - 7.8) * .009 + dr, a = i * Math.PI / 9;
    return f.at(Math.sin(a) * r, h + dy, Math.cos(a) * r);
  };
  for (let i = 0; i < 21 * 18; i++) {
    const a = i * Math.PI / 9 - 58 * Math.PI / 180, out: V = [Math.sin(a), 0, Math.cos(a)];
    m.face(patina, out, p(i, 0, .05), p(i + 1, 0, .05), p(i + 1, .07, .05), p(i, .07, .05));
    m.face(iron, out, p(i, 0, .05), p(i + 1, 0, .05), p(i + 1, -.09, 0), p(i, -.09, 0));
  }
  for (let i = 0; i < 4; i++) {
    const { bar, box, at } = frame(site, -188, y, -163.8, -58 + i * 90);
    row(5, 4.8, u => {
      bar(patina, u - .47, 5.26, 2.84, u, 4.9, 2.96, .11);
      bar(patina, u, 4.9, 2.96, u + .47, 5.26, 2.84, .11);
    });
    box(iron, 0, 1.53, 2.77, 5.46, .21, .31);
    m.turn(bronze, at(2.74, 5.56, 2.74), [[.36, 0], [.18, .52], [.33, .91], [0, 1.35]], 6);
    for (const k of sides) bar(patina, 2.74, 6.23, 2.74, 2.74 + k * .48, 6.8, 2.75, .16);
  }
}

function vendome(site: Site, y: number) {
  const { m } = site, close = site.detail > 1;
  // V4, V12b, V20, V23, VW. Windows behind the columns belong to the
  // corresponding parcel. Only build the order and roofline here.
  for (const { a: [x, z], b: [a, b], bays, widths, levels, dormers, central } of data.vendome) {
    const f = frame(site, x, y, z, Math.atan2(b - z, a - x) * 180 / Math.PI);
    const { box, at, out } = f, span = Math.hypot(a - x, b - z);
    const unit = span / bays.reduce((a, b) => a + b, 0), h = levels.at(-1)!;
    let s = 0;
    for (const v of [levels[1], h]) box(trim, span / 2, v, .48, span, .33, .69, 'fud');
    for (const [i, value] of bays.entries()) {
      const w = value * unit, u = s + w / 2;
      if (widths[i]) {
        if (!close) {
          f.panel(0, u, .05, .34, w, levels[1] - .16, warm);
          for (const j of [1, 2]) f.panel(1, u, levels[j] + .37, .35, widths[i], levels[j + 1] - levels[j] - .65, warm);
        } else {
          box(limestone, s + .04, (h + levels[1]) / 2, .42, .46, h - levels[1], .53, 'lrf');
          for (const v of [levels[1] + .35, h - .58]) box(trim, s + .04, v, .53, .74, .45, .76, 'lrfud');
          box(shade, u, h - .22, .48, w, .2, .34, 'fd');
        }
        if (w > 2.12 && !(central && span > 9)) {
          const round = dormers[i] === 'o' || i % 2 === 1, r = round ? .52 : .69;
          const height = round ? 1.38 : 2.22;
          box(warm, u, h + height / 2, .36, 1.81, height, .79, 'lrfu');
          box(shade, u, h + .12, .52, 2.03, .22, .87, 'lrfu');
          if (round && close) {
            const p = (j: number) => at(u + Math.cos(j * Math.PI / 5) * r, h + 1.19 + Math.sin(j * Math.PI / 5) * r, .79);
            for (let j = 0; j < 10; j++) m.face(glass, out, p(j), p(j + 1), at(u, h + 1.19, .78));
          } else box(glass, u, h + height * .53, .78, r * 1.69, height * .79, .08, 'f');
          if (close) curve(site, f, u, h + height - .22, .89, r + .03, .57, .28, .5, 7, trim);
        }
      }
      s += w;
    }
    if (central && span > 9) f.peak(limestone, span / 2, h, .93, span / 2, 2.69);
  }
}

// RM, RL. Three closely grouped bays between two wider outer axes.
function marsan(site: Site, y: number) {
  const { m } = site, f = frame(site, 29.9, y, 275.35, -154.1);
  const { box, at, roof, peak } = f, close = site.detail > 1;
  roof(slate, 0, 27.84, -12.18, 24.54, 25.4, 10.95, .49, .58);
  box(slate, 0, 38.91, -12.18, 12.31, .44, 14.97);
  for (const k of sides) for (const s of sides) {
    const u = k * (s < 0 ? 9.51 : 5.97), d = s < 0 ? -19.12 : -3.46;
    box(limestone, u, 33.22, d, 1.61, 12.18, 1.96);
    box(ash, u, 38.88, d, 1.84, 1.34, 2.14);
    for (const h of [36.61, 39.65]) box(trim, u, h, d, 2.26, .36, 2.38);
  }
  for (const h of [1.25, 8.13, 15.15, 23.3, 27.96]) {
    box(shade, 0, h - .32, .36, 22.12, .46, .98, 'lfdr');
    box(trim, 0, h, .52, 22.39, .39, 1.45);
  }
  for (const u of [-8.15, -3.48, 0, 3.48, 8.15]) {
    for (const v of [1.33, 9.44, 16.42, 24.23]) {
      const tall = v > 24 ? 2.15 : 4.83;
      box(glass, u, v + tall / 2, .63, 2.03, tall, .18, 'f');
      for (const k of sides) box(warm, u + k * 1.24, v + tall / 2, .72, .41, tall + .43, .64, 'lrf');
      if (!close) continue;
      box(ash, u, v + tall * .65, .74, 2.12, .13, .13);
      box(ash, u, v + tall / 2, .74, .1, tall, .1);
      box(trim, u, v + tall + .29, .86, 2.91, .32, .82);
      if (v < 2) curve(site, f, u, v + tall, .94, 1.02, 1.13, .55, .59, 9);
    }
  }
  peak(limestone, 0, 28.05, .89, 5.67, 3.75);
  curve(site, f, 0, 28.06, 1.29, 5.38, 2.79, .55, .67, 17, trim);
  if (close) {
    row(3, 9.24, u => f.panel(3, u, 26.26, 1.31, 1.3, 1.3));
    row(9, 8.43, u => m.turn(warm, at(u, 28.27, 1.08),
      [[.55, 0], [.32, .98], [.65, 1.41], [0, 3.34 - Math.abs(u) * .52]], 5));
    row(7, 16, u => f.panel(3, u, 33.24, -1.76, .72, .83));
    for (const k of sides) {
      for (const v of [8.24, 15.28]) m.turn(warm, at(k * 5.76, v, .51),
        [[.85, 0], [.73, .52], [.41, 1.09], [.5, 5.6], [.97, 6.09], [.97, 6.6]], 7);
    }
  }
  // Return facing the garden. Follow the two steps in the wall mapped at
  // the north-west corner. The high roof continues around this side.
  const west = frame(site, 10.55, y, 282.95, 115.85);
  for (const h of [1.25, 8.13, 15.15, 23.3, 27.96]) {
    west.box(shade, 0, h - .27, .28, 27.31, .38, .74, 'fud');
    west.box(trim, 0, h, .49, 27.34, .34, 1.22);
  }
  west.peak(warm, 0, 28.1, .31, 5.56, 3.71);
  curve(site, west, 0, 28.14, .6, 5.23, 2.65, .48, .61, 13);
  for (const u of [-10.21, -3.58, 0, 3.58, 10.21]) {
    for (const v of [1.28, 9.24, 16.34, 24.12]) {
      const h = v > 24 ? 2.82 : 5.62;
      west.panel(v < 2 ? 0 : 1, u, v, .38, 2.98, h, warm);
      if (close) for (const k of sides) west.box(limestone, u + k * 1.44, v + h / 2, .36, .33, h + .41, .6, 'lrf');
    }
  }
  for (const k of sides) {
    west.box(warm, k * 6.71, 15.54, .36, 1.86, 14.84, .89);
    west.box(limestone, k * 6.71, 23.03, .59, 2.32, .54, 1.13);
  }
  // Long frontage on Rivoli. Keep the Louvre's high first storey and
  // regularly recessed window axes when its district changes level.
  for (const [x, z, span, count] of [[97, 308.8, 67.93, 14], [222, 370, 139.2, 29]]) {
    const wing = frame(site, x, y, z, -153.94);
    for (const v of [8.1, 15.12, 23.48]) wing.box(trim, span / 2, v, .44, span, .37, .91, 'fud');
    row(count, span, a => {
      const u = a + span / 2;
      for (const v of [1.57, 9.51, 16.63]) {
        wing.panel(v < 2 ? 0 : 1, u, v, .49, 2.81, 5.66, warm);
        if (close) for (const k of sides) wing.box(limestone, u + k * 1.62, v + 2.83, .51, .46, 5.74, .54, 'lrf');
      }
      if (close) wing.box(shade, u, 22.54, .6, 3.49, .27, .71, 'fud');
    });
  }
}

// J / RY2. Equestrian silhouette in the open space in front of the pavilion.
// The horse's long axis follows the existing pedestal. Proportions estimated.
function equestrian(site: Site, y: number) {
  const { m } = site, f = frame(site, 13.69, y + 2.78, 235.74, 116);
  const { at, bar, box, out } = f;
  box(ash, 0, .06, 0, 3.82, .29, 1.97);
  box(limestone, 0, -.12, 0, 4.12, .17, 2.12);
  m.use('satin');
  // Connect elliptical cross-sections, from croup to shoulder.
  const section = (u: number, v: number, h: number, w: number) => Array.from({length: 10},
    (_, i) => at(u, v + Math.cos(i * Math.PI / 5) * h, Math.sin(i * Math.PI / 5) * w));
  const rings = [section(-1.46, 1.85, .13, .12), section(-1.07, 1.78, .66, .49), section(-.21, 1.67, .59, .52),
    section(.67, 1.84, .69, .49), section(1.01, 2.11, .32, .21)];
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < 10; i++) {
    const k = (i + 1) % 10, a = rings[j - 1], b = rings[j], s = Math.sin((i + .5) * Math.PI / 5);
    m.face(gilt, [out[0] * s, Math.cos((i + .5) * Math.PI / 5), out[2] * s], a[i], a[k], b[k], b[i]);
  }
  bar(gilt, .56, 1.89, 0, 1.23, 2.85, 0, .63);
  bar(gilt, 1.14, 2.89, 0, 1.89, 2.43, 0, .4);
  bar(gilt, -1.28, 2.01, 0, -1.72, .46, 0, .22);
  for (const k of sides) {
    bar(gilt, 1.26, 2.88, .13 * k, 1.23, 3.27, .21 * k, .08);
    bar(gilt, -.98, 1.76, .31 * k, -1.08 + k * .18, .87, .33 * k, .27);
    bar(gilt, -1.08 + k * .18, .87, .33 * k, -1.05 + k * .53, .16, .33 * k, .16);
    bar(gilt, .61, 1.76, .34 * k, .86 + k * .23, .99 + k * .17, .35 * k, .22);
    bar(gilt, .86 + k * .23, .99 + k * .17, .35 * k, .72 + k * .49, .35 + k * .18, .36 * k, .14);
    bar(gilt, -.17, 2.35, .33 * k, .31, 1.91, .54 * k, .21);
    bar(gilt, .31, 1.91, .54 * k, .09, 1.22, .55 * k, .18);
  }
  m.turn(gilt, at(-.17, 2.16), [[.4, 0], [.24, .46], [.37, 1.09], [.14, 1.19], [.23, 1.44], [0, 1.69]], 7);
  bar(gilt, 0, 3.16, .22, .47, 4.03, .58, .13);
  bar(gilt, 0, 3.19, -.26, .71, 2.58, -.39, .14);
  bar(gilt, .39, 1.18, .54, .65, 6.56, .54, .07);
  m.face(gilt, out, at(.63, 6.41, .54), at(-.52, 6.27, .29), at(-.46, 5.29, .29), at(.58, 5.43, .54));
  m.face(gilt, out, at(-.52, 6.27, .29), at(-1.19, 6.02, .74), at(-1.07, 5.16, .74), at(-.46, 5.29, .29));
}

// Place de l'Opéra, facing south. OSM w54730713 and r547503.
// Follow the short chords of the mapped rotunda. Heights, grouping of
// the shop windows and the projection of the galleries are estimates.
function paix(site: Site) {
  const { m, detail } = site;
  const corner = [[12.1,-445.3],[12.8,-446.6],[14.2,-448.2],[15.7,-449.2],[18.2,-449.9],
    [20.1,-449.8],[22.1,-449.2],[24,-448.1],[25.3,-446.4],[26,-445],[26.5,-443.1]];
  for (let i=1; i<corner.length; i++) {
    const [x,z] = corner[i-1], [a,b] = corner[i];
    const f = frame(site,(x+a)/2,0,(z+b)/2,Math.atan2(z-b,x-a)*180/Math.PI);
    const w = Math.hypot(x-a,z-b);
    // A projecting shop surround, balcony line and parapet visible
    // before the individual bays come into the nearer districts.
    f.box(iron,0,3.58,.18,w+.08,.42,.32,'uf');
    f.box(warm,w/2,1.76,.14,.14,3.48,.24,'flr');
    for (const h of [6.69,18.22]) {
      f.box(shade,0,h-.14,.23,w+.13,.41,.54,'ufd');
      f.box(trim,0,h+.04,.32,w+.19,.16,.68,'uf');
      f.box(iron,0,h+.56,.59,w+.25,.68,.11,'uf');
      if (detail>1) row(5,w+.22,u=>f.box(ash,u,h+.54,.67,.053,.62,.07,'f'));
    }
    f.box(trim,0,21.06,.28,w+.2,.35,.58,'ufd');
    if (i%2) {
      f.box(warm,0,21.95,.27,1.32,1.6,.45,'uflr');
      f.box(glass,0,21.97,.52,.88,1.2,.08,'f');
      f.peak(slate,0,22.74,.61,.87,.64);
    }
  }
  // Arcades beside the entrance to rue de la Paix. The pale lower
  // edge and turquoise shade sit under the springing of the vaults.
  const gallery = (x: number, z: number, a: number, b: number, count: number) => {
    const f = frame(site,(x+a)/2,0,(z+b)/2,Math.atan2(z-b,x-a)*180/Math.PI);
    const w = Math.hypot(a-x,b-z), pitch = w/count;
    m.use('stone');
    for (const h of [5.59,14.86,19.29]) {
      f.box(shade,0,h-.15,.34,w+.12,.38,.7,'ufd');
      f.box(trim,0,h+.08,.38,w+.2,.18,.84,'uf');
      if (h<19) f.box(iron,0,h+.63,.72,w+.19,.67,.1,'uf');
    }
    row(count,w,(u,i)=>{
      const r=pitch*.4;
      f.box(limestone,u-pitch/2,1.66,.31,pitch*.2,3.43,.6,'flr');
      f.box(trim,u-pitch/2,3.3,.35,pitch*.25,.28,.75,'ufd');
      curve(site,f,u,3.31,.59,r,1.58,.28,.36,detail>1?9:5);
      if (!i || i===2) {
        const cloth=hex(0x268d85);
        m.face(cloth,f.out,f.at(u-r,3.1,.64),f.at(u+r,3.1,.64),f.at(u+r,2.51,2.16),f.at(u-r,2.51,2.16));
        f.box(cloth,u,2.4,2.16,2*r,.26,.094,'uf');
        f.box(trim,u,2.29,2.18,2*r,.048,.12,'f');
      }
    });
  };
  gallery(-37.9,-483.5,-2.1,-492.8,9);
  gallery(-2.1,-492.8,.6,-483,3);
  gallery(.6,-483,3,-474.6,2);
}

const views = [[0,930], [820,1575], [935,1528]];
const stripes = [172,198,336,496,613,687,793,848,884,963,1123,1364,1512,1679,1776,1889,1935,2045,2133,2151];

export default (base: Sites): Sites => ({
  ...base,
  // Palais du Louvre, OSM relation 3262297. The camera stays outside
  // and below the eaves. Avoid tessellating the courtyards and the
  // horizontal cap of the entire palace at each district change.
  // Marsan and the two long galleries have their own model below. The
  // arcade on the opposite side would otherwise mask these lower bays.
  envelope({ m }, index, b, y, ground) {
    if (index !== 229) return false;
    const ring = b.rings[0], wall = hex(b.wall), roof = hex(b.roof);
    const top = y + b.height, eaves = top - b.rise;
    m.use('felt');
    for (let i = 0; i < ring.length; i++) {
      const [x,z] = ring[i], [u,v] = ring[(i+1)%ring.length];
      const out: V = [v-z,0,x-u];
      m.face(wall,out,[x,ground-.1,z],[u,ground-.1,v],[u,eaves,v],[x,eaves,z]);
      if (eaves < top) m.face(roof,out,[x,eaves,z],[u,eaves,v],[u,top,v],[x,top,z]);
    }
    return true;
  },
  banks(add, path) {
    base.banks?.(add, path);
    // Keep both returns visible across the square, before the individual
    // parcels at the start of the next street enter the district cache.
    add([0,-492.8],paix);
  },
  fixtures: fixtures(({ height, at: [x,z] }) => {
    if (height===6) return [27,-.583];
    if (x > -365 && x < -28 && Math.abs(z-.49*x-256.8)<1.35) return [28,-Math.atan(.49)];
    if (x>0 && x<43 && z< -484 && z> -564) return [32,.276];
    if (Math.hypot(x-52.08,z+507.22)<.5) return [33,.276];
    return undefined;
  }),
  paving: s => s>1155 && s<1345 ? 'square' : 'plain',
  surface(...args) {
    const width=args[1][2], station=args[5];
    road(...args, {
      stripes, cycle:width===3, parking:width===11 || width===9,
      widening: station>2059 && station<2225,
      // The central refuge on the avenue and the offset split beside the arcades.
      fork: width===12 ? {lane:2,at:445,spread:.073,shift:0} :
        width===9 ? {lane:1,at:1473,spread:.054,shift:1.17} : undefined,
    });
  },
  sites: [
    // The avenue and the rue de la Paix run back towards one another.
    // A radius alone draws Garnier behind the whole of the intervening
    // block, and Vendôme through the opposite side of the avenue.
    ...base.sites.map((mark, i): Sites['sites'][number] => ({ ...mark, detailedTo: [137, 91, 99][i],
      spans: [views[i]],
      draw(site, y, parts, rings, fronts) {
        if (i === 2) return vendome(site, y);
        mark.draw(site, y, parts, rings, fronts);
        if (i === 0) garnier(site, y);
        else column(site, y);
      },
    })),
    { at: [29.9, 275.35], spans: [[1500,2120]], detailedTo: 126, draw: marsan },
    { at: [13.69, 235.74], spans: [[1750,2110]], detailedTo: 84, draw: equestrian },
  ],
});
