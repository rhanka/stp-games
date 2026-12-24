/**
 * An invented sea side. A sea front, a wooden pier, a jump over the water, a mole with its lighthouse, a small port, dunes under the pines, a tunnel in
 * the rocks, then the wet sand along the waves. The sea is at height 0, at -z. The paints come from the theme.
 */
import { chance, dim, hex, mix, type Paint, pick, type V } from '../mason';
import { type Path, pathOf } from '../path';
import { type Landmark, type Place, piecesOf, type Plot } from '../place';
import { crowd, every, lamps, marks, type Site } from '../street';
import { BEACH_KNOTS } from './beachLine';
import { banner, boat, hut, lighthouse, palm, parasol, pavilion, pile, pine, rock, watchTower } from './seaBricks';

const path: Path = pathOf(BEACH_KNOTS);
/** Metres of the lap. */
export const BEACH_LAP = path.length;
/** Where each part of the lap begins, in metres. */
export const BEACH_ZONES = { front: 0, pier: 384, raft: 590, mole: 648, port: 925, dunes: 1080, tunnel: 1738, wet: 1896, dry: 2052 } as const;
/** In the raft: metres of the lap where nothing floats, beyond so many metres to the right of the line. */
export const BEACH_GAP = { from: 593, to: 617, right: -1.5 } as const;
type Zone = keyof typeof BEACH_ZONES;
const ORDER = Object.entries(BEACH_ZONES) as [Zone, number][];
export const zoneAt = (s: number): Zone => {
  const at = ((s % path.length) + path.length) % path.length;
  return ORDER.reduce((found, [name, from]) => (at >= from ? name : found), 'front' as Zone);
};
const overWater = (zone: Zone) => zone === 'pier' || zone === 'raft' || zone === 'mole';

const nature = (site: Site, name: string): Paint => site.theme.nature?.[name] ?? [1, 0, 1];
const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
const [ROCK_X, ROCK_Z, ROCK_WIDE] = [-318, 72, 94];
/** z of the water's edge: a bay, then the basin of the port, which goes further inland. */
const shore = (x: number) => -60 + 12 * smooth((x + 330) / 90) + 95 * smooth((x - 246) / 20) - 75 * smooth((x - 446) / 14) - 14 * smooth((-330 - x) / 60);
/** Height of the ground, without the road. */
function land(x: number, z: number): number {
  const inland = z - shore(x);
  if (inland < 0) return Math.max(-3, inland * 0.07);
  const dune = smooth((inland - 60) / 70) * (1.4 + 1.1 * Math.sin(x / 23 + z / 31) + 0.8 * Math.sin(z / 17 - x / 41));
  const hill = smooth((z - 190) / 130) * 22;
  const rocks = 27 * smooth(1.25 * (1 - Math.hypot(x - ROCK_X, z - ROCK_Z) / ROCK_WIDE)) * (0.86 + 0.14 * Math.sin(x / 9 + z / 13));
  return Math.min(2.1, inland * 0.055) + dune + hill + rocks;
}
/** Rock where it is steep, sand by the sea, grass behind it. */
function soil(site: Site, x: number, z: number, high: number): Paint {
  const inland = z - shore(x);
  const some = chance(Math.round(x), Math.round(z));
  if (Math.hypot(x - ROCK_X, z - ROCK_Z) < ROCK_WIDE * 0.88) return dim(nature(site, 'rock'), 0.84 + some * 0.3);
  if (high < 0.45) return nature(site, 'wet');
  const green = smooth((inland - 62) / 60) * (0.55 + some * 0.45);
  return dim(mix(nature(site, 'sand'), nature(site, 'grass'), x > 262 && z < 150 ? 0 : green), 0.96 + some * 0.08);
}

/** Whether a stretch lies in the hole of the raft. */
const inGap = (s: number, end: number) => s + end > 2 * BEACH_GAP.from && s + end < 2 * BEACH_GAP.to;

const RIM = 24;
/** The road of a stretch, and the ground up to the hills. */
function ground(site: Site): void {
  const { m, theme: { road, barrier }, detail, from, to, at, edge } = site;
  const up: V = [0, 1, 0];
  for (let s = from; s < to; s += 6) {
    const end = Math.min(to, s + 6);
    const zone = zoneAt(s);
    m.base = at(s, 0, 0);
    const strip = (paint: Paint, a: number, b: number, c: number, d: number, y: number) => m.face(paint, up, at(s, a, y), at(s, b, y), at(end, d, y), at(end, c, y));
    const across = (paint: Paint, extra: number, y: number) => strip(paint, -edge(s, -1) - extra, edge(s, 1) + extra, -edge(end, -1) - extra, edge(end, 1) + extra, y);
    if (overWater(zone)) under(site, zone, s, end);
    else if (zone !== 'tunnel') for (const side of [-1, 1]) {
      // From the road to the wild ground, in three slopes. The last one ends a little under it.
      const line = (t: number) => [[0, 0.06], [3.6, 0.06], [12, 0.62], [RIM, 1]].map(([beyond, share], k): V => {
        const [x, y, z] = at(t, side * (edge(t, side) + beyond), 0);
        return k < 2 ? [x, y + 0.06, z] : [x, y + (land(x, z) - y) * share - (k === 3 ? 0.4 : 0), z];
      });
      const [near, far] = [line(s), line(end)];
      for (let k = 0; k < 3; k++) {
        const [x, y, z] = near[k + 1];
        m.use(k === 0 && (zone === 'front' || zone === 'port') ? 'felt' : 'matte');
        const paint = k === 0 && zone === 'front' ? road.pavement[0] : k === 0 && zone === 'port' ? dim(nature(site, 'stone'), 1.04) : soil(site, x, z, y);
        m.face(paint, up, near[k], far[k], far[k + 1], near[k + 1]);
      }
    }
    if (!site.road || site.bare(s)) continue;
    if (zone === 'pier' || zone === 'raft') {
      const parts = zone === 'raft' ? 6 : detail > 2 ? 6 : detail > 1 ? 3 : 1;
      for (let i = 0; i < parts; i++) {
        const [p, q] = [s + ((end - s) * i) / parts, s + ((end - s) * (i + 1)) / parts];
        const [a, b] = [edge(p, 1), edge(q, 1)];
        // The raft is broken: on its right one sees the water.
        const hole = inGap(p, q);
        m.use('wood', 0, Math.round(p) % 5);
        const torn = BEACH_GAP.right + chance(Math.round(p * 2), 6) * 0.55;
        const [c, d] = hole ? [torn, torn] : [a, b];
        m.face(dim(nature(site, 'wood'), 0.86 + chance(Math.round(p)) * 0.26), up, at(p, -a, 0), at(p, c, 0), at(q, d, 0), at(q, -b, 0));
      }
    } else {
      const sand = zone === 'wet' || zone === 'dry';
      m.use(zone === 'wet' ? 'satin' : 'matte');
      const paint = sand ? mix(nature(site, 'wet'), nature(site, 'sand'), zone === 'dry' ? 0.75 : 0.1) : zone === 'mole' || zone === 'port' ? nature(site, 'stone') : zone === 'dunes' ? nature(site, 'track') : road.coat[0];
      const tone = 0.98 + chance(Math.round(s / 6)) * 0.04;
      if (zone === 'wet') { // by the waves it is dark and shines; the other half is dry
        strip(dim(paint, tone), -edge(s, -1), 0, -edge(end, -1), 0, 0);
        m.use('matte');
        strip(dim(nature(site, 'sand'), tone), 0, edge(s, 1), 0, edge(end, 1), 0);
      } else across(dim(paint, tone), 0, 0);
      if (detail > 0) worn(site, zone, s, end);
    }
    m.use('matte');
    if (zone !== 'raft') marks(site, s, end);
    for (const side of [-1, 1] as const) if (side < 0 || !inGap(s, end)) barrier(site, s, end, side);
  }
}
/** What runs under the eye, for the speed: tracks and drifts in the sand, foam and puddles by the waves, the joints of the stones. */
function worn(site: Site, zone: Zone, s: number, end: number): void {
  const { m, detail, at, edge } = site;
  const up: V = [0, 1, 0];
  const i = Math.round(s / 6);
  const flat = (paint: Paint, y: number, ...corners: readonly (readonly [number, number])[]) => {
    const [a, b, c, d] = corners.map(([t, across]) => at(t, across, y));
    m.face(paint, up, a, b, c, d);
  };
  m.use('matte');
  if (zone === 'mole' || zone === 'port') {
    const joint = dim(nature(site, 'stone'), 0.8);
    for (const t of detail > 1 ? [s, s + 3] : [s]) flat(joint, 0.02, [t, -edge(t, -1)], [t, edge(t, 1)], [t + 0.22, edge(t, 1)], [t + 0.22, -edge(t, -1)]);
    if (detail > 1) for (const d of [-3.4, 3.4]) flat(joint, 0.02, [s, d], [s, d + 0.16], [end, d + 0.16], [end, d]);
    return;
  }
  if (zone === 'front' || zone === 'tunnel') return;
  const sand = zone === 'dunes' ? nature(site, 'track') : nature(site, 'sand');
  // Tyres: two by two, they wind from one side to the other, and now and then they stop.
  for (const [k, middle] of [-4, 0.6, 4.6].entries()) {
    if (chance(Math.floor(i / 5), k, 7) < 0.25) continue;
    const line = (t: number) => middle + Math.sin(t / 27 + k * 2.1) * 1.1;
    for (const wheel of [-0.75, 0.75]) flat(dim(zone === 'wet' && middle < 0 ? nature(site, 'wet') : sand, 0.8 + chance(i, k, 8) * 0.06), 0.02, [s, line(s) + wheel - 0.21], [s, line(s) + wheel + 0.21], [end, line(end) + wheel + 0.21], [end, line(end) + wheel - 0.21]);
  }
  // Drifts: the wind pushes the light sand over the edge.
  for (const side of zone === 'wet' ? [1] : [-1, 1]) if (chance(i, side, 9) < 0.7) {
    const [a, b, reach] = [edge(s, side) * side, edge(end, side) * side, 0.9 + chance(i, side, 10) * 2.2];
    flat(mix(nature(site, 'sand'), [1, 1, 1], 0.3), 0.03, [s, a], [s + 2.6, a - side * reach], [end, b]);
  }
  for (let k = 0; k < (detail > 1 ? 3 : 1); k++) {
    const [d, t] = [(chance(i, k, 11) - 0.5) * 13, s + chance(i, k, 12) * 2.5];
    if (zone === 'wet' && d < 0) continue;
    flat(mix(sand, [1, 1, 1], 0.35), 0.025, [t, d], [t + 1.4, d + 0.16], [t + 3.4, d], [t + 1.4, d - 0.16]);
  }
  if (zone !== 'wet') return;
  // The last wave comes over the edge, and leaves long puddles.
  m.use('water');
  if (chance(i, 13) < 0.6) {
    const d = -1.6 - chance(i, 14) * 3.4;
    const paint = mix(nature(site, 'wet'), hex(0xb4dcee), 0.5);
    flat(paint, 0.028, [s + 0.2, d], [s + 1.2, d + 0.42], [s + 4.2, d + 0.5], [end - 0.2, d + 0.1]);
    flat(paint, 0.028, [s + 0.2, d], [end - 0.2, d + 0.1], [s + 4.6, d - 0.36], [s + 1.6, d - 0.4]);
  }
  m.use('matte', 0.2);
  const reach = (t: number) => -edge(t, -1) + 2.3 + Math.sin(t / 7) * 1.1 + Math.sin(t / 3.1) * 0.35;
  const parts = detail > 1 ? 3 : 1;
  for (let k = 0; k < parts; k++) {
    const [p, q] = [s + ((end - s) * k) / parts, s + ((end - s) * (k + 1)) / parts];
    flat(nature(site, 'foam'), 0.045, [p, reach(p) - 0.7], [p, reach(p)], [q, reach(q)], [q, reach(q) - 0.7]);
    flat(mix(nature(site, 'foam'), nature(site, 'shallow'), 0.45), 0.035, [p, -edge(p, -1) - 0.2], [p, reach(p) - 0.7], [q, reach(q) - 0.7], [q, -edge(q, -1) - 0.2]);
    flat(nature(site, 'foam'), 0.12, [p, -edge(p, -1) - 3.4], [p, -edge(p, -1) - 0.9], [q, -edge(q, -1) - 0.9], [q, -edge(q, -1) - 3.4]);
  }
}

/** The hole of the raft: one sees how deep it is, the ends of the planks, and what is left of the posts. */
function gap(site: Site): void {
  const { m, detail, from, to, at, edge, way } = site;
  const [first, last] = [BEACH_GAP.from, BEACH_GAP.to];
  if (from >= last || to <= first) return;
  const wood = nature(site, 'wood');
  const down = (t: number, d: number, y: number): V => { const [x, , z] = at(t, d, 0); return [x, y, z]; };
  const [a, b] = [Math.max(from, first), Math.min(to, last)];
  const [wx, , wz] = way((a + b) / 2);
  const cut = BEACH_GAP.right;
  m.base = at(a, 3, 0);
  // Dark water under the planks, lighter in the middle.
  m.use('water');
  m.face(dim(nature(site, 'deep'), 0.5), [0, 1, 0], down(a, cut, 0.04), down(a, edge(a, 1) + 1, 0.04), down(b, edge(b, 1) + 1, 0.04), down(b, cut, 0.04));
  m.use('wood');
  m.face(dim(wood, 0.34), [-wz, 0, wx], at(a, cut, -0.12), at(b, cut, -0.12), down(b, cut, -0.2), down(a, cut, -0.2));
  m.face(dim(wood, 0.72), [-wz, 0, wx], at(a, cut + 0.02, 0), at(b, cut + 0.02, 0), at(b, cut + 0.02, -0.2), at(a, cut + 0.02, -0.2));
  if (to >= last && from < last) {
    const end = last + 0.01;
    m.face(dim(wood, 0.3), [-wx, 0, -wz], at(end, cut, -0.12), at(end, edge(end, 1), -0.12), down(end, edge(end, 1), -0.2), down(end, cut, -0.2));
    m.face(mix(wood, [1, 1, 1], 0.5), [-wx, 0, -wz], at(end - 0.02, cut, 0.02), at(end - 0.02, edge(end, 1), 0.02), at(end - 0.02, edge(end, 1), -0.24), at(end - 0.02, cut, -0.24));
    // Planks that hang, and others that still reach out.
    for (let k = 0; k < 8; k++) {
      const d = cut + 0.4 + k * 1.12;
      const long = 0.8 + chance(k, 21) * 1.7;
      m.face(dim(wood, 0.8 + chance(k, 22) * 0.4), [-wx, 1, -wz], at(end, d, 0), at(end, d + 0.8, 0), at(end - long, d + 0.75, k % 2 ? -1.1 : -0.12), at(end - long * 0.8, d + 0.1, k % 2 ? -1 : -0.1));
    }
  }
  for (let s = first + 3, k = 0; s < last - 1; s += 5, k++) if (s >= from && s < to) {
    for (const d of [0.6, 3.6]) pile(m, at(s + chance(k, d) * 2, d + chance(k, d, 1), 0), 0.25 + chance(k, d, 2) * 0.8, detail, dim(wood, 0.66));
    const outer = at(s, edge(s, 1) + 0.6, 0);
    pile(m, outer, outer[1] + 1.1, detail, dim(wood, 0.8));
  }
  m.use('matte', 0.2);
  for (let s = Math.ceil(a / 2) * 2; s < b - 1; s += 2) m.face(nature(site, 'foam'), [0, 1, 0], down(s, cut + 0.1, 0.06), down(s + 0.9, cut + 0.5 + chance(s, 23) * 0.7, 0.06), down(s + 2, cut + 0.1, 0.06));
}

/** Posts and beams of the pier, barrels of the raft, walls of the mole. */
function under(site: Site, zone: Zone, s: number, end: number): void {
  const { m, detail, at, edge, way } = site;
  const wood = dim(nature(site, 'wood'), 0.62);
  const [wx, , wz] = way(s);
  for (const side of [-1, 1]) {
    if (side > 0 && inGap(s, end)) continue;
    const [a, b] = [side * (edge(s, side) + 0.25), side * (edge(end, side) + 0.25)];
    const out: V = [-wz * side, 0, wx * side];
    const wall = (paint: Paint, high: number, low: number, spread = 0) => {
      const foot = ([x, , z]: V): V => [x + out[0] * spread, low, z + out[2] * spread];
      m.face(paint, [out[0], 0.2, out[2]], at(s, a, high), at(end, b, high), foot(at(end, b, 0)), foot(at(s, a, 0)));
    };
    if (zone === 'mole') {
      m.use('matte');
      wall(dim(nature(site, 'stone'), 0.8 + chance(Math.round(s), side) * 0.12), 0, -1, 1.4);
      if (detail > 0 && s % 12 < 6) rock(m, at(s + 2, a + side * 3, -at(s, 0, 0)[1]), 1.5 + chance(Math.round(s), side, 2), detail, Math.round(s) + side, nature(site, 'rock'));
      continue;
    }
    m.use('wood');
    wall(wood, 0, at(s, 0, 0)[1] - 0.7);
    if (zone === 'raft') {
      m.use('enamel');
      for (let k = 0; k < (detail > 1 ? 3 : 1); k++) {
        const spot = at(s + 1 + k * 2, a + side * 0.3, 0);
        m.turn(pick(site.theme.shops.stripes, chance(Math.round(s), k, side)), [spot[0], -0.4, spot[2]], [[0.55, 0], [0.62, 0.9], [0.55, 1.8], [0, 1.8]], detail > 1 ? 7 : 5);
      }
    } else if (s % 12 < 6) {
      const spot = at(s + 1, a - side * 0.3, 0);
      m.bar(wood, [spot[0], -2, spot[2]], [spot[0], spot[1], spot[2]], 0.5);
      if (side > 0 && detail > 0) {
        const other = at(s + 1, -a + 0.3, 0);
        m.bar(wood, [other[0], 0.2, other[2]], [spot[0], spot[1] - 0.8, spot[2]], 0.28);
      }
    }
  }
}

/** The rock over the road: a rough vault, lamps, and the outside, which joins the hills. */
function tunnel(site: Site): void {
  const { m, detail, from, to, at, edge, glows, way } = site;
  const parts = detail > 1 ? 8 : 5;
  const stone = nature(site, 'rock');
  const vault = (s: number) => Array.from({ length: parts + 1 }, (_, k): V => {
    const angle = Math.PI * (k / parts);
    const rough = k === 0 || k === parts ? 0 : chance(Math.round(s), k) * 0.9 - 0.3;
    return at(s, -Math.cos(angle) * (edge(s, 1) + 1.6 + rough), k === 0 || k === parts ? -0.4 : 1.2 + Math.sin(angle) * (6.8 + rough));
  });
  const crust = (s: number) => [-RIM - 9, -19, -12, -5, 3, 11, 19, RIM + 9].map((d, k): V => {
    const [x, y, z] = at(s, d, 0);
    return [x, k === 0 || k === 7 ? land(x, z) - 0.5 : Math.max(land(x, z), y + 10.6 - Math.abs(d) * 0.12) + chance(Math.round(s), k, 3) * 1.6, z];
  });
  for (let s = from; s < to; s += 6) {
    if (zoneAt(s) !== 'tunnel') continue;
    const end = Math.min(to, s + 6);
    const [v0, v1, c0, c1] = [vault(s), vault(end), crust(s), crust(end)];
    const eye = at(s + 3, 0, 3);
    m.base = eye;
    m.use('matte');
    for (const side of [-1, 1]) m.face(dim(stone, 0.5), [0, 1, 0], at(s, side * edge(s, side), 0.05), at(end, side * edge(end, side), 0.05), at(end, side * (edge(end, side) + 2.6), 0.05), at(s, side * (edge(s, side) + 2.6), 0.05));
    for (let k = 0; k < parts; k++) m.face(dim(stone, 0.42 + chance(Math.round(s), k, 1) * 0.24), [eye[0] - v0[k][0], eye[1] - v0[k][1], eye[2] - v0[k][2]], v0[k], v1[k], v1[k + 1], v0[k + 1]);
    for (let k = 0; k < 7; k++) m.face(dim(stone, 0.8 + chance(Math.round(s), k, 2) * 0.34), [0, 1, 0], c0[k], c1[k], c1[k + 1], c0[k + 1]);
    for (const [here, vaulted, crusted, way1] of [[zoneAt(s - 6) !== 'tunnel', v0, c0, -1], [zoneAt(end) !== 'tunnel', v1, c1, 1]] as const) {
      if (!here) continue;
      // The mouth: from the vault to the crust, as a fan.
      const [wx, , wz] = way(s);
      for (let k = 0; k < parts; k++) {
        const [i, j] = [Math.round((k / parts) * 7), Math.round(((k + 1) / parts) * 7)];
        m.face(dim(stone, 0.86 + chance(k, 9) * 0.2), [wx * way1, 0, wz * way1], vaulted[k], vaulted[k + 1], crusted[j], crusted[i]);
      }
    }
    if (Math.round(s / 6) % 2 === 0) {
      const lamp = at(s + 3, 0, 7.2);
      m.use('enamel', 1.6);
      m.box(hex(0xffd890), lamp, [1.6, 0.16, 0.4], Math.atan2(-way(s)[0], -way(s)[2]), 'dlrfb');
      if (detail > 0) glows.push({ at: lamp, size: 5, paint: hex(0xffb860), strength: 0.35 }, { at: at(s + 3, 0, 0.06), size: 11, paint: hex(0xff9a40), strength: 0.24, flat: true });
    }
  }
}

/** What stands on both sides, by part of the lap. The sea is on the left of the sea front and of the sands. */
function things(site: Site): (() => void)[] {
  const { m, detail, at, edge, way, theme } = site;
  const cloths = theme.shops.stripes;
  const leaf = nature(site, 'leaf');
  const turnAt = (s: number, side: number) => { const [x, , z] = way(s); return Math.atan2(-z * -side, -x * side) + Math.PI; };
  const heading = (s: number) => { const [x, , z] = way(s); return Math.atan2(-x, -z); };
  const beside = (s: number, side: number, beyond: number): V => {
    const [x, y, z] = at(s, side * (edge(s, side) + beyond), 0);
    return [x, beyond < 4 ? y + 0.06 : y + (land(x, z) - y) * (beyond < 12 ? ((beyond - 3.6) / 8.4) * 0.62 : Math.min(1, 0.62 + ((beyond - 12) / 12) * 0.38)), z];
  };
  const on = (zones: string, gap: number, draw: (s: number, i: number, zone: Zone) => void, shift = 0) => every(site, gap, (s, i) => { if (zones.includes(zoneAt(s))) draw(s, i, zoneAt(s)); }, shift);
  return [
    () => gap(site),
    // Flags in rhythm, close to the edge.
    () => on('pier mole port dunes wet dry', 12, (s, i, zone) => {
      if (detail < 1 || inGap(s, s)) return;
      const side = i % 2 ? 1 : -1;
      const spots = zone === 'pier' || zone === 'mole' || zone === 'dry' ? [side] : [-1, 1];
      for (const one of spots) banner(m, at(s, one * (edge(s, one) + 1.1), 0), heading(s) + (one > 0 ? 0 : Math.PI), detail, pick(cloths, ((Math.floor(i / 6) * 2) % 5) / 5));
    }, 5),
    () => on('front dry', 15, (s, i) => { for (const side of [-1, 1]) palm(m, beside(s + side * 3, side, 2.6), detail, i * 2 + side, leaf); }, 4),
    () => on('front', 3.4, (s, i) => { if (i % 9 < 7 && s < 330) hut(m, beside(s, 1, 9.5), turnAt(s, 1), detail, i, cloths); }, 1),
    () => on('front wet dry', detail > 0 ? 5.5 : 11, (s, i, zone) => {
      for (let row = 0; row < (detail > 1 ? 3 : 2); row++) if (chance(i, row, 1) < 0.62) parasol(m, beside(s + chance(i, row, 2) * 3, zone === 'front' ? -1 : 1, 8 + row * 6 + chance(i, row, 3) * 3), detail, i * 3 + row, cloths);
    }),
    () => on('front wet', 170, (s) => watchTower(m, beside(s, -1, 13), heading(s) + Math.PI / 2, detail, pick(cloths, 0)), 90),
    () => on('dunes', 9, (s, i) => {
      for (const side of [-1, 1]) if (chance(i, side) < 0.75) pine(m, beside(s, side, 5.5 + chance(i, side, 2) * 14), detail, i * 2 + side, nature(site, 'pine'));
      if (detail > 1) for (const side of [-1, 1]) {
        const tuft = beside(s + 4, side, 4 + chance(i, side, 4) * 3);
        m.use('grass');
        for (let k = 0; k < 4; k++) { const a = k * 1.7 + i; m.face(dim(nature(site, 'grass'), 0.8 + k * 0.1), [Math.cos(a), 0.4, Math.sin(a)], tuft, [tuft[0] + Math.sin(a) * 0.5, tuft[1], tuft[2] + Math.cos(a) * 0.5], [tuft[0] + Math.sin(a) * 0.9, tuft[1] + 1, tuft[2] + Math.cos(a) * 0.9]); }
      }
    }),
    () => on('port', 9, (s, i) => { // crates of fish, and boats out of the water
      const spot = beside(s, 1, 5 + chance(i) * 2);
      if (i % 4 === 0) return boat(m, [spot[0], spot[1] + 0.35, spot[2]], heading(s) + 0.5, detail, i, 1.1, false, cloths);
      m.base = spot;
      m.use('wood');
      for (let k = 0; k < (detail > 1 ? 4 : 2); k++) m.box(k % 2 ? pick(cloths, chance(i, k)) : nature(site, 'wood'), [spot[0] + (k % 3) * 1.1, spot[1] + 0.35 + (k === 3 ? 0.7 : 0), spot[2] + (k % 2) * 0.5], [1, 0.7, 0.8], chance(i, k, 1), 'lrubf');
    }),
    () => on('mole', 11, (s, i) => { // moored on the side of the basin
      const [x, , z] = at(s, edge(s, 1) + 6.5, 0);
      if (s > 700 && s < 905) boat(m, [x, 0, z], heading(s) + (i % 2 ? Math.PI : 0) + 0.15, detail, i, 1.05 + chance(i, 4) * 0.35, chance(i, 5) < 0.4, cloths);
    }),
    () => on('pier raft', detail > 0 ? 22 : 44, (s, i) => { // out at sea, and round the jump
      const side = i % 2 ? 1 : -1;
      const [x, , z] = at(s, side * (edge(s, side) + 14 + chance(i, 1) * 22), 0);
      boat(m, [x, 0, z], chance(i, 2) * 6.3, detail, i, 1.3, true, cloths);
    }, 6),
    () => on('wet', 13, (s, i) => rock(m, beside(s, -1, 10 + chance(i) * 9), 0.5 + chance(i, 2), detail, i, nature(site, 'rock')), 3),
    () => crowd(site, (s, side) => { const zone = zoneAt(s); return zone === 'front' || zone === 'dry' || (zone === 'port' && side > 0) || (zone === 'wet' && side > 0 && s > 1960); }),
    () => lamps(site, (s) => ['front', 'port'].includes(zoneAt(s))),
  ];
}

/** Sea, waves, hills: one model for the whole place. */
function far(site: Site): void {
  const { m, at } = site;
  const up: V = [0, 1, 0];
  const line = Array.from({ length: Math.floor(path.length / 6) }, (_, i) => ({ s: i * 6, at: at(i * 6, 0, 0) })).filter(({ s }) => !overWater(zoneAt(s)));
  const [SIZE, X0, Z0] = [17, -500, -112];
  const [wide, deep] = [66, 34];
  const grid = Array.from({ length: (wide + 1) * (deep + 1) }, (_, n): V => {
    const [x, z] = [X0 + (n % (wide + 1)) * SIZE, Z0 + Math.floor(n / (wide + 1)) * SIZE];
    let [gap, road] = [Infinity, 0];
    for (const { at: [px, py, pz] } of line) { const d = (px - x) ** 2 + (pz - z) ** 2; if (d < gap) [gap, road] = [d, py]; }
    const high = land(x, z);
    // Under the road and its slopes, out of sight.
    return [x, Math.sqrt(gap) < RIM + 8 + SIZE * 0.35 ? Math.max(Math.min(high, road) - 0.8, Math.min(high, 0.15)) : high, z];
  });
  m.use('matte');
  for (let j = 0; j < deep; j++) for (let i = 0; i < wide; i++) {
    const n = j * (wide + 1) + i;
    const corners = [grid[n], grid[n + 1], grid[n + wide + 2], grid[n + wide + 1]];
    if (corners.every(([, y]) => y < -0.6)) continue;
    const [x, y, z] = [0, 1, 2].map((k) => corners.reduce((sum, corner) => sum + corner[k], 0) / 4);
    m.base = corners[0];
    const paint = soil(site, x, z, y);
    m.face(paint, up, corners[0], corners[1], corners[2]);
    m.face(dim(paint, 0.97), up, corners[0], corners[2], corners[3]);
  }
  // The sea: light by the shore, deep further out.
  m.use('water');
  const rows = [[60, 'shallow'], [-85, 'shallow'], [-125, 'sea'], [-260, 'sea'], [-520, 'deep'], [-1500, 'deep']] as const;
  for (let k = 0; k < 5; k++) for (let i = 0; i < 12; i++) {
    const [z0, z1] = [rows[k][0], rows[k + 1][0]];
    const [x0, x1] = [-1500 + i * 250, -1250 + i * 250];
    m.base = [(x0 + x1) / 2, 0, (z0 + z1) / 2];
    m.face(mix(nature(site, rows[k][1]), nature(site, rows[k + 1][1]), 0.5), up, [x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]);
  }
  // Foam: three lines that follow the shore.
  m.use('matte', 0.25);
  for (let x = -470; x < 246; x += 14) for (let k = 0; k < 3; k++) {
    const z = (px: number) => shore(px) - 1 - k * 9 + Math.sin(px / 19 + k * 2) * 2;
    if (k && chance(Math.round(x), k) < 0.3) continue;
    m.base = [x, 0, z(x)];
    m.face(nature(site, 'foam'), up, [x, 0.05, z(x)], [x + 14, 0.05, z(x + 14)], [x + 14, 0.05, z(x + 14) - 1.6 + k * 0.4], [x, 0.05, z(x) - 1.6 + k * 0.4]);
  }
  // Capes and an island at the end of the sea, hills behind the land.
  m.use('matte');
  for (const [layer, radius, most, veil] of [[0, 960, 104, 0.6], [1, 800, 48, 0.2]] as const) {
    const [sides, paint] = [44, mix(nature(site, 'hill'), hex(0xbfe0ee), veil)];
    const top = (i: number) => {
      const angle = ((i % sides) / sides) * Math.PI * 2;
      const z = 40 - Math.cos(angle) * radius;
      const island = !layer && [3, 4, 39, 40].includes(i % sides) ? 0.35 : 0;
      return most * Math.max(island, smooth((z + 330) / 260)) * (0.35 + chance(i % sides, layer, 3) * 0.75);
    };
    const spot = (i: number, y: number, near = 0): V => { const angle = (i / sides) * Math.PI * 2; return [Math.sin(angle) * (radius - near), y, 40 - Math.cos(angle) * (radius - near)]; };
    for (let i = 0; i < sides; i++) {
      const [a, b] = [top(i), top(i + 1)];
      if (a + b < 3) continue;
      // A spur between two tops: one side in the light, the other one in the shade.
      const [low0, low1, high0, high1, spur] = [spot(i, -4), spot(i + 1, -4), spot(i, a), spot(i + 1, b), spot(i + 0.3 + chance(i, layer, 4) * 0.4, Math.min(a, b) * 0.5, 70)];
      m.base = spur;
      const out: V = [-spur[0], 60, -spur[2]];
      m.face(dim(paint, 1.12), out, low0, spur, high0);
      m.face(dim(paint, 0.78), out, spur, low1, high1);
      m.face(dim(paint, 0.96), out, high0, spur, high1);
      m.face(dim(paint, 0.88), out, low0, low1, spur);
    }
  }
  for (let i = 0; i < 9; i++) boat(m, [-420 + i * 110 + chance(i) * 60, 0, -190 - chance(i, 2) * 220], chance(i, 3) * 6.3, 0, i, 1.6, true, site.theme.shops.stripes);
}

const count = piecesOf(path.length);
const middles = Array.from({ length: count }, (_, i) => { const s = Math.round(((i + 0.5) * path.length) / count); return { s, x: path.x[s], z: path.z[s] }; });
const inside = middles.map(({ s }) => zoneAt(s) === 'tunnel');
/** An open country: one sees all that is near enough, but not through the rock. */
const sees = middles.map((one, i) => middles.flatMap((other, j) => {
  const apart = Math.min((j - i + count) % count, (i - j + count) % count);
  if (apart <= 2) return [j];
  if ((inside[i] || inside[j]) && apart > 6) return [];
  return Math.hypot(one.x - other.x, one.z - other.z) < 400 ? [j] : [];
}));
const everywhere = middles.flatMap((_, i) => (inside[i] ? [] : [i]));
const landmarks: Landmark[] = [{ name: 'lighthouse', x: 466, y: 2.4, z: -216, from: everywhere }, { name: 'pavilion', x: 211, y: 3, z: -213, from: everywhere }];

/** White houses behind the sea front and round the port: x, z of a corner, width, depth, height. */
const house = ([x, z, wide, deep, high]: readonly number[]): Plot => ({ high, year: 0, ring: [[x, z], [x + wide, z], [x + wide, z + deep], [x, z + deep]], sides: [2, 1, 0, 1] });
const plots = [
  [-96, 27, 22, 14, 11], [-70, 28, 18, 14, 14], [-48, 27, 26, 15, 11], [-14, 28, 20, 14, 14], [12, 27, 24, 14, 11], [44, 28, 18, 13, 14], [70, 27, 26, 14, 11], [104, 28, 20, 14, 14], [130, 27, 22, 14, 11], [158, 28, 20, 13, 14],
].map(house).concat([
  // The port looks west, then north.
  ...[[488, -16, 13, 20, 8], [488, 6, 13, 18, 11], [489, 26, 13, 22, 8]].map((one) => ({ ...house(one), sides: [1, 0, 0, 2] })),
  ...[[418, 112, 24, 13, 11], [392, 126, 22, 13, 8]].map(house),
]);

export const BEACH: Place = {
  id: 'beach', credit: '', knots: BEACH_KNOTS, plots, landmarks, sees, most: 18,
  monuments: { lighthouse: (site, at) => lighthouse(site, at, 1.8), pavilion },
  build: (site) => [() => ground(site), () => tunnel(site), ...things(site)],
  far,
};
