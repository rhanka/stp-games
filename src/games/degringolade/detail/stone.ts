import { chance, dim, hex, mix, type Paint, type V } from '../../../cities/mason';
import type { Site } from '../../../cities/street';
import { frame, row, sides } from '../parts/streets/architecture';
import { building } from '../parts/streets/building';
import type { Building, Front, Point } from '../parts/streets/layout';
import type { Sites } from '../parts/streets/part';
import { texture } from '../parts/streets/surfaces';

type Drawing = [...Front, flags: number, stacks: number];
export interface Elevations { version: number; id: string; rows: (Drawing[] | null)[] }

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
export function facade(site: Site, b: Building, y: number, f: Drawing) {
  const { m } = site, [edge, bays, widths, levels, heads, balconies, shop, door, dormers, flags, stacks] = f;
  const ring = b.rings[0], [x, z] = ring[(edge + 1) % ring.length], [a, c] = ring[edge];
  const span = Math.hypot(a - x, c - z), angle = Math.atan2(c - z, a - x);
  const { at, box, bar, out } = frame(site, x, y, z, angle * 180 / Math.PI);
  const measured = !!(flags & 4), street = !!(flags & 8);
  const detail = street || measured ? site.detail : 0;
  const close = detail === 3, marble = mix(hex(b.wall), white, .1 + .3 * chance(...ring[0]));
  const light = mix(marble, white, .58), shadow = dim(marble, .65), roof = hex(b.roof);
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
  if (detail < 2 && !measured) {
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
    const deep = detail >= 2 && (j < (close ? 4 : 1) || measured);
    const face = deep ? .235 : .063;
    const sill = bottom + tall * (retail ? .035 : .15), top = bottom + tall * .84;
    for (const [i, [l, r, u]] of pieces.entries()) {
      const entrance = !j && door === i, blind = !retail && heads[i] === 'a';
      const w = Math.min((r - l) * .89, retail ? (r - l) * .84 : widths[i]);
      if (w < .08 || blind) {
        pane(blind ? dim(marble, .9) : marble, l, r, bottom, bottom + tall, face);
        continue;
      }
      const foot = entrance ? bottom + .03 : sill, lo = u - w / 2, hi = u + w / 2;
      const arch = deep && ((!j && flags & 1) || (j === 1 && flags & 16) || entrance && heads[i] === 'b');
      const bow = arch ? Math.min(w * .5, tall * .32) : 0;
      const colour = entrance ? wood : retail ? dim(glass, .68) : white;
      pane(colour, lo, hi, foot, top, .036);
      if (!retail && !entrance) texture(m, 35 + i % 3 * 128, 22 + j % 6 * 128, 56, 85);
      if (!deep) continue;
      pane(marble, l, lo, bottom, bottom + tall, face);
      pane(marble, hi, r, bottom, bottom + tall, face);
      pane(marble, lo, hi, bottom, foot, face);
      const spring = top - bow;
      for (const side of sides) {
        const t = u + side * w / 2;
        const normal: V = [-side * Math.cos(angle), 0, -side * Math.sin(angle)];
        m.face(side > 0 ? shadow : dim(marble, .8), normal, at(t, foot, .036), at(t, foot, face), at(t, spring, face), at(t, spring, .036));
        if (close && j < 4) {
          if (flags & 2 && j) box(dim(white, .8), t + side * .18, (foot + top) / 2, .28, .31, top - foot, .08, 'lrf');
          else pane(light, t - .052, t + .052, foot, spring, .26);
        }
      }
      const n = arch ? 8 : 1;
      const curve = (k: number) => [u - Math.cos(k * Math.PI / n) * w / 2, spring + bow * Math.sin(k * Math.PI / n)];
      for (let k = 0; k < n; k++) {
        const [p, left] = curve(k), [q, right] = curve(k + 1);
        m.face(marble, out, at(p, left, face), at(q, right, face), at(q, bottom + tall, face), at(p, bottom + tall, face));
        m.face(shadow, [0, -1, 0], at(p, left, face), at(q, right, face), at(q, right, .035), at(p, left, .035));
        if (arch) bar(k === 3 ? white : light, p, left, .26, q, right, .26, .14);
      }
      if (retail || entrance) {
        const tint = entrance ? brass : iron;
        for (const v of [foot + .21, spring - .44]) box(tint, u, v, .1, w, .085, .09, 'fu');
        box(tint, u, (foot + spring) / 2, .093, .085, spring - foot, .1, 'lrf');
        if ((retail && (flags & 32)) || (entrance && (flags & 64))) {
          const canopy = entrance && (flags & 64);
          for (const v of twoStoreys ? [levels[1] - .31, top] : [top]) {
            const fall = canopy ? .18 : .68, reach = canopy ? 1.8 : 1.14, half = canopy ? w * .91 : w / 2;
            m.face(canopy ? hex(0x8c9da3) : light, out, at(u - half, v, face), at(u + half, v, face),
              at(u + half, v - fall, reach), at(u - half, v - fall, reach));
            box(canopy ? iron : marble, u, v - fall, reach, half * 2, .13, .09);
            if (canopy) row(9, half * 2, p => bar(iron, u + p, v, face, u + p, v - fall, reach, .061));
          }
        }
        if (entrance && (flags & 128)) oval(u, top + .35, .32, .48, .5, marble);
        if (entrance && close) for (const side of sides) {
          box(dim(wood, .68), u + side * w * .245, foot + .75, .1, .39 * w, 1.2, .094);
          box(brass, u + side * .14, foot + 1, .18, .05, .34, .09);
        }
      } else {
        ledge(u, w + .24, foot, .37, .075);
        if (close && j < 4) {
          box(light, u, (foot + top) / 2, .088, .063, top - foot, .08, 'lrf');
          box(light, u, top - .56, .09, w, .071, .08, 'fud');
          if (j === 2 && 'pb'.includes(heads[i])) for (const k of sides)
            bar(light, u + k * w * .59, top + .1, .36, u, top + (heads[i] === 'p' ? .52 : .28), .36, .14);
        }
      }
    }
    if (j === 0 || close) ledge(span / 2, span, levels[next] - .12, .35, .098);
  }
  ledge(span / 2, span, h - .14, .49, .17);
  if (close) {
    ledge(span / 2, span, h - .42, .38, .07);
    row(Math.floor(span / .51), span, u => box(light, span / 2 + u, h - .29, .34, .17, .21, .22, 'lrfd'));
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
    const l = axes[start][0], r = axes[end][1], w = r - l, u = (r + l) / 2, v = levels[j];
    ledge(u, w, v, .83, .124);
    pane(iron, l, r, v + .94, v + 1.04, .78);
    if (detail < 2) continue;
    pane(iron, l, r, v + .22, v + .27, .78);
    const n = Math.ceil(w / (close ? .21 : .52));
    row(n, w, p => {
      const x = u + p;
      pane(iron, x - .027, x + .027, v + .13, v + .96, .78);
    });
    if (close) for (const x of [l, r]) {
      box(iron, x, v + .98, .5, .08, .07, .6);
      box(iron, x, v + .54, .76, .08, .9, .08);
    }
  }
  if (detail < 2 || rise < 1.4) return;
  axes.forEach(([l, r, u], i) => {
    if (dormers[i] === '-' || r - l < 1.3) return;
    const w = Math.min(1.32, (r - l) * .72), tall = Math.min(1.85, rise - .46);
    box(marble, u, h + tall / 2, .3, w, tall, .54, 'lrfu');
    if (dormers[i] === 'o') oval(u, h + tall * .58, .596, w * .43, w * .44, glass);
    else pane(glass, u - w * .37, u + w * .37, h + .17, h + tall - .12, .589);
    if (dormers[i] === 'p') m.face(light, out, at(u - w * .57, h + tall, .61), at(u + w * .57, h + tall, .61), at(u, h + tall + .39, .61));
    else box(roof, u, h + tall, .31, w + .17, .16, .75);
  });
  row(stacks, span * .85, p => {
    const u = span / 2 + p;
    box(ash, u, b.height + .64, -1.31, 1.19, 1.34, .58);
    box(light, u, b.height + 1.32, -1.31, 1.37, .12, .73);
    if (close) row(3, 1.04, d => box(hex(0x985940), u + d, b.height + 1.61, -1.31, .22, .48, .25));
  });
}

function furniture({ m, detail }: Site, kind: number, [x, z]: Point, y: number) {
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

export function decorate(data: Elevations, sites: Sites): Sites {
  // Reject distant returns before allocating a local frame. In the cheaper
  // tiers the existing atlas shares stone, slate and glazing across houses.
  const nearby = data.rows.map(faces => faces?.filter(f => f[9] & 12));
  return { ...sites, houses: data.rows.length, furniture,
    house(site, index, b, y, tops, ground) {
      const faces = nearby[index];
      if (faces && site.detail < 2) {
        building(site, { ...b, ordinary: true, fronts: undefined }, y, tops, ground, 'B');
        return;
      }
      building(site, { ...b, fronts: undefined }, y, tops, ground);
      if (faces) for (const f of site.detail === 3 ? data.rows[index]! : faces) facade(site, b, y, f);
    },
  };
}
