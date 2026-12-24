/**
 * An invented mountain pass, at the last hour of the day. A village of chalets, four hairpins up to a tunnel, the pass with its chapel over the whole
 * valley, then a fast way down through the meadows and over a bridge. The sun sets behind the highest peaks, at -z.
 */
import { chance, dim, hex, mix, type Paint, type V } from '../mason';
import { type Path, pathOf } from '../path';
import { type Place, piecesOf } from '../place';
import { crowd, every, lamps, marks, type Site } from '../street';
import { cableCar, chalet, chapel, fir, peak, snowPole } from './alpineBricks';
import { PASS_KNOTS } from './passLine';
import { banner, rock } from './seaBricks';

const path: Path = pathOf(PASS_KNOTS);
/** Metres of the lap. */
export const PASS_LAP = path.length;
/** Where each part of the lap begins, in metres. */
export const PASS_ZONES = { village: 0, climb: 300, tunnel: 1062, top: 1132, down: 1400, bridge: 1684, home: 1734 } as const;
type Zone = keyof typeof PASS_ZONES;
const ORDER = Object.entries(PASS_ZONES) as [Zone, number][];
export const passZoneAt = (s: number): Zone => {
  const at = ((s % path.length) + path.length) % path.length;
  if (at > path.length - 70) return 'village';
  return ORDER.reduce((found, [name, from]) => (at >= from ? name : found), 'village' as Zone);
};

const UP: V = [0, 1, 0];
const nature = (site: Site, name: string): Paint => site.theme.nature?.[name] ?? [1, 0, 1];
const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
/** The road, each nine metres: the ground is made around it. Then its weight: the lower roads count more, from the pass one looks down on the hairpins. */
const ROAD = Array.from({ length: Math.floor(path.length / 9) }, (_, i) => [path.x[i * 9], path.high[i * 9], path.z[i * 9], Math.exp(-path.high[i * 9] / 17)] as const);
const MIDDLE = (PASS_ZONES.bridge + PASS_ZONES.home) / 2;
const [GX, GZ, WX, WZ] = [path.x[MIDDLE], path.z[MIDDLE], path.wayX[MIDDLE], path.wayZ[MIDDLE]];
/** Where the sun goes down, as an angle from -z, and how much the ridge gives way there: from 0 to 1. */
const SUNSET = Math.atan2(-0.52, 0.78);
const notch = (x: number, z: number) => Math.exp(-(((Math.atan2(x, -z) - SUNSET) / 0.55) ** 2));
/** Height of the ground: that of the roads around, then the mountain on the side of the sun, and the valley on the other one. */
function land(x: number, z: number): number {
  let [sum, all, near] = [0, 0, 1e9];
  // Some thousands of times for the horizon: nothing is made in here.
  for (let i = 0; i < ROAD.length; i++) {
    const one = ROAD[i];
    const d = (one[0] - x) ** 2 + (one[2] - z) ** 2;
    const weight = one[3] / (d + 30) ** 2;
    sum += one[1] * weight;
    all += weight;
    if (d < near) near = d;
  }
  const away = smooth((Math.sqrt(near) - 26) / 170);
  const north = Math.max(-1, Math.min(1, (-x * 0.62 - z * 0.78 - 20) / 190));
  const wave = 7 * Math.sin(x / 31 + z / 47) + 5 * Math.sin(x / 17 - z / 23);
  const [along, across] = [(x - GX) * WX + (z - GZ) * WZ, Math.hypot(x - GX, z - GZ)];
  const ravine = 17 * smooth(1.25 - Math.abs(along) / 24) * smooth((170 - across) / 60);
  // On the side of the valley the ground falls at once, down to the lake: from the pass, nothing stands before the view.
  const base = sum / all;
  const fall = smooth((Math.sqrt(near) - 10) / 62) * smooth(-north * 1.9);
  return base + (north > 0 ? away * north * 135 * (1 - 0.95 * notch(x, z)) : fall * (-52 - base)) + wave * smooth((Math.sqrt(near) - 14) / 50) - ravine;
}
/** Snow above, golden grass below, rock where it is steep. */
const soil = (site: Site, x: number, z: number, high: number, steep = 0): Paint => {
  const some = chance(Math.round(x), Math.round(z));
  if (steep > 1.15) return dim(nature(site, 'rock'), 0.8 + some * 0.35);
  const snow = smooth((high - 17 + some * 16) / 14);
  return dim(mix(mix(nature(site, 'grass'), nature(site, 'moss'), some), nature(site, 'snow'), snow), 0.92 + some * 0.12);
};

const RINGS = [0, 3, 11, 22, 36] as const;
function ground(site: Site): void {
  const { m, theme: { barrier, road }, from, to, at, edge, detail } = site;
  for (let s = from; s < to; s += 6) {
    const end = Math.min(to, s + 6);
    const [zone, i] = [passZoneAt(s), Math.round(s / 6)];
    m.base = at(s, 0, 0);
    m.use('matte');
    for (const side of [-1, 1]) {
      const line = (t: number) => RINGS.map((beyond, k): V => {
        const most = Math.max(4, site.room(t, side) - edge(t, side));
        const [x, y, z] = at(t, side * (edge(t, side) + Math.min(beyond, most)), 0);
        const high = land(x, z);
        return [x, k === 0 ? (zone === 'bridge' ? Math.min(y, high) : y + 0.04) : y + (high - y) * smooth(beyond / 13) + (k === 4 ? -0.4 : 0), z];
      });
      const [near, far] = [line(s), line(end)];
      for (let k = 0; k < 4; k++) {
        const [a, b] = [near[k], near[k + 1]];
        const wide = Math.hypot(b[0] - a[0], b[2] - a[2]);
        if (wide < 0.5) continue;
        m.face(k === 0 && b[1] > 16 ? dim(nature(site, 'snow'), 0.94 + chance(i, side) * 0.1) : soil(site, b[0], b[2], b[1], Math.abs(b[1] - a[1]) / wide), UP, a, far[k], far[k + 1], b);
      }
    }
    if (!site.road || site.bare(s)) continue;
    m.use('matte');
    m.face(dim(road.coat[0], 0.95 + chance(i) * 0.08), UP, at(s, -edge(s, -1), 0), at(s, edge(s, 1), 0), at(end, edge(end, 1), 0), at(end, -edge(end, -1), 0));
    // Snow blown over the asphalt, up there.
    if (detail > 0 && at(s, 0, 0)[1] > 30 && zone !== 'tunnel') for (const side of [-1, 1]) if (chance(i, side, 3) < 0.6) m.face(nature(site, 'snow'), UP, at(s, side * edge(s, side), 0.03), at(s + 3, side * (edge(s, side) - 0.4 - chance(i, side, 4) * 0.8), 0.03), at(end, side * edge(end, side), 0.03));
    marks(site, s, end);
    if (zone === 'tunnel') continue;
    if (zone === 'bridge') parapet(site, s, end);
    else for (const side of [-1, 1] as const) barrier(site, s, end, side);
  }
}
/** Walls of stone on both sides, down to the brook, with an arch in the middle. */
function parapet(site: Site, s: number, end: number): void {
  const { m, at, edge } = site;
  const stone = nature(site, 'stone');
  const i = Math.round(s / 6);
  for (const side of [-1, 1]) {
    const p = (t: number, y: number, more = 0) => at(t, side * (edge(t, side) + more), y);
    const [inside, spot] = [at(s, 0, 0), p(s, 0)];
    const [inward, outward]: V[] = [[inside[0] - spot[0], 0, inside[2] - spot[2]], [spot[0] - inside[0], 0, spot[2] - inside[2]]];
    const foot = (t: number) => (Math.abs(t - MIDDLE) < 10 ? -3.4 + 1.6 * (1 - Math.abs(t - MIDDLE) / 10) : -24);
    m.use('matte');
    m.face(dim(stone, 0.9 + chance(i, side) * 0.2), inward, p(s, 0), p(end, 0), p(end, 1), p(s, 1));
    m.face(nature(site, 'snow'), UP, p(s, 1.05), p(end, 1.05), p(end, 1.05, 0.7), p(s, 1.05, 0.7));
    m.face(dim(stone, 0.7 + chance(i, side, 2) * 0.16), outward, p(s, foot(s), 0.7), p(end, foot(end), 0.7), p(end, 1, 0.7), p(s, 1, 0.7));
  }
}

/** A vault of rock, a lamp at each second ring, and stone around both mouths. */
function tunnel(site: Site): void {
  const { m, at, edge, from, to, glows, detail } = site;
  const STEPS = detail > 1 ? 10 : 6;
  const ring = (s: number, k: number, more: number): V => {
    const angle = (k / STEPS) * Math.PI;
    return at(s, -Math.cos(angle) * (edge(s, k < STEPS / 2 ? -1 : 1) + 0.5 + more), Math.sin(angle) * (8.4 + more) - (k % STEPS ? 0 : 0.4));
  };
  for (let s = from; s < to; s += 6) {
    if (passZoneAt(s) !== 'tunnel') continue;
    const [end, i] = [Math.min(to, s + 6), Math.round(s / 6)];
    const axis = at(s, 0, 2);
    m.base = axis;
    m.use('matte');
    for (let k = 0; k < STEPS; k++) {
      const [a, b, c, d] = [ring(s, k, 0), ring(s, k + 1, 0), ring(end, k + 1, 0), ring(end, k, 0)];
      const inward: V = [axis[0] - a[0], axis[1] - a[1], axis[2] - a[2]];
      m.face(dim(nature(site, 'rock'), 0.62 + chance(i, k) * 0.2), inward, a, b, c, d);
      const [e, f, g, h] = [ring(s, k, 5 + chance(i, k, 7) * 2), ring(s, k + 1, 5 + chance(i, k + 1, 7) * 2), ring(end, k + 1, 5 + chance(i + 1, k + 1, 7) * 2), ring(end, k, 5 + chance(i + 1, k, 7) * 2)];
      m.face(dim(nature(site, 'snow'), 0.9 + chance(i, k, 2) * 0.12), [-inward[0], -inward[1], -inward[2]], e, f, g, h);
    }
    if (i % 2 === 0) for (const side of [-1, 1]) {
      m.use('enamel', 1.8);
      m.bar(hex(0xffc060), at(s, side * 6.3, 5.2), at(s + 1.6, side * 6.3, 5.2), 0.34);
      glows.push({ at: at(s + 0.8, side * 6, 5), size: 6, paint: hex(0xffa53a), strength: 0.42 }, { at: at(s + 0.8, side * 4, 0.08), size: 9, paint: hex(0xff9a3a), strength: 0.3, flat: true });
    }
  }
  every(site, path.length, (s) => mouth(s, 1), PASS_ZONES.tunnel - (PASS_ZONES.tunnel % 6));
  every(site, path.length, (s) => mouth(s, -1), PASS_ZONES.top - (PASS_ZONES.top % 6));
  function mouth(s: number, way: 1 | -1): void {
    const [here, back] = [at(s, 0, 0), at(s - way, 0, 0)];
    const out: V = [back[0] - here[0], 0, back[2] - here[2]];
    m.base = here;
    m.use('matte');
    for (let k = 0; k < STEPS; k++) {
      m.face(dim(nature(site, 'stone'), k % 2 ? 1.05 : 0.88), out, ring(s - way * 0.3, k, 0), ring(s - way * 0.3, k + 1, 0), ring(s - way * 0.3, k + 1, 1.7), ring(s - way * 0.3, k, 1.7));
      m.face(dim(nature(site, 'rock'), 0.85 + chance(k) * 0.2), out, ring(s, k, 1.6), ring(s, k + 1, 1.6), ring(s, k + 1, 8), ring(s, k, 8));
    }
  }
}

/** What stands on both sides: few kinds, many of each. */
function things(site: Site): (() => void)[] {
  const { m, detail, at, edge, way } = site;
  const heading = (s: number) => { const [x, , z] = way(s); return Math.atan2(-x, -z); };
  const snow = nature(site, 'snow');
  const beside = (s: number, side: number, beyond: number): V => {
    const [x, y, z] = at(s, side * (edge(s, side) + beyond), 0);
    return [x, y + (land(x, z) - y) * smooth(beyond / 13), z];
  };
  const on = (zones: string, gap: number, draw: (s: number, i: number) => void, shift = 0) => every(site, gap, (s, i) => { if (zones.includes(passZoneAt(s))) draw(s, i); }, shift);
  const free = (s: number, side: number, beyond: number) => site.room(s, side) - edge(s, side) > beyond + 3;
  return [
    () => on('village', 17, (s, i) => { for (const side of [-1, 1]) if (free(s, side, 11)) chalet(site, beside(s, side, 9 + chance(i, side) * 2), heading(s) + side * (Math.PI / 2), i * 2 + side, snow, 1.05 + chance(i, side, 2) * 0.3); }, 4),
    () => on('village', 17, (s, i) => { for (const side of [-1, 1]) if (free(s, side, 28)) chalet(site, beside(s, side, 27), heading(s) + side * (Math.PI / 2 + chance(i, side, 4) - 0.5), i * 2 + side + 90, snow, 1.1); }, 12),
    () => on('home down', 47, (s, i) => { const side = i % 2 ? 1 : -1; if (free(s, side, 18)) chalet(site, beside(s, side, 17), heading(s) + side * (Math.PI / 2), i + 40, snow, 1); }, 9),
    () => on('climb top down home', detail > 1 ? 5 : detail > 0 ? 7 : 12, (s, i) => {
      for (const side of [-1, 1]) {
        const beyond = 4 + chance(i, side) * 22;
        // On the way down the side of the valley is open: that is where one looks.
        if (!free(s, side, beyond) || (passZoneAt(s) === 'top' && side > 0) || chance(i, side, 6) > (passZoneAt(s) === 'top' ? 0.35 : passZoneAt(s) === 'down' && side < 0 ? 0.3 : 0.8)) continue;
        fir(m, beside(s, side, beyond), detail, i * 2 + side, nature(site, 'fir'), snow);
      }
    }),
    () => detail > 0 && on('climb top down', 12, (s) => { for (const side of [-1, 1]) snowPole(m, at(s, side * (edge(s, side) + 0.9), 0)); }, 3),
    () => on('climb top', 23, (s, i) => { const side = i % 2 ? 1 : -1; rock(m, beside(s, side, 3 + chance(i) * 5), 1 + chance(i, 2) * 1.8, detail, i, nature(site, 'rock')); }),
    () => on('village', 12, (s, i) => banner(m, at(s, (i % 2 ? 1 : -1) * (edge(s, 1) + 1), 0), heading(s) + (i % 2 ? 0 : Math.PI), detail, site.theme.crowd.paints[i % 3]), 5),
    () => lamps(site, (s) => 'village top'.includes(passZoneAt(s))),
    () => crowd(site, (s, side) => passZoneAt(s) === 'village' || (passZoneAt(s) === 'top' && side < 0 && s < PASS_ZONES.top + 190)),
    () => every(site, path.length, (s) => chapel(site, beside(s, -1, 12), heading(s) - Math.PI / 2, snow), PASS_ZONES.top + 118),
  ];
}

/** The mountain out of reach, the lake at its foot, the great peaks all around, and the cable car over the hairpins: one model for the whole place. */
function far(site: Site): void {
  const { m } = site;
  const [SIZE, X0, Z0, count] = [23, -540, -560, 47];
  const grid = Array.from({ length: (count + 1) ** 2 }, (_, n): V => {
    const [x, z] = [X0 + (n % (count + 1)) * SIZE, Z0 + Math.floor(n / (count + 1)) * SIZE];
    let low = 1e9;
    for (const [px, py, pz] of ROAD) if ((px - x) ** 2 + (pz - z) ** 2 < 34 ** 2) low = Math.min(low, py);
    const high = land(x, z);
    return [x, low < 1e9 ? Math.min(high, low) - 1.6 : high, z];
  });
  for (let j = 0; j < count; j++) for (let i = 0; i < count; i++) {
    const n = j * (count + 1) + i;
    const [a, b, c, d] = [grid[n], grid[n + 1], grid[n + count + 2], grid[n + count + 1]];
    const [x, y, z] = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4);
    m.base = a;
    m.use('matte');
    const steep = (Math.max(a[1], b[1], c[1], d[1]) - Math.min(a[1], b[1], c[1], d[1])) / SIZE;
    const paint = soil(site, x, z, y, steep);
    m.face(paint, UP, a, b, c);
    m.face(dim(paint, 0.95), UP, a, c, d);
    if (y > -30 && y < 70 && steep < 1 && chance(i, j) < 0.34 && !ROAD.some(([px, , pz]) => (px - x) ** 2 + (pz - z) ** 2 < 46 ** 2)) for (let k = 0; k < 2; k++) {
      const [fx, fz] = [x + (chance(i, j, k) - 0.5) * 16, z + (chance(i, j, k, 2) - 0.5) * 16];
      m.use('leaf');
      const [tall, tone] = [8 + chance(i, j, k, 3) * 7, dim(nature(site, 'fir'), 0.75 + chance(i, j, k, 4) * 0.5)];
      m.turn((ring, side) => (ring && (side + k) % 5 < 3 ? nature(site, 'snow') : tone), [fx, land(fx, fz) - 1, fz], [[tall * 0.3, 0], [tall * 0.17, tall * 0.42], [0, tall]], 5);
    }
  }
  // Gold on the water: the sky of the evening.
  m.use('water', 0.2);
  for (let k = 0; k < 14; k++) for (let i = 0; i < 6; i++) {
    const [x, z] = [330 + i * 120, -420 + k * 80];
    m.base = [x, -38, z];
    m.face(dim(nature(site, 'water'), 0.86 + chance(i, k) * 0.24), UP, [x, -38, z], [x + 120, -38, z], [x + 120, -38, z + 80], [x, -38, z + 80]);
  }
  for (let k = 0; k < 17; k++) {
    const angle = (k / 17) * Math.PI * 2;
    const open = notch(Math.sin(angle), -Math.cos(angle));
    const sun = Math.max(0, Math.cos(angle)); // the highest ones stand on the side of the sun, but for the gap where it goes down
    const reach = 880 + chance(k, 1) * 190;
    peak(m, [Math.sin(angle) * reach, -70, -Math.cos(angle) * reach], 250 + chance(k, 2) * 130, (230 + sun * 210 + (k % 3 ? 0 : 130) + chance(k, 3) * 90) * (1 - 0.5 * open), k * 7 + 3, nature(site, 'rock'), nature(site, 'snow'));
  }
  // The sun itself, on the ridge: a wide glow, then a small one full of light. The shadows come from there.
  const [sx, sy, sz] = site.theme.mood.key.direction;
  const flat = 1150 / Math.hypot(sx, sz);
  const sun: V = [sx * flat, Math.min(sy * flat, 330), sz * flat];
  site.glows.push({ at: sun, size: 620, paint: hex(0xff8a3c), strength: 0.5 }, { at: sun, size: 190, paint: hex(0xffd890), strength: 0.95 });
  const up = (x: number, z: number, y: number): V => [x, land(x, z) + y, z];
  cableCar(site, [up(-20, 300, 20), up(-20, 110, 26), up(-10, -90, 24), up(-20, -215, 20)], 2, hex(0xe0413a));
}

const pieces = piecesOf(path.length);
const middles = Array.from({ length: pieces }, (_, i) => Math.round(((i + 0.5) * path.length) / pieces));
/** From the pass and on the way down one sees the whole valley; between the hairpins, the roads above and below. */
const sees = middles.map((s, i) => middles.flatMap((t, j) => {
  const apart = Math.min((j - i + pieces) % pieces, (i - j + pieces) % pieces);
  const open = ['top', 'down'].includes(passZoneAt(s)) ? 330 : 215;
  return apart <= 2 || Math.hypot(path.x[s] - path.x[t], path.z[s] - path.z[t]) < open ? [j] : [];
}));

export const PASS: Place = {
  id: 'col', credit: '', knots: PASS_KNOTS, plots: [], landmarks: [], sees, most: 18, monuments: {},
  build: (site) => [() => ground(site), () => tunnel(site), ...things(site)],
  far,
};
