import { chance, dim, hex, mix, type Paint, type V } from '../../../cities/mason';
import type { Site } from '../../../cities/street';
import { frame, row, sides } from '../parts/streets/architecture';
import { building } from '../parts/streets/building';
import type { Building, Front, Point } from '../parts/streets/layout';
import type { Sites } from '../parts/streets/part';
import { prepareSheet, texture } from '../parts/streets/surfaces';
import { court } from './court';
import type { avenues } from './avenues';
import type { fixtures as cast } from './fixtures';

type Drawing = [...Front, flags: number, stacks: number, fronts?: number[][]];
export interface Elevations {
  version: number;
  id: string;
  rows: (Drawing[] | null)[];
  horizon?: number[][];
  objects?: number[][];
  exits?: number[][];
  bases?: Record<number,number[]>;
  grids?: Sites['grids'];
  islands?: Point[][];
  stairs?: number[][];
  fences?: Point[][];
  hedges?: Point[][];
  garden?: Point[];
  colours?: number[][];
  lap?: number;
  sectors?: number;
}

const iron = hex(0x263339), wood = hex(0x354740), brass = hex(0xc3a063), ash = hex(0x625d57);
const white = hex(0xfff6e4), glass = hex(0x405364);
const up: V = [0, 1, 0];
const divide = (span: number, weights: number[]) => {
  const unit = span / weights.reduce((a, b) => a + b);
  let at = 0;
  return weights.map(w => { const start = at; at += unit * w; return [start, at, (at + start) / 2] });
};

/** The existing closed shell is the back of the reveals. A return at the head,
 * sill and both jambs meets the stone face. Shade on these planes is baked.
 * Far streets share one atlas with the trees. Never bind a second atlas here. */
export function facade(site: Site, b: Building, y: number, f: Drawing, finish?: number[]) {
  const { m } = site, [edge, bays, widths, levels, heads, balconies, shop, door, dormers, flags, stacks, fronts] = f;
  const ring = b.rings[0], [x, z] = ring[(edge + 1) % ring.length], [a, c] = ring[edge];
  const span = Math.hypot(a - x, c - z), angle = Math.atan2(c - z, a - x);
  const { at, box, bar, out } = frame(site, x, y, z, angle * 180 / Math.PI);
  const measured = !!(flags & 4), street = !!(flags & 8);
  // The district can be next to the driver while the pavilion assigned
  // to it is still across >53 m of roadway, walks and private garden.
  const acrossGarden = !!(flags & 524288);
  const detail = !street && !measured ? 0 : acrossGarden && site.detail===3 ? 2 : site.detail;
  const close = detail === 3, marble = finish ? hex(b.wall) : mix(hex(b.wall), white, .1 + .3 * chance(...ring[0]));
  const light = mix(marble, white, .64), shadow = dim(marble, finish ? .48 : .65), roof = hex(b.roof);
  const joinery = finish ? hex(finish[2]) : iron;
  const canvas = flags & 8192 ? hex(0x783345) : finish ? hex(finish[3]) : light;
  const h = levels.at(-1)!, rise = b.height - h;
  const axes = divide(span, bays);
  const twoStoreys = !!(flags & 256) && shop.length && levels.length > 2;
  const oval = (u: number, v: number, d: number, rx: number, ry: number, paint: Paint) => {
    const p = (i: number, scale: number) => at(u + rx * scale * Math.cos(i * Math.PI / 6),
      v + ry * scale * Math.sin(i * Math.PI / 6), d + (1 - scale) * .36);
    for (let i = 0; i < 12; i++) {
      m.face(light, out, p(i, 1), p(i + 1, 1), p(i + 1, .76), p(i, .76));
      m.face(paint, out, p(i, .76), p(i + 1, .76), at(u, v, d + .03));
    }
  };
  const pane = (tint: Paint, l: number, r: number, bottom: number, top: number, d: number) => {
    m.face(tint, out, at(l, bottom, d), at(r, bottom, d), at(r, top, d), at(l, top, d));
  };
  // Lateral closures stay behind the course on either side at corners.
  const ledge = (u: number, w: number, high: number, depth: number, thick: number) => {
    const l = u - w / 2, r = u + w / 2;
    m.face(shadow, [0, -1, 0], at(l, high - thick, .01), at(r, high - thick, .01), at(r, high, depth), at(l, high, depth));
    pane(light, l, r, high, high + thick, depth);
    if (close) m.face(light, up, at(l, high + thick, depth), at(r, high + thick, depth), at(r, high + thick, 0), at(l, high + thick, 0));
  };
  // Keep the base and the projecting silhouette of the awning in the
  // middle distance, even if the triangle budget drops a district a tier.
  if (finish && site.detail < 2 && !acrossGarden) {
    if (!street || (!shop.length && door < 0)) return;
    m.use('matte');
    const v = levels[1] * .83;
    if (shop.length) {
      const trim = flags & 1024 ? shadow : joinery;
      if (!fronts) pane(trim,0,span,0,v+.41,.055);
      for (const [i,[a,b]] of divide(span,shop).entries()) {
        const shade = fronts?.[i][1];
        if (fronts) pane(hex(fronts[i][0]),a,b,0,v+.41,.055);
        const inset = (b-a) * (flags & 1024 ? .19 : .076);
        pane(i===door ? joinery : white,a+inset,b-inset,.25,v,.084);
        if (i!==door) texture(m,899+i%3*42,722,38,43);
        if (shade) {
          m.face(hex(shade),out,at(a,v,.11),at(b,v,.11),at(b,v-.66,1.65),at(a,v-.66,1.65));
          pane(hex(shade),a,b,v-.96,v-.66,1.65);
        }
      }
      if (!fronts && (flags & 32)) {
        m.face(canvas, out, at(0,v,.11), at(span,v,.11), at(span,v-.66,1.65), at(0,v-.66,1.65));
        pane(canvas,0,span,v-.95,v-.66,1.65);
      }
    } else if (door >= 0) {
      const u=axes[door][2], w=widths[door]*.53;
      pane(joinery,u-w,u+w,0,v,.071);
    }
    return;
  }
  if (rise > .2) {
    m.use('satin');
    m.face(roof, out, at(0, h, .39), at(span, h, .39), at(span, b.height, .02), at(0, b.height, .02));
    texture(m, 898, 8, 124, 120);
    if (detail > 1) for (const u of [0, span]) {
      const k = u ? 1 : -1;
      m.face(roof, [k * Math.cos(angle), 0, k * Math.sin(angle)], at(u, h, 0), at(u, h, .39), at(u, b.height, 0));
    }
  }
  m.use('matte');
  if (detail < 2 && (!measured || acrossGarden)) {
    // Up to three bays by six storeys per distant quad.
    for (let i = 0; i < bays.length; i += 3) for (let j = 0; j < levels.length - 1; j += 6) {
      const end = Math.min(axes.length, i + 3), top = Math.min(levels.length - 1, j + 6);
      pane(marble, axes[i][0], axes[end - 1][1], levels[j], levels[top], .027);
      texture(m, 1, 1, (end - i) * 128 - 2, (top - j) * 128 - 2);
    }
    if (!detail) return;
  } else for (let j = 0; j < levels.length - 1; j++) {
    if (j === 1 && twoStoreys) continue;
    const next = !j && twoStoreys ? 2 : j + 1;
    const retail = j === 0 && shop.length > 0, bottom = levels[j], tall = levels[next] - bottom;
    const pieces = retail ? divide(span, shop) : axes;
    // Reserve the third row of reveals for documented fronts. In the
    // middle distance keep the shop interiors, arches and silhouettes.
    const deep = detail >= 2 && (!j || close && (j < 2 || measured && (j < 3 || !finish)) ||
      measured && j === 1 && !!(flags & 16));
    const darkShop = retail && !!(flags & 65536);
    const gallery = !j && deep && !!(flags & 1024) && !!(flags & 1);
    const face = gallery ? 1.24 : deep ? (finish && !j ? .31 : .235) : .063;
    const painted = finish && retail && !gallery && !darkShop && !(flags & 1);
    const surround = painted ? joinery : marble;
    const sill = bottom + tall * (retail ? .035 : .15), top = bottom + tall * .84;
    for (const [i, [l, r, u]] of pieces.entries()) {
      const store = retail ? fronts?.[i] : undefined;
      const coat = store ? hex(store[0]) : surround;
      const entrance = !j && door === i, blind = !retail && heads[i] === 'a';
      const w = Math.min((r - l) * .89, retail ? (r - l) * .84 : widths[i]);
      if (w < .08 || blind) {
        pane(blind ? dim(marble, .9) : marble, l, r, bottom, bottom + tall, face);
        continue;
      }
      const foot = entrance ? bottom + .03 : sill, lo = u - w / 2, hi = u + w / 2;
      const arch = deep && ((!j && flags & 1) || (j === 1 && flags & 16) ||
        (!j && (!retail || entrance) && heads[i] === 'b'));
      const bow = arch ? Math.min(w * .5, tall * .32) : 0;
      const timber = flags & 2048 ? hex(0x815134) : flags & 4096 ? hex(0x225168) : flags & 128 ? hex(0x212431) : finish ? joinery : wood;
      const colour = entrance ? timber : retail && gallery ? dim(white, .73) : white;
      pane(colour, lo, hi, foot, top, .036);
      if (!entrance) {
        if (retail) texture(m, 899 + i % 3 * 42, 722, 38, 43);
        else texture(m, 35 + i % 3 * 128, 22 + j % 6 * 128, 56, 85);
      }
      if ((flags & 262144) && j > 0 && j <= 3) {
        const d = face + .61;
        m.face(canvas,out,at(lo,top,face),at(hi,top,face),at(hi,top-.26,d),at(lo,top-.26,d));
        pane(dim(canvas,.73),lo,hi,top-.4,top-.26,d);
      }
      if (!deep) continue;
      pane(coat, l, lo, bottom, bottom + tall, face);
      pane(coat, hi, r, bottom, bottom + tall, face);
      pane(coat, lo, hi, bottom, foot, face);
      const spring = top - bow;
      for (const side of sides) {
        const t = u + side * w / 2;
        const normal: V = [-side * Math.cos(angle), 0, -side * Math.sin(angle)];
        m.face(painted ? dim(coat,.57) : side > 0 ? shadow : dim(marble, .73), normal, at(t, foot, .036), at(t, foot, face), at(t, spring, face), at(t, spring, .036));
        if (close && j < 4 && !gallery) {
          if (flags & 2 && j) {
            box(dim(white, .89), t + side * .21, (foot + top) / 2, .28, .37, top - foot, .08, 'lrf');
            for (let k = 1; k < 5; k++) {
              const v = foot + k * (top - foot) / 5;
              pane(shadow, t + side * .21 - .17, t + side * .21 + .17, v, v + .027, .33);
            }
          }
          else pane(painted ? dim(coat,1.37) : light, t - .058, t + .058, foot, spring, face+.024);
        }
      }
      const n = arch ? (close ? 8 : 6) : 1;
      const curve = (k: number) => [u - Math.cos(k * Math.PI / n) * w / 2, spring + bow * Math.sin(k * Math.PI / n)];
      for (let k = 0; k < n; k++) {
        const [p, left] = curve(k), [q, right] = curve(k + 1);
        m.face(coat, out, at(p, left, face), at(q, right, face), at(q, bottom + tall, face), at(p, bottom + tall, face));
        m.face(shadow, [0, -1, 0], at(p, left, face), at(q, right, face), at(q, right, .035), at(p, left, .035));
        if (arch) {
          const border = (x: number, h: number) => at(x + (x - u) * .09, h + (h - spring) * .11, face + .059);
          m.face(k === n/2-1 ? white : light, out, at(p, left, face + .052), at(q, right, face + .052), border(q, right), border(p, left));
        }
      }
      if (gallery) {
        const edge = Math.max(.16, (r - l - w) / 2);
        box(light, l + edge * .5, spring, face, edge * 1.76, .17, .32, 'lrfud');
        box(shadow, l + edge * .5, .27, face, edge * 1.17, .53, .15, 'lrfu');
        ledge(u, r - l, bottom + tall - .14, face + .17, .14);
        if (close && balconies[0]?.[0]===1) row(6,r-l,p=>{
          box(marble,u+p,bottom+tall-.29,face+.074,.21,.27,.26,'flrd');
        });
        if (close && w > 1.7) {
          const height = Math.min(top - .6, spring + .22);
          box(iron, u, (height + top) / 2, .86, .05, top - height, .05);
          m.turn(iron, at(u, height, .86), [[.07, -.72], [.26, -.18], [.33, -.13], [.04, .01]], 5);
          m.turn(hex(0xffe4aa), at(u, height, .86), [[.13, -.65], [.26, -.2]], 5);
          for (const s of sides) box(iron, u + s * .18, height - .43, 1.01, .043, .5, .04, 'f');
        }
      }
      if (retail || entrance) {
        const tint = entrance ? brass : iron;
        // Dark stone and low brass rails under the windows on rue de la Paix.
        if (darkShop) {
          const black = hex(0x27262a);
          pane(black, l, lo, bottom, top, face+.02);
          pane(black, hi, r, bottom, top, face+.02);
          box(black, u, top + .15, .24, r - l, .33, .3, 'fud');
          box(brass, l + .11, top, .32, .23, .25, .21, 'lrf');
          if (!entrance) {
            box(black, u, .39, .2, w, .78, .29, 'fu');
            for (const h of [.16, .68]) pane(brass, lo, hi, h, h + .033, .36);
            if (close) row(8, w, p => pane(brass, u + p - .016, u + p + .016, .16, .69, .36));
          }
        }
        if (painted) {
          box(dim(coat,1.31), u, top+.12, .37, r-l, .28, .23, 'fud');
          if (!entrance) {
            box(dim(coat,.78),u,.235,.22,w,.47,.28,'fu');
            pane(brass,lo,hi,.39,.435,.363);
            if (close) {
              const glow = hex(0xeabf89);
              box(glow,u,.63,.133,w*.82,.21,.124,'fud');
              for (const s of sides) box(dim(white, .86),u+w*s*.237,1.03,.094,w*.27,.64,.09,'lrfu');
            }
          }
        }
        for (const v of [foot + .21, spring - .44]) box(tint, u, v, .1, w, .085, .09, 'fu');
        box(tint, u, (foot + spring) / 2, .093, .085, spring - foot, .1, 'lrf');
        if ((retail && (store ? store[1] : flags & 32)) || (entrance && (flags & 64))) {
          const canopy = entrance && (flags & 64);
          for (const v of twoStoreys ? [levels[1] - .31, top] : [top]) {
            const fall = canopy ? .18 : .68, reach = canopy ? 1.8 : finish ? 1.77 : 1.14;
            const half = canopy ? w * .91 : finish ? (r-l)*.494 : w / 2;
            const fabric = store?.[1] ? hex(store[1]) : canvas;
            m.face(canopy ? hex(0x8c9da3) : fabric, out, at(u - half, v, face), at(u + half, v, face),
              at(u + half, v - fall, reach), at(u - half, v - fall, reach));
            box(canopy ? iron : fabric, u, v - fall - (canopy ? 0 : .12), reach, half * 2, canopy ? .13 : .29, .09);
            if (finish && !canopy) {
              pane(mix(fabric,white,.6),u-half,u+half,v-fall-.24,v-fall-.19,reach+.055);
              if (close) for (const side of sides) bar(iron,u+side*half,v-1.12,face,u+side*half,v-fall,reach,.051);
            }
            if (canopy) row(9, half * 2, p => bar(iron, u + p, v, face, u + p, v - fall, reach, .061));
          }
        }
        if (entrance && flags & 128) {
          const v = top + .43, r = Math.min(.49, w * .32);
          box(marble, u, v, .29, w + .31, 1.12, .12, 'f');
          oval(u, v, .42, r, r * 1.16, heads[i] === 'p' ? iron : shadow);
          if (heads[i] !== 'p') oval(u, v, .51, r * .61, r * .71, marble);
          box(light, u, top + .08, .38, w + .52, .17, .46);
          for (const side of sides) {
            const x = u + side * (w / 2 + .16);
            box(light, x, v / 2, .31, .27, v, .28, 'lrf');
            box(shadow, x, .47, .32, .33, .86, .36);
            box(marble, x, v, .36, .36, .42, .42);
            if (!close) continue;
            // Curved consoles under the upper sill and leaves flanking
            // the cartouche. The shell is hidden behind this extra frame.
            for (let k = 0; k < 5; k++) {
              const t = k * Math.PI / 10;
              const p = u + side * ((w / 2 + .16) * Math.cos(t));
              const q = v + .68 * Math.sin(t);
              m.turn(k % 2 ? marble : light, at(p, q, .45), [[.14, -.16], [.17, 0], [.04, .18]], 5);
            }
            for (const d of [.7, 1.79]) {
              const p = u + side * w * .236, t = Math.min(.52, w * .34);
              box(dim(timber, 1.48), p, d, .149, t, .91, .08, 'lrfu');
              box(timber, p, d, .191, t * .84, .77, .075, 'lrfu');
            }
            box(brass, u + side * w * .245, .12, .19, w * .45, .12, .18, 'fu');
            box(brass, u + side * w * .245, .98, .25, .25, .05, .08);
          }
        }
        if (entrance && close) for (const side of sides) {
          box(dim(timber, .68), u + side * w * .245, foot + .75, .1, .39 * w, 1.2, .094);
          box(brass, u + side * .14, foot + 1, .18, .05, .34, .09);
          if (flags & 4096) box(brass, u + side * w * .245, foot + .31, .17, w * .38, .52, .05, 'f');
          if (arch) for (let a = 1; a < 5; a++) {
            const t = a * Math.PI / 10;
            bar(iron, u, spring, .11, u + side * w * .5 * Math.cos(t), spring + bow * Math.sin(t), .11, .04);
          }
        }
      } else {
        ledge(u, w + .24, foot, .37, .075);
        if (flags & 131072) {
          box(iron, u, foot + .11, .43, w, .24, .32, 'flrd');
          box(hex(0x465037), u, foot + .29, .44, w + .02, .23, .39, 'flru');
          if (close) row(6, w, (p, k) => box(k % 2 ? hex(0xbb4949) : hex(0x9b3336),
            u + p, foot + .33 + Math.sin(k + i) * .07, .63, .21, .13, .16, 'fud'));
        }
        if (close && j < 4) {
          box(light, u, (foot + top) / 2, .088, .063, top - foot, .08, 'lrf');
          box(light, u, top - .56, .09, w, .071, .08, 'fud');
          if (j === 2 && 'pb'.includes(heads[i])) for (const k of sides)
            bar(light, u + k * w * .59, top + .1, .36, u, top + (heads[i] === 'p' ? .52 : .28), .36, .14);
        }
      }
    }
    if (j === 0 || close) ledge(span / 2, span, levels[next] - .12, .35, .098);
    if (finish && (j === 0 || close))
      pane(dim(surround,.65),0,span,levels[next]-.32,levels[next]-.18,face+.011);
  }
  ledge(span / 2, span, h - .14, .49, .17);
  if (close) {
    ledge(span / 2, span, h - .42, .38, .07);
    if (measured) row(Math.floor(span / .51), span, u => box(light, span / 2 + u, h - .29, .34, .17, .21, .22, 'fd'));
  }
  if (detail > 1 && (flags & 512) && axes.length >= 3 && levels.length >= 5) {
    const foot = levels[2], top = levels[4] - .39;
    for (const u of [.29, axes[0][1], axes.at(-1)![0], span - .29]) {
      box(light, u, (foot + top) / 2, .34, .52, top - foot, .24, 'lrf');
      box(marble, u, foot + .26, .4, .76, .47, .34);
      box(light, u, top, .38, .79, .47, .46);
      row(5, .47, p => pane(shadow, u + p - .014, u + p + .014, foot + .5, top - .24, .47));
    }
  }
  for (const [j, start, end] of balconies) {
    const inset = start === end ? Math.max(0, (axes[start][1] - axes[start][0] - widths[start] - .53) / 2) : 0;
    const l = axes[start][0] + inset, r = axes[end][1] - inset, w = r - l, u = (r + l) / 2, v = levels[j];
    const depth = j===1 && flags & 1024 ? 1.34 : .78;
    ledge(u, w, v, depth+.05, .124);
    const rail = flags & 16384 ? light : iron;
    pane(rail, l, r, v + .94, v + 1.04, depth);
    if (detail < 2) continue;
    pane(iron, l, r, v + .22, v + .27, depth);
    const n = Math.ceil(w / (close && j < 4 ? .21 : .67));
    row(n, w, p => {
      const x = u + p;
      const radius = flags & 16384 ? .076 : .027;
      pane(rail, x - radius, x + radius, v + .13, v + .96, depth);
    });
    if (close && j < 4) for (const x of [l, r]) {
      box(iron, x, v + .98, depth/2+.11, .08, .07, depth-.18);
      box(iron, x, v + .54, depth-.02, .08, .9, .08);
    }
  }
  if ((detail < 2 && !acrossGarden) || rise < 1.4) return;
  axes.forEach(([l, r, u], i) => {
    if (dormers[i] === '-' || r - l < 1.3) return;
    const w = Math.min(1.32, (r - l) * .72), tall = Math.min(1.85, rise - .46);
    if (!close) {
      // Keep the dark opening and its hood above the roof break. The
      // moulded returns are smaller than a pixel from across a square.
      pane(marble,u-w*.5,u+w*.5,h,h+tall,.57);
      pane(glass,u-w*.37,u+w*.37,h+.17,h+tall-.12,.6);
      if (dormers[i] === 'p' || dormers[i] === 'b')
        m.face(light,out,at(u-w*.58,h+tall,.6),at(u+w*.58,h+tall,.6),at(u,h+tall+.28,.6));
      else pane(roof,u-w*.58,u+w*.58,h+tall,h+tall+.15,.6);
      return;
    }
    box(marble, u, h + tall / 2, .3, w, tall, .54, 'lrfu');
    if (dormers[i] === 'o') oval(u, h + tall * .58, .596, w * .43, w * .44, glass);
    else pane(glass, u - w * .37, u + w * .37, h + .17, h + tall - .12, .589);
    if (dormers[i] === 'b') {
      const p = (i: number, d: number) => at(u + w * .57 * Math.cos(i * Math.PI / 6), h + tall + .39 * Math.sin(i * Math.PI / 6), d);
      for (let j = 0; j < 6; j++) {
        m.face(light, out, p(j, .63), p(j + 1, .63), at(u, h + tall, .63));
        m.face(roof, up, p(j, .63), p(j + 1, .63), p(j + 1, 0), p(j, 0));
      }
    } else if (dormers[i] === 'p') m.face(light, out, at(u - w * .57, h + tall, .61), at(u + w * .57, h + tall, .61), at(u, h + tall + .39, .61));
    else box(roof, u, h + tall, .31, w + .17, .16, .75);
  });
  row(stacks, span * .85, p => {
    const u = span / 2 + p;
    box(ash, u, b.height + .64, -1.31, 1.19, 1.34, .58, 'lrfb');
    box(light, u, b.height + 1.32, -1.31, 1.37, .12, .73, 'lrfb');
    if (close) row(3, 1.04, d => box(hex(0x985940), u + d, b.height + 1.61, -1.31, .22, .48, .25));
  });
}

// Plain envelopes on Serbie. A dark plinth and regular window courses on
// the street edges only. Keep the silhouettes and party walls unadorned.
function grid(site: Site, b: Building, y: number, [height, levels, base, glazed, ...edges]: number[]) {
  const ring = b.rings[0], { m, detail } = site;
  for (let i = 0; i < edges.length; i += 2) {
    const edge = edges[i], bays = edges[i+1];
    const [x,z] = ring[(edge+1)%ring.length], [a,c] = ring[edge];
    const span = Math.hypot(a-x,c-z), unit = span / bays;
    const { at, box, out } = frame(site,x,y,z,Math.atan2(c-z,a-x)*180/Math.PI);
    const pane = (t: Paint, l: number, r: number, low: number, high: number, d: number) =>
      m.face(t,out,at(l,low,d),at(r,low,d),at(r,high,d),at(l,high,d));
    const stone = hex(b.wall), step = (height-base-.36)/(levels-1);
    m.use('matte');
    pane(glazed ? iron : dim(stone,.61),0,span,0,base,.07);
    for (let j=0;j<levels;j++) {
      const bottom = j ? base+(j-1)*step : 0, h = j ? step : base;
      const inset = unit * (glazed || !j ? .047 : .19);
      const low = bottom + h * (!j ? .06 : glazed ? .08 : .2), top = bottom+h*.88;
      for (let k=0;k<bays;k++) {
        const l = k*unit+inset, r = (k+1)*unit-inset;
        if (!j && detail >= 2) {
          pane(white,l,r,low,top,.092);
          texture(m,897+(k%3)*42,722,39,43);
        } else pane(dim(j ? glass : iron, (glazed && j ? 1.65 : 1) + .46*chance(k,j,x)), l,r,low,top,.092);
        if (detail < 2) continue;
        const u = (l+r)*.5;
        pane(j ? stone : dim(stone,.65),u-.046,u+.046,low,top,.12);
        if (detail===3 && j && j<4) {
          box(dim(stone,.75),u,top,.14,r-l+.08,.11,.16,'fd');
          box(stone,u,low,.14,r-l+.08,.086,.16,'fu');
        }
      }
      box(j ? dim(stone,.8) : iron,span/2,bottom+h-.11,.12,span,.18,.18,'fd');
    }
  }
}

function furniture({ m, detail }: Site, kind: number, [x, z]: Point, y: number) {
  if (kind === 4 && detail && x > 88 && x < 118 && z > 178 && z < 210) {
    // The stepped foot stands on the side refuge, outside the driving line.
    m.use('stone');
    const foot: V = [x,y,z];
    m.turn(iron,foot,[[.48,.08],[.46,.21],[.31,.25],[.28,.32]],8);
    m.turn(hex(0xddd9ca),foot,[[.27,.32],[.16,.46],[.12,1.08],[.074,1.13]],8);
  }
  if (detail < 2 || kind !== 0) return;
  m.use('matte');
  const at = (r: number, a: number): V => [x + Math.cos(a) * r, y + .03, z + Math.sin(a) * r];
  const n = detail === 3 ? 16 : 8;
  for (let i = 0; i < n; i++) {
    const k = 2 * Math.PI / n, a = i * k;
    m.face(iron, up, at(.32, a), at(.87, a), at(.87, a + k * .8), at(.32, a + k * .8));
    m.face(ash, up, at(.87, a), at(.94, a), at(.94, a + k), at(.87, a + k));
  }
}

export function decorate(data: Elevations, sites: Sites,
  { skyline, junctions, road, garden, square }: typeof avenues,
  fixtures: typeof cast): Sites {
  // In the cheaper tiers the existing atlas shares stone, slate and glazing
  // across houses. Short returns keep their glazing when the corner passes.
  return { ...sites, houses: data.rows.length, grids: data.grids,
    async prepare() {
      await sites.prepare?.();
      await prepareSheet();
    },
    objects: [...sites.objects.filter(([x,z,k])=>k!==10 || !data.stairs?.some(([a,b])=>Math.hypot(a-x,b-z)<.2)),...data.objects ?? []],
    fixtures: sites.fixtures ?? (data.objects ? fixtures() : undefined),
    banks: data.exits || data.islands || data.stairs || data.fences ? (add,path)=>{
      sites.banks?.(add,path);
      if (data.exits) junctions(data.exits)(add,path);
      if (data.islands || data.stairs || data.fences)
        square(add,data.islands ?? [],data.stairs ?? [],data.fences ?? [],data.hedges);
      if (data.garden) garden(add,data.garden);
    } : sites.banks,
    surface: data.id === 'etoile' ? road : sites.surface,
    canopy: data.id==='etoile' ? ([x,z])=>{
      // Keep surveyed stems and heights. Broader crowns meet above the
      // double ring of walks, while Marceau has a more open canopy.
      if (Math.hypot(x-3,z-24)<108) {
        // Wagram has gaps between short, uneven runs of crowns. Toward
        // the mouth of Marceau, several trees overlap the far kerb.
        if (z < -52) return 1.15 + .77 * chance(Math.floor(x/12), Math.floor(z/9));
        if (x > 60 && z > 29) return 1.45 + .31 * chance(x,z);
        return 1.43;
      }
      return z>169 && x<z*.7 ? .87 : 1;
    } : sites.canopy,
    skyline: data.horizon ? skyline(data.horizon, data.lap, data.sectors) : sites.skyline,
    paving(station) {
      if (data.id === 'etoile') return 'fan';
      return sites.paving?.(station) ?? 'plain';
    },
    // A parcel may start on the far side of a block. Tie its mesh to the
    // middle of its street frontage so it stays in the driver's sight.
    frontage(index, b) {
      const ring = b.rings[0];
      const grid = data.grids?.[index];
      if (grid) {
        const edge = grid[4], [x,z] = ring[edge], [a,c] = ring[(edge+1)%ring.length];
        return [(x+a)/2,(z+c)/2];
      }
      let best = 0, centre: Point | undefined;
      for (const f of data.rows[index] ?? []) {
        const flags = f[9];
        if (!(flags & 8)) continue;
        const [x, z] = ring[f[0]], [a, c] = ring[(f[0] + 1) % ring.length];
        const weight = Math.hypot(x - a, z - c) * (flags & 4 ? 2 : 1);
        if (weight > best) {
          centre = [(x + a) / 2, (z + c) / 2];
          best = weight;
        }
      }
      return centre;
    },
    furniture(site, kind, at, y) {
      furniture(site, kind, at, y);
      sites.furniture?.(site, kind, at, y);
    },
    house(site, index, original, y, tops, ground) {
      const faces = data.rows[index];
      const finish = data.colours?.[index];
      const b = finish ? { ...original, wall: finish[0], roof: finish[1] } : original;
      if (sites.envelope?.(site, index, b, y, ground)) return;
      if (faces && site.detail < 2) {
        // At the far end of the avenue the atlas already has the shadow
        // of each course. Omit the duplicate extruded bands on returns.
        const shell = sites.surface && site.detail ? { ...site, detail: 0 as const } : site;
        building(shell, { ...b, ordinary: true, fronts: undefined }, y, tops, ground, 'B');
        if (finish) for (const f of faces) if ((f[9] & 8) && (f[6].length || f[7] >= 0 || (site.detail && (f[9] & 524288))))
          facade(site,b,y,f,finish);
        return;
      }
      const entry = faces?.find(f => f[9] & 32768);
      const shell = entry ? court(site, b, y, entry[0], entry[1], entry[3]) : b;
      building(site, { ...shell, fronts: undefined }, y, tops, ground);
      const courses = data.grids?.[index];
      if (courses) grid(site, b, y, courses);
      // A single change of material at the foot of a modern envelope.
      // No openings, trim, store divisions or roof ornament.
      const base = data.bases?.[index];
      if (base) {
        const [h,colour] = base, wall = b.rings[0];
        site.m.use('matte');
        wall.forEach(([x,z],i) => {
          const [a,c] = wall[(i+1)%wall.length], w = Math.hypot(a-x,c-z);
          if (!w) return;
          const n: V = [(c-z)/w,0,(x-a)/w];
          const point = (u: number,v: number,h: number): V => [u+n[0]*.046,y+h,v+n[2]*.046];
          site.m.face(hex(colour),n,point(x,z,0),point(a,c,0),point(a,c,h),point(x,z,h));
        });
      }
      if (faces) {
        if (site.defer) site.defer(faces.filter(f => f !== entry).map(f => () => facade(site, b, y, f, finish)));
        else for (const f of faces) if (f !== entry) facade(site, b, y, f, finish);
      }
    },
  };
}
