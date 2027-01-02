/** What stands beside the run, on it and over it. Everything is made of a few shapes, in the same model as its strip of snow. */
import { MARKS } from '../corneBleue';
import { type Carver, type Decorate } from './ridge';
import { chance, crossAt, type Frame, frameAt, newCross, newFrame, read, type Way } from '../ribbon';
import { mix, type Vec } from './tailor';

const F: Frame = newFrame(), C = newCross(), TAU = Math.PI * 2, { sin, cos, abs, PI } = Math;
const INKS = [0xff3f7f, 0xffb52e, 0x19c6c9, 0x7a4dff, 0xff6a1a];

/** A place on the run or beside it: `out` metres beyond the lip, `up` over the snow. Returns x, y, z and the heading. */
function spot(way: Way, s: number, a: number, up = 0, out = 0): [number, number, number, number] {
  frameAt(way, s, F);
  const side = Math.sign(a) || 1, lip = crossAt(way, s, side * 999, C), beyond = out > 0;
  const c = beyond ? crossAt(way, s, side * lip.lip, C) : crossAt(way, s, a, C);
  const x = c.x + (beyond ? side * out : 0), t = side < 0 ? way.left : way.right, near = beyond ? read(t.out, s - way.from) * Math.max(0, out - (c.steep > 1.05 ? 3.6 : 0)) : 0;
  return [F.x + F.bx * x + F.nx * c.y, F.y + F.by * x + F.ny * c.y + near + up, F.z + F.bz * x + F.nz * c.y, Math.atan2(F.tx, -F.tz)];
}

export function pine(o: Carver, [x, y, z]: readonly number[], size: number, seed: number, fine: boolean) {
  const sides = fine ? 9 : 6, tiers = fine ? 5 : 3, lean = (chance(seed, 4, 1) - .5) * .12;
  o.put(x, y - .3, z, lean, seed, lean * .7, size);
  o.paint(0x4a3340).ring(.16, 0, .1, 1.6, 5);
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers, r = (1.55 - 1.2 * k) * (1 + .2 * (chance(seed, t, 5) - .5)), low = .7 + k * 3.9, high = low + 2.15 - .7 * k;
    o.paint(mix(0x123a48, 0x1f6157, chance(seed, t, 8))).ring(r, low, .05, high, sides, .26);
    // Snow on the boughs: a second cone, higher and smaller.
    o.paint(mix(0xdfe9ff, 0xfff1e6, chance(seed, t, 9))).ring(r * .8, low + .36, .03, high + .1, sides, .42);
  }
}
const pole = (o: Carver, [x, y, z, h]: readonly number[], high: number, color: number, flag: number, turn = 0) => {
  o.put(x, y, z, 0, -h, 0).paint(color).ring(.045, -.3, .035, high, 5);
  if (flag) o.net(4, 1, (u, v) => [turn * (.05 + u * 1.15), high - .08 - v * (.62 - .2 * u), .16 * sin(u * 5) * u], flag, true);
};
const crystal = (o: Carver, [x, y, z]: readonly number[], size: number, seed: number) => {
  for (let i = 0; i < 4; i++) {
    const a = chance(seed, i, 3) * TAU, tip = .15 + .5 * chance(seed, i, 4), h = size * (.55 + .75 * chance(seed, i, 6)), r = h * .17;
    o.put(x + cos(a) * size * .28, y - .4, z + sin(a) * size * .28, sin(a) * tip, a, -cos(a) * tip).turned([[r * .8, 0], [r, h * .6], [r * .5, h * .88], [0, h]], (_, v) => mix(0x2aa7d8, 0xe9fbff, v), 5, .16);
  }
};
const torch = (o: Carver, p: readonly number[], color = 0xffb347) => {
  const [x, y, z] = p;
  o.put(x, y, z).paint(0x2b2440).ring(.07, -.3, .05, 2.3, 6);
  o.turned([[.05, 2.25], [.2, 2.45], [.14, 2.85], [0, 3.3]], (_, v) => mix(0xfff3c0, color, v), 7, 1.5);
};
/** Someone who watches: arms up, in colours. */
const fan = (o: Carver, [x, y, z]: readonly number[], turn: number, seed: number) => {
  const jacket = INKS[Math.floor(chance(seed, 1, 2) * 5)], hat = INKS[Math.floor(chance(seed, 2, 2) * 5)], h = 1.5 + .3 * chance(seed, 3, 2);
  o.put(x, y, z, 0, turn, 0, h / 1.7).turned([[.2, .74], [.27, .82], [.25, 1.1], [.22, 1.36], [.08, 1.46]], jacket, 7);
  for (const s of [-1, 1]) o.tube([[s * .15, -.3, .02], [s * .1, .82, 0]], .095, 0x2b2440, 5, 1);
  o.blob(0, 1.6, 0, .13, .15, .13, (_, v) => (v > .58 ? hat : mix(0xf0c4a4, 0x7a4630, chance(seed, 5, 2))), 6);
  for (const s of [-1, 1]) o.tube(chance(seed, s + 3, 4) > .3 ? [[s * .18, 1.32, 0], [s * .38, 1.58, -.04], [s * .32, 1.98, -.05]] : [[s * .18, 1.34, 0], [s * .36, 1.12, -.02], [s * .3, .86, -.12]], .06, jacket, 4, 1);
};
/** Two great ibex horns, one on each side, ring over ring: the sign of every giant leap and of the finish. */
export function horns(o: Carver, [x, y, z, h]: readonly number[], wide: number, size: number, low: number, high: number, fine: boolean, glow = 0) {
  const ring = (t: number) => (.5 + .5 * cos(TAU * 15 * t ** .88)) ** 2;
  for (const s of [-1, 1]) {
    const w = wide / size, way: Vec[] = [[s * w, -1.4, .3], [s * (w + .4), 1, 0], [s * (w + 1.25), 3.1, -.1], [s * (w + 1.9), 5.2, .1], [s * (w + 1.6), 7.2, .6], [s * (w + .4), 8.7, 1.3], [s * (w - 1.3), 9.3, 2.1]];
    o.put(x, y, z, 0, -h, 0, size).tube(way, (t) => (.9 * (1 - t) ** .72 + .05) * (1 + .2 * ring(t)), (u) => mix(low, high, ring(u)), fine ? 10 : 6, fine ? 15 : 7, glow);
  }
}
const chalet = (o: Carver, [x, y, z]: readonly number[], turn: number, size: number, seed: number) => {
  o.put(x, y, z, 0, turn, 0, size).paint(mix(0x6b3b2c, 0x935a3a, chance(seed, 1, 1))).box(0, 1.4, 0, 5, 3.4, 4.2);
  o.paint(0x54302a).box(0, -.5, 0, 5.3, 1.4, 4.5);
  for (const s of [-1, 1]) o.net(1, 1, (u, v) => [(u - .5) * 6.4, 5.1 - v * 2.4, s * v * 3.1], 0xf4f2ff, true), o.net(1, 1, (u, v) => [(u - .5) * 6.5, 4.96 - v * 2.4, s * v * 3.14], 0x54302a, true);
  for (const wx of [-1.5, 0, 1.5]) for (const s of [-1, 1]) o.paint(0xffc46b, 'matte', 1.2).box(wx, 1.9, s * 2.12, .8, .9, .06);
  for (const s of [-1, 1]) o.paint(0xffc46b, 'matte', 1.2).box(s * 2.52, 1.9, 0, .06, .9, 1);
  o.paint(0x6c4a42).box(1.5, 5, .6, .6, 1.4, .6);
};
const balloon = (o: Carver, x: number, y: number, z: number, size: number, fine: boolean) => {
  o.put(x, y, z, 0, .4, 0, size).turned([[.9, 0], [2.4, 2], [4.2, 5], [4.6, 7.6], [3.8, 10], [2, 11.6], [0, 12]], (u, v) => (abs(v - .52) < .07 ? 0xfff3d0 : Math.floor(u * 12) % 2 ? 0xff3f7f : 0xffb52e), fine ? 24 : 12, .22);
  o.paint(0x7a4b2e).box(0, -2.6, 0, 1.5, 1.2, 1.5);
  for (const a of [0, 1, 2, 3]) o.tube([[cos(a * PI / 2 + PI / 4) * .9, -2, sin(a * PI / 2 + PI / 4) * .9], [cos(a * PI / 2 + PI / 4) * .9, 0, sin(a * PI / 2 + PI / 4) * .9]], .05, 0x3a2f4f, 4, 1);
};
/** A hoop of ice over the run. */
const hoop = (o: Carver, [x, y, z, h]: readonly number[], wide: number, high: number, thick: number, seed: number, fine: boolean) => {
  const points: Vec[] = Array.from({ length: 9 }, (_, i) => { const a = PI * (i / 8); return [cos(a) * wide * (1 + .08 * (chance(seed, i, 1) - .5)), sin(a) * high - 2 * Number(i === 0 || i === 8), (chance(seed, i, 2) - .5) * 1.6]; });
  o.put(x, y, z, 0, -h, 0).tube(points, (t) => thick * (1 + .5 * abs(t * 2 - 1) + .25 * sin(t * 31 + seed)), (u, v) => mix(0x3db7e4, 0xeafaff, .5 + .5 * sin(v * TAU + u * 9)), fine ? 9 : 6, fine ? 3 : 2, .12);
};
const banner = (o: Carver, way: Way, s: number, wide: number, high: number, one: number, two: number) => {
  const [x, y, z, h] = spot(way, s, 0);
  o.put(x, y, z, 0, -h, 0);
  for (const e of [-1, 1]) o.paint(0x2b2440).ring(.16, -1, .12, high + 1, 7, 0, e * wide, 0);
  o.net(16, 2, (u, v) => [(u - .5) * 2 * wide, high + 1 - v * 1.7 - .5 * sin(u * PI), .12 * sin(u * 19)], (u, v) => ((Math.floor(u * 16) + (v > .5 ? 1 : 0)) % 2 ? one : two), true, .1);
};

const each = (from: number, to: number, step: number, draw: (s: number, i: number) => void) => { for (let i = Math.ceil(from / step); i * step < to; i++) draw(i * step, i); };
const inGap = (way: Way, s: number, more = 4) => way.gaps.some((g) => s > g.from - more && s < g.to + more);

/** Tall flags on both sides of the snow where a leap comes down, in the blue of the take-off: the eye sees from afar where the ground begins again. */
const landing = (o: Carver, way: Way, from: number, to: number) => {
  for (const g of way.gaps) for (const [i, d] of [.6, 5, 9.4].entries()) if (g.to + d >= from && g.to + d < to) for (const e of [-1, 1]) pole(o, spot(way, g.to + d, e * 99, 0, .3), 4.2 - i * .8, 0xf2efff, 0x2268ff, e);
};

export const decorate = (shut: string): Decorate => (o, way, from, to, fine, few) => {
  const { id } = way.spec, at = (s: number) => s >= from && s < to;
  // Trees, where the ground beside the run can hold them.
  each(from, to, fine ? 5 : 7, (s, i) => {
    if (!few || i % 3 === 0) for (const side of [-1, 1]) {
      if (inGap(way, s) || chance(i, side, 61) > (s < 300 && side > 0 ? .5 : s > 1000 && s < 1290 ? .85 : s > 1590 ? .62 : .35)) continue;
      if (id === 'tube' || (id === 'pipe' && side < 0) || (id === 'top' && s < 330 && side < 0) || (s > MARKS.bends[0] - 20 && s < MARKS.bends[1] + 10)) continue;
      pine(o, spot(way, s, side * 99, 0, 4.5 + 15 * chance(i, side, 62) ** 1.4), 1 + .9 * chance(i, side, 63), i * 3 + side, fine);
    }
  });
  if (id === 'top') {
    if (at(25)) { banner(o, way, 25, 9.5, 9.6, 0xff3f7f, 0xffb52e); for (let i = 0; i < (few ? 4 : 10); i++) fan(o, spot(way, 14 + i * 1.3, (i % 2 ? 1 : -1) * 99, .1, .8 + (i % 3) * .6), i, i * 7); }
    each(Math.max(from, 20), Math.min(to, 340), 10, (s, i) => { for (const e of [-1, 1]) pole(o, spot(way, s, e * 99, 0, .2), 1.9, 0xf2efff, i % 2 ? 0xff3f7f : 0xffb52e, e); });
    for (const s of [118, 190, 262]) if (at(s)) hoop(o, spot(way, s, 0), 15, 11, 1.05, s, fine);
    if (at(MARKS.leap - 3)) {
      const p = spot(way, MARKS.leap - 3, 0, 2.4);
      horns(o, p, 12, 3, 0x7a4526, 0xffdf98, fine, .3);
      for (const e of [-1, 1]) for (const d of [30, 22, 14, 6]) torch(o, spot(way, MARKS.leap - d, e * 99, 0, .5));
    }
    // Over the void: a balloon, and a line of cabins.
    if (at(MARKS.leap + 40)) {
      const [x, y, z] = spot(way, MARKS.leap + 40, 0);
      balloon(o, x - 24, y + 15, z - 16, 1.15, fine);
      o.put(); const wire = (u: number): Vec => [x - 130 + 260 * u, y + 34 - 9 * sin(u * PI), z - 40 + 24 * u];
      o.tube([0, .25, .5, .75, 1].map(wire), .07, 0x2b2440, 4, 3);
      for (const [i, u] of [.3, .46, .62, .78].entries()) { const [wx, wy, wz] = wire(u); o.put(wx, wy, wz).paint(0x2b2440).box(0, -.9, 0, .08, 1.9, .08); o.paint(INKS[i]).box(0, -2.9, 0, 2.6, 2.3, 2); o.paint(0xfff0cf, 'matte', .7).box(0, -2.6, 0, 2.66, .8, 2.06); }
    }
    landing(o, way, from, to);
    each(Math.max(from, MARKS.leap + 78), Math.min(to, 600), 13, (s, i) => { for (const e of [-1, 1]) crystal(o, spot(way, s, e * 99, 0, 1.4 + chance(i, e, 9) * 5), 1.6 + 2.6 * chance(i, e, 10), i + e); });
    // The tunnel is closed: a striped net on poles leads to the U.
    if (shut && at(600)) for (let i = 0; i < 6; i++) {
      const p = spot(way, 590 + i * 4.8, -12.6 + i * 1.2);
      pole(o, p, 1.7, 0xf2efff, 0);
      o.put(p[0], p[1], p[2], 0, -p[3] - .25, 0).net(5, 2, (u, v) => [.2 - .1 * u, 1.5 - v * 1.1, -u * 4.9], (u) => (Math.floor(u * 5) % 2 ? 0xff6a1a : 0xfff3d0), true, .15);
    }
    if (at(600)) for (const [e, c] of [[-1, 0x19c6c9], [1, 0xff3f7f]] as const) for (let i = 0; i < 4; i++) pole(o, spot(way, 596 + i * 3.6, e * (11 - i * 2.3)), 2.6, 0xf2efff, c, e);
  }
  if (id === 'tube') {
    each(Math.max(from, MARKS.fork + 40), Math.min(to, MARKS.meet - 36), 16, (s, i) => {
      // Rings of light in the ice, far enough from one another not to flicker.
      const [x, y, z, h] = spot(way, s, 0), r = 4.72;
      o.put(x, y + 4.7, z, 0, -h, 0).tube(Array.from({ length: 17 }, (_, k): Vec => [cos(k / 16 * TAU) * r, sin(k / 16 * TAU) * r, 0]), .05, i % 2 ? 0xff6ec4 : 0x5ff2ff, 4, 1, 2.1);
    });
  }
  if (id === 'pipe') {
    each(Math.max(from, MARKS.fork + 50), Math.min(to, MARKS.meet - 46), 15, (s, i) => {
      for (const e of [-1, 1]) {
        torch(o, spot(way, s, e * 99, 0, .7), i % 2 ? 0xff5f8f : 0xffb347);
        for (let k = few && i % 2 ? 1 : 0; k < (few ? 1 : fine ? 4 : 2); k++) fan(o, spot(way, s + 2.4 + k * 2.6, e * 99, 0, 1.3 + chance(i, k, 5) * 1.4), e * PI / 2 + PI, i * 11 + k * 3 + e);
      }
    });
    if (at(MARKS.fork + 60)) banner(o, way, MARKS.fork + 60, 12, 12, 0xff3f7f, 0xfff3d0);
  }
  if (id === 'end') {
    each(Math.max(from, MARKS.meet + 14), Math.min(to, MARKS.bends[0] - 20), 11, (s, i) => { for (const e of [-1, 1]) pole(o, spot(way, s, e * 99, 0, .3), 2, 0xf2efff, INKS[i % 5], e); });
    each(Math.max(from, MARKS.bends[0]), Math.min(to, MARKS.bends[1]), 27, (s, i) => hoop(o, spot(way, s, 0), 11.5, 13, 1.25, i * 7, fine));
    each(Math.max(from, MARKS.bends[1] + 40), Math.min(to, MARKS.last - 40), 11, (s, i) => { for (const e of [-1, 1]) pole(o, spot(way, s, e * 99, 0, .3), 2, 0xf2efff, i % 2 ? 0xff3f7f : 0xffb52e, e); });
    landing(o, way, from, to);
    if (at(MARKS.last - 3)) {
      horns(o, spot(way, MARKS.last - 3, 0, 2.3), 12, 3, 0x7a4526, 0xffdf98, fine, .3);
      for (const e of [-1, 1]) for (const d of [30, 22, 14, 6]) torch(o, spot(way, MARKS.last - d, e * 99, 0, .5), 0xff5f8f);
    }
    // The village under the leap, then the finish between the last horns.
    each(Math.max(from, MARKS.last + 10), Math.min(to, 1944), few ? 26 : 13, (s, i) => {
      if (s < MARKS.last + 60) for (const d of few ? [-7, 9] : [-7, 1.5, 9]) { const [x, y, z] = spot(way, s, d * (1 + .2 * chance(i, 3, 3)), -24.5); chalet(o, [x, y, z], chance(i, Math.round(d), 8) * 1.2 - .6, 1.25 + .4 * chance(i, 5, 4), i * 3 + Math.round(d)); }
      else for (const e of [-1, 1]) chalet(o, spot(way, s, e * 99, -.2, 9 + 7 * chance(i, e, 5)), e * .6 + PI / 2, 1.2, i * 5 + e);
    });
    each(Math.max(from, 1890), Math.min(to, 1985), few ? 11 : 2.2, (s, i) => { for (const e of [-1, 1]) fan(o, spot(way, s, e * 99, 0, .8 + 1.5 * chance(i, e, 15)), e * PI / 2 + PI, i * 5 + e); });
    if (at(1960)) { horns(o, spot(way, 1960, 0), 13.5, 2.1, 0xff8a2a, 0xfff0b0, fine, .5); banner(o, way, 1960, 14, 8, 0xffffff, 0x2b2440); }
  }
};
