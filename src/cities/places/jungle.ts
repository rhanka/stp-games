/**
 * An invented jungle. A camp, a climb under giant trees, a rope bridge high over the river, a ruined temple that one drives through, a ford. The
 * waterfall that feeds the river is seen from the camp, the climb and the bridge. The river is at height 0; it comes from -z.
 */
import { chance, dim, hex, type Mason, mix, type Paint, pick, type V } from '../mason';
import { type Path, pathOf } from '../path';
import { type Landmark, type Place, piecesOf } from '../place';
import { crowd, type Detail, every, marks, type Site } from '../street';
import { ball } from '../themes/bricksDay';
import { JUNGLE_KNOTS } from './jungleLine';
import { banner, hut, rock } from './seaBricks';

const path: Path = pathOf(JUNGLE_KNOTS);
/** Metres of the lap. */
export const JUNGLE_LAP = path.length;
/** Where each part of the lap begins, in metres. */
export const JUNGLE_ZONES = { camp: 0, climb: 120, bridge: 636, slope: 804, temple: 1170, woods: 1266, ford: 1640, bank: 1826 } as const;
/** In the bridge: metres of the lap where the planks are gone, beyond so many metres to the right of the line. */
export const JUNGLE_GAP = { from: 712, to: 736, right: -1.3 } as const;
type Zone = keyof typeof JUNGLE_ZONES;
const ORDER = Object.entries(JUNGLE_ZONES) as [Zone, number][];
export const jungleZoneAt = (s: number): Zone => {
  const at = ((s % path.length) + path.length) % path.length;
  if (at > path.length - 90) return 'camp'; // it stands on both sides of the line
  return ORDER.reduce((found, [name, from]) => (at >= from ? name : found), 'camp' as Zone);
};

const UP: V = [0, 1, 0];
const nature = (site: Site, name: string): Paint => site.theme.nature?.[name] ?? [1, 0, 1];
const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
const inGap = (s: number, end: number) => s + end > 2 * JUNGLE_GAP.from && s + end < 2 * JUNGLE_GAP.to;
const FALLS = [232, -322] as const;
/** The middle of the river, and half of its width. */
const river = (z: number) => FALLS[0] * smooth((-206 - z) / 96) + 9 * Math.sin(z / 47) * smooth((z + 180) / 60);
const wide = (z: number) => 30 - 8 * smooth((z + 160) / 60) + 40 * smooth((z - 280) / 50);
/** Height of the ground, without the road. */
function land(x: number, z: number): number {
  const bank = Math.abs(x - river(z)) - wide(z);
  if (bank < 0) return -2.5;
  const plain = 7 - 5 * smooth((z + 60) / 220) + 1.2 * Math.sin(x / 21 + z / 33) * smooth(bank / 60);
  const rim = 58 * smooth((Math.hypot(x, z * 0.9) - 432) / 110);
  const cliff = 84 * smooth((-292 - z) / 26) * (0.86 + 0.14 * Math.sin(x / 37));
  return -2.5 + (plain + 2.5) * smooth(bank / (z > 255 ? 40 : 14)) + Math.max(rim, cliff);
}
const soil = (site: Site, x: number, z: number, high: number): Paint => {
  const some = chance(Math.round(x), Math.round(z));
  if (z < -290 && high > 12 && high < 78) return dim(nature(site, 'rock'), 0.42 + some * 0.26); // dark, for the white of the fall
  if (high < 0.6) return dim(nature(site, 'rock'), 0.8 + some * 0.3);
  return dim(mix(nature(site, 'floor'), nature(site, 'moss'), some), 0.86 + some * 0.24);
};

/** A trunk on its roots, bigger than any house, and the first leaves far above the road. */
export function giant(m: Mason, [x, y, z]: V, detail: Detail, seed: number, bark: Paint, leaf: Paint): void {
  const [tall, thick, turn] = [15 + chance(seed, 1) * 7, 1 + chance(seed, 2) * 0.8, chance(seed, 3) * 6];
  m.base = [x, y, z];
  m.use('wood');
  m.turn((ring) => dim(bark, 0.8 + ring * 0.12), [x, y - 0.6, z], [[thick * 1.5, 0], [thick, 2.6], [thick * 0.8, tall]], detail > 1 ? 8 : 5);
  if (detail > 0) for (let k = 0; k < 5; k++) {
    const angle = turn + (k / 5) * Math.PI * 2;
    const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
    const foot: V = [x + dx * thick * 3.1, y - 0.5, z + dz * thick * 3.1];
    for (const side of [-1, 1]) m.face(dim(bark, side > 0 ? 1.08 : 0.72), [dz * side, 0.3, -dx * side], [x, y + 4.4, z], [x + dx * thick, y - 0.5, z + dz * thick], foot);
  }
  m.use('leaf');
  const sides = detail > 1 ? 7 : 5;
  ball(m, dim(leaf, 0.8 + chance(seed, 4) * 0.3), [x, y + tall, z], 6 + chance(seed, 5) * 2, sides, 0.42);
  if (detail > 0) ball(m, dim(leaf, 1.12), [x + 3.4 * Math.sin(turn), y + tall - 3, z + 3.4 * Math.cos(turn)], 3.6, sides, 0.45);
}

/** Leaves as long as an arm, from one foot. `size` in metres. */
export function broadLeaves(m: Mason, [x, y, z]: V, detail: Detail, seed: number, size: number, leaf: Paint): void {
  const count = detail > 1 ? 7 : 5;
  m.base = [x, y, z];
  m.use('leaf');
  for (let k = 0; k < count; k++) {
    const angle = (k / count) * Math.PI * 2 + chance(seed, 1) * 6;
    const [dx, dz, long, rise] = [Math.sin(angle), Math.cos(angle), size * (0.8 + chance(seed, k, 2) * 0.45), size * (0.55 + chance(seed, k, 3) * 0.45)];
    const at = (far: number, side: number, up: number): V => [x + dx * far * long - dz * side, y + up, z + dz * far * long + dx * side];
    for (const side of [-1, 1]) {
      const out: V = [-dz * side * 0.6, 1, dx * side * 0.6];
      const paint = dim(leaf, (side > 0 ? 1.06 : 0.8) + chance(seed, k, 4) * 0.2);
      m.face(paint, out, at(0.05, 0, 0), at(0.55, 0, rise), at(0.6, side * size * 0.24, rise * 0.8));
      m.face(paint, out, at(0.55, 0, rise), at(1, 0, rise * 0.45), at(0.6, side * size * 0.24, rise * 0.8));
    }
  }
}

/** A branch from one side of the road to the other, and what hangs from it. */
function arch(site: Site, s: number, seed: number): void {
  const { m, detail, at, edge } = site;
  const [left, right, high] = [-edge(s, -1) - 4, edge(s, 1) + 4, 9.4 + chance(seed, 1) * 2.4];
  const parts = detail > 1 ? 6 : 4;
  const over = (k: number): V => at(s + Math.sin(k * 2 + seed) * 1.2, left + ((right - left) * k) / parts, high * (0.62 + 0.38 * Math.sin((k / parts) * Math.PI)) + (k === 0 || k === parts ? -8 : 0));
  m.base = at(s, 0, high);
  m.use('wood');
  for (let k = 0; k < parts; k++) m.bar(dim(nature(site, 'bark'), 0.9 + (k % 2) * 0.16), over(k), over(k + 1), 0.7);
  m.use('leaf');
  for (let k = 0; k < parts * 2; k++) {
    const from = over(Math.floor(k / 2) + 0.5);
    const base = over(Math.floor(k / 2));
    const [x, z] = k % 2 ? [from[0], from[2]] : [base[0], base[2]];
    const top = k % 2 ? from[1] : base[1];
    const long = 1.6 + chance(seed, k, 2) * 2.6;
    if (top - long < at(s, 0, 4.6)[1]) continue; // never before the eye
    m.bar(dim(nature(site, 'leaf'), 0.8 + chance(seed, k) * 0.5), [x, top, z], [x, top - long, z], 0.13);
    if (detail > 0) ball(m, nature(site, k % 3 ? 'leaf' : 'bright'), [x, top + 0.3, z], 1.5 + chance(seed, k, 3), 5, 0.5);
  }
}

const RIM = 22;
/** The track of a stretch, and the ground on both sides. */
function ground(site: Site): void {
  const { m, theme: { barrier }, from, to, at, edge } = site;
  for (let s = from; s < to; s += 6) {
    const end = Math.min(to, s + 6);
    const [zone, i] = [jungleZoneAt(s), Math.round(s / 6)];
    m.base = at(s, 0, 0);
    const strip = (paint: Paint, a: number, b: number, y: number, c = a, d = b) => m.face(paint, UP, at(s, a, y), at(s, b, y), at(end, d, y), at(end, c, y));
    if (zone === 'bridge') bridge(site, s, end);
    else {
      m.use('matte');
      for (const side of [-1, 1]) {
        const line = (t: number) => [[0, 0], [3, 0.1], [11, 0.65], [RIM, 1]].map(([beyond, share], k): V => {
          const [x, y, z] = at(t, side * (edge(t, side) + beyond), 0);
          return [x, y + (Math.max(-0.6, land(x, z)) - y) * share + (k === 0 ? 0.04 : k === 3 ? -0.4 : 0), z];
        });
        const [near, far] = [line(s), line(end)];
        for (let k = 0; k < 3; k++) m.face(k === 0 ? dim(nature(site, 'floor'), 0.9 + chance(i, side) * 0.3) : soil(site, near[k + 1][0], near[k + 1][2], near[k + 1][1]), UP, near[k], far[k], far[k + 1], near[k + 1]);
      }
      if (site.road && !site.bare(s)) track(site, zone, s, end, strip);
    }
    if (!site.road || site.bare(s)) continue;
    m.use('matte');
    if (zone === 'bridge') continue;
    marks(site, s, end);
    if (zone !== 'temple') for (const side of [-1, 1] as const) barrier(site, s, end, side);
  }
}
/** Red earth with its ruts; flags of stone in the temple; the ford: water on the left, stones on the right. */
function track(site: Site, zone: Zone, s: number, end: number, strip: (paint: Paint, a: number, b: number, y: number, c?: number, d?: number) => void): void {
  const { m, detail, at, edge } = site;
  const i = Math.round(s / 6);
  const [a, b, c, d] = [-edge(s, -1), edge(s, 1), -edge(end, -1), edge(end, 1)];
  const earth = nature(site, 'earth');
  if (zone === 'ford') {
    m.use('water');
    strip(dim(nature(site, 'water'), 0.94 + chance(i) * 0.12), a, 0, 0.02, c, 0);
    m.use('matte');
    strip(dim(nature(site, 'stone'), 0.86 + chance(i, 1) * 0.16), 0, b, 0, 0, d);
    if (detail > 0) {
      for (let k = 0; k < 3; k++) { const x = -1.2 - chance(i, k) * 5; m.face(nature(site, 'foam'), UP, at(s + k * 2, x, 0.05), at(s + k * 2 + 0.7, x + 0.9, 0.05), at(s + k * 2 + 2.6, x + 0.2, 0.05)); }
      strip(nature(site, 'foam'), -0.25, 0.1 + chance(i, 5) * 0.5, 0.04, -0.25, 0.1 + chance(i + 1, 5) * 0.5);
      for (const t of [s, s + 3]) m.face(dim(nature(site, 'stone'), 0.66), UP, at(t, 0.3, 0.02), at(t, b, 0.02), at(t + 0.25, b, 0.02), at(t + 0.25, 0.3, 0.02));
    }
    return;
  }
  m.use('matte');
  if (zone === 'temple') {
    strip(dim(nature(site, 'stone'), 0.72 + chance(i) * 0.1), a, b, 0, c, d);
    if (detail > 0) for (const t of [s, s + 3]) m.face(dim(nature(site, 'stone'), 0.5), UP, at(t, a, 0.02), at(t, b, 0.02), at(t + 0.25, b, 0.02), at(t + 0.25, a, 0.02));
    return;
  }
  strip(dim(earth, 0.95 + chance(i) * 0.1), a, b, 0, c, d);
  if (detail < 1) return;
  for (const [k, middle] of [-3.6, 1, 4.4].entries()) {
    const line = (t: number) => middle + Math.sin(t / 25 + k * 2) * 1.1;
    for (const wheel of [-0.75, 0.75]) strip(nature(site, 'rut'), line(s) + wheel - 0.22, line(s) + wheel + 0.22, 0.02, line(end) + wheel - 0.22, line(end) + wheel + 0.22);
  }
  // Grass comes over the edge, and light falls through the leaves.
  for (const side of [-1, 1]) if (chance(i, side, 3) < 0.7) m.face(dim(nature(site, 'moss'), 0.9 + chance(i, side) * 0.2), UP, at(s, side * edge(s, side), 0.03), at(s + 3, side * (edge(s, side) - 0.8 - chance(i, side, 4) * 1.6), 0.03), at(end, side * edge(end, side), 0.03));
  for (let k = 0; k < 3; k++) if (chance(i, k, 6) < 0.6) {
    const [t, x] = [s + chance(i, k, 7) * 3, (chance(i, k, 8) - 0.5) * 11];
    m.face(mix(earth, nature(site, 'gold'), 0.22), UP, at(t, x, 0.025), at(t + 1.3, x + 0.6, 0.025), at(t + 3, x + 0.1, 0.025), at(t + 1.6, x - 0.5, 0.025));
  }
}
/** Planks on ropes, high over the river. On its right, in the middle, they are gone. */
function bridge(site: Site, s: number, end: number): void {
  const { m, detail, at, edge } = site;
  const wood = nature(site, 'wood');
  const parts = detail > 2 ? 6 : detail > 1 ? 4 : detail > 0 ? 2 : 1;
  for (let i = 0; i < parts; i++) {
    const [p, q] = [s + ((end - s) * i) / parts, s + ((end - s) * (i + 1)) / parts];
    const right = inGap(p, q) ? JUNGLE_GAP.right + chance(Math.round(p * 2), 6) * 0.7 : edge(p, 1);
    const paint = dim(wood, 0.8 + chance(Math.round(p * 2)) * 0.4);
    m.use('wood', 0, Math.round(p) % 5);
    m.face(paint, UP, at(p, -edge(p, -1), 0), at(p, right, 0), at(q - (detail > 1 ? 0.14 : 0), right, 0), at(q - (detail > 1 ? 0.14 : 0), -edge(q, -1), 0));
    if (detail > 1) m.face(dim(paint, 0.5), [at(p, 0, 0)[0] - at(q, 0, 0)[0], 0, at(p, 0, 0)[2] - at(q, 0, 0)[2]], at(p, -edge(p, -1), 0), at(p, right, 0), at(p, right, -0.22), at(p, -edge(p, -1), -0.22));
  }
  const rope = hex(0xe8cf98);
  for (const side of [-1, 1]) {
    const gone = side > 0 && inGap(s, end);
    const [a, b] = [side * (edge(s, side) + 0.25), side * (edge(end, side) + 0.25)];
    // The great ropes hang between two gates, and hold the planks by smaller ones.
    const sag = (t: number) => 1.15 + 7 * ((t - (JUNGLE_ZONES.bridge + JUNGLE_ZONES.slope) / 2) / 84) ** 2;
    m.use('cloth');
    m.bar(rope, at(s, a, sag(s)), at(end, b, sag(end)), 0.3);
    if (gone) continue;
    m.bar(dim(rope, 0.85), at(s, a, 0.55), at(end, b, 0.55), 0.18);
    m.use('wood');
    m.bar(dim(wood, 0.6), at(s, a, -0.15), at(end, b, -0.15), 0.36);
    m.use('cloth');
    for (const t of detail > 1 ? [s, s + 2, s + 4] : [s]) m.bar(dim(rope, 0.9), at(t, a, -0.1), at(t, a, sag(t)), 0.1);
  }
  if (s <= JUNGLE_GAP.to && end > JUNGLE_GAP.to - 0.01 && s < JUNGLE_GAP.to) for (let k = 0; k < 7; k++) {
    const [d, t] = [JUNGLE_GAP.right + 0.5 + k * 1.15, JUNGLE_GAP.to];
    m.use('wood');
    m.face(dim(wood, 0.7 + chance(k) * 0.5), [0, 1, 1], at(t, d, 0), at(t, d + 0.8, 0), at(t - 0.6, d + 0.75, -1.4 - chance(k, 2) * 2), at(t - 0.4, d + 0.1, -1.2 - chance(k, 3) * 2));
  }
  for (const gate of [JUNGLE_ZONES.bridge, JUNGLE_ZONES.slope]) if (gate >= s && gate <= end) for (const side of [-1, 1]) {
    m.use('wood');
    m.bar(dim(wood, 0.75), at(gate, side * (edge(gate, side) + 0.4), -9), at(gate, side * (edge(gate, side) + 0.4), 8.6), 0.9);
  }
}

/** Walls, pillars and lintels of an old temple: its roof is gone here and there. Two great heads keep the way in. */
function temple(site: Site): void {
  const { m, detail, from, to, at, edge, glows } = site;
  const stone = nature(site, 'stone');
  for (let s = from; s < to; s += 6) {
    if (jungleZoneAt(s) !== 'temple') continue;
    const [end, i] = [Math.min(to, s + 6), Math.round(s / 6)];
    const [here, there] = [at(s, 0, 0), at(end, 0, 0)];
    const along: V = [there[0] - here[0], 0, there[2] - here[2]];
    m.base = here;
    for (const side of [-1, 1]) {
      const wall = (paint: Paint, d: number, low: number, high: number) => m.face(paint, [-along[2] * -side, 0, along[0] * -side], at(s, side * (edge(s, side) + d), low), at(end, side * (edge(end, side) + d), low), at(end, side * (edge(end, side) + d), high), at(s, side * (edge(s, side) + d), high));
      m.use('matte');
      wall(dim(stone, 0.5 + chance(i, side) * 0.1), 0.4, 0, 1.2);
      wall(dim(stone, 0.66 + chance(i, side, 2) * 0.12), 0.9, 1.2, 4.4 + chance(i, side, 3) * 2.4);
      if (i % 2 === 0) {
        const column = (d: number, y: number): V => at(s, side * (edge(s, side) + d), y);
        m.bar(dim(stone, 0.95), column(0.7, -0.3), column(0.7, 7.4), 1.5);
        m.bar(dim(stone, 1.12), column(0.7, 6.2), column(0.7, 7.2), 2.1);
      }
    }
    if (i % 2 === 0) {
      m.bar(dim(stone, 0.86), at(s, -edge(s, -1) - 2, 8.1), at(s, edge(s, 1) + 2, 8.1), 1.6);
      m.use('leaf');
      if (detail > 0) for (let k = 0; k < 5; k++) m.bar(dim(nature(site, 'leaf'), 0.8 + chance(i, k) * 0.5), at(s - 0.9, -6 + k * 3, 7.9), at(s - 0.9, -6 + k * 3 + 0.2, 7.9 - 0.8 - chance(i, k, 2) * 1.8), 0.2);
      glows.push({ at: at(s, (i % 4 ? 1 : -1) * 6.4, 3.2), size: 4, paint: hex(0xffa53a), strength: 0.5 });
      m.use('enamel', 1.6);
      m.bar(hex(0xffc45a), at(s - 1, (i % 4 ? 1 : -1) * 6.6, 2.7), at(s - 1, (i % 4 ? 1 : -1) * 6.6, 3.5), 0.4);
    } else if (chance(i, 9) < 0.55) {
      m.use('matte');
      const [a, b] = [edge(s, 1) + 2, edge(end, 1) + 2];
      m.face(dim(stone, 0.4), [0, -1, 0], at(s - 5, -a, 8.6), at(s - 5, a, 8.6), at(end, b, 8.6), at(end, -b, 8.6));
      m.face(dim(nature(site, 'moss'), 0.9), UP, at(s - 5, -a, 9), at(s - 5, a, 9), at(end, b, 9), at(end, -b, 9));
    }
  }
}
function head(site: Site, s: number, side: number): void {
  const { m, at, way, glows } = site;
  const stone = nature(site, 'stone');
  const [wx, , wz] = way(s);
  const turn = Math.atan2(-wx, -wz);
  const put = (d: number, y: number, back: number) => at(s - back, side * 13 + d, y);
  m.base = put(0, 0, 0);
  m.use('matte');
  m.box(dim(stone, 0.7), put(0, 0.8, 0), [7.4, 2.4, 6], turn, 'lrubf');
  m.box(stone, put(0, 6, 0), [6, 8, 5], turn, 'lrubf');
  m.box(dim(stone, 1.1), put(0, 10.6, 0), [7, 1.4, 5.8], turn, 'lrubf');
  m.box(dim(stone, 1.12), put(0, 6.2, 2.9), [1.3, 3.4, 1.2], turn, 'lrubf');
  m.box(dim(stone, 1.05), put(0, 8.6, 2.8), [5, 0.8, 1], turn, 'lrubf');
  m.box(dim(stone, 0.34), put(0, 3.4, 2.6), [3.6, 0.8, 0.3], turn, 'lrubf');
  for (const eye of [-1.55, 1.55]) {
    m.use('enamel', 1.3);
    m.box(hex(0xffc23a), put(eye, 7.5, 2.65), [1.1, 0.8, 0.4], turn, 'lrubf');
    glows.push({ at: put(eye, 7.5, 3.2), size: 3.4, paint: hex(0xffb030), strength: 0.4 });
  }
}

/** What stands on both sides: few kinds, many of each. */
function things(site: Site): (() => void)[] {
  const { m, detail, at, edge, way, theme, glows } = site;
  const cloths = theme.shops.stripes;
  const heading = (s: number) => { const [x, , z] = way(s); return Math.atan2(-x, -z); };
  const beside = (s: number, side: number, beyond: number): V => {
    const [x, y, z] = at(s, side * (edge(s, side) + beyond), 0);
    return [x, y + (Math.max(-0.4, land(x, z)) - y) * smooth((beyond - 2) / 14), z];
  };
  const on = (zones: string, gap: number, draw: (s: number, i: number) => void, shift = 0) => every(site, gap, (s, i) => { if (zones.includes(jungleZoneAt(s))) draw(s, i); }, shift);
  const dry = ([x, , z]: V) => Math.abs(x - river(z)) > wide(z) + 5;
  return [
    () => on('climb slope woods bank camp', detail > 0 ? 9 : 12, (s, i) => {
      for (const side of [-1, 1]) {
        if (jungleZoneAt(s) === 'camp' && (i + side) % 4 === 0) continue;
        const spot = beside(s, side, (jungleZoneAt(s) === 'camp' ? 15 : 5) + chance(i, side) * 12);
        if (dry(spot)) giant(m, spot, detail, i * 2 + side, nature(site, 'bark'), nature(site, i % 3 ? 'leaf' : 'dark'));
      }
    }),
    () => detail > 0 && on('climb slope woods bank ford temple', detail > 1 ? 4 : 6, (s, i) => {
      for (const side of [-1, 1]) {
        const zone = jungleZoneAt(s);
        if (chance(i, side, 1) < 0.85) broadLeaves(m, beside(s, side, (zone === 'temple' ? 3.4 : 1.5) + chance(i, side, 2) * 2.6), detail, i * 2 + side, 1.3 + chance(i, side, 3) * 1.5, nature(site, chance(i, side, 4) < 0.5 ? 'bright' : 'leaf'));
      }
    }),
    () => on('climb slope woods', 27, (s, i) => arch(site, s, i), 8),
    () => on('climb slope woods bank', 18, (s, i) => glows.push({ at: at(s, (chance(i, 2) - 0.5) * 8, 0.07), size: 7 + chance(i) * 4, paint: nature(site, 'gold'), strength: 0.2, flat: true }, { at: at(s, (i % 2 ? 1 : -1) * 9, 6), size: 15, paint: nature(site, 'gold'), strength: 0.2 })),
    () => on('camp', 10, (s, i) => { for (const side of [-1, 1]) if ((i + side) % 3) hut(m, beside(s, side, 8), heading(s) + side * (Math.PI / 2), detail, i * 2 + side, cloths); }, 3),
    () => on('camp', 12, (s, i) => banner(m, at(s, (i % 2 ? 1 : -1) * (edge(s, 1) + 1), 0), heading(s) + (i % 2 ? 0 : Math.PI), detail, pick(cloths, (i % 3) / 3)), 5),
    () => crowd(site, (s) => jungleZoneAt(s) === 'camp'),
    () => on('ford', 7, (s, i) => { for (const side of [-1, 1]) rock(m, at(s, side * (edge(s, side) + 3 + chance(i, side) * 9), -0.8), 0.8 + chance(i, side, 2) * 1.6, detail, i + side, nature(site, 'rock')); }),
    () => every(site, JUNGLE_LAP, (s) => { for (const side of [-1, 1]) head(site, s, side); }, JUNGLE_ZONES.temple - 5),
  ];
}

/** The great fall: sheets of water one before the other, its pool, and the mist at its foot. */
function falls({ m, theme, detail, glows }: Site, [x, y, z]: V): void {
  const paint = (name: string): Paint => theme.nature?.[name] ?? [1, 1, 1];
  const top = 82;
  m.base = [x, 40, z];
  // It looks at the bridge, where everybody comes from.
  const at = (right: number, high: number, front: number): V => [x + right * 0.74 - front * 0.67, y + high, z + right * 0.67 + front * 0.74];
  for (let k = 0; k < 11; k++) {
    const [left, half, out] = [-30 + k * 6, 3.6 + chance(k) * 2, 1 + (k % 3) * 1.5];
    const step = 26 + chance(k, 2) * 14;
    m.use('water', 0.55);
    const sheet = (tone: Paint, a: number, b: number, za: number, zb: number) => m.face(tone, [-0.67, 0.2, 0.74], at(left - half, a, za), at(left + half, a, za), at(left + half, b, zb), at(left - half, b, zb));
    sheet(mix(paint('water'), paint('foam'), 0.5 + (k % 3) * 0.25), top - chance(k, 3) * 2, step, out, out + 2);
    sheet(mix(paint('water'), paint('foam'), 0.7 + (k % 2) * 0.3), step, 0, out + 2, out + 6);
  }
  for (const side of [-1, 1]) for (let k = 0; k < 5; k++) rock(m, at(side * (48 - k), k * 18, -2 - k * 2), 20 - k, detail, k + side, dim(paint('rock'), 0.5));
  for (let k = 0; k < 10; k++) rock(m, at(8 + (k % 2) * 20, 8 + Math.floor(k / 2) * 15, -19), 19, detail, k, dim(paint('rock'), 0.5));
  m.use('matte', 0.3);
  m.turn(paint('foam'), [x, 0.05, z + 10], [[42, 0], [18, 1.2], [0, 1.6]], 12);
  for (let k = 0; k < 5; k++) glows.push({ at: [x - 30 + k * 15, y + 6 + (k % 2) * 7, z + 14], size: 44, paint: hex(0xe8fff0), strength: 0.22 });
}

/** The ground out of reach, the river, and the roof of the trees: one model for the whole place. */
function far(site: Site): void {
  const { m, at } = site;
  const every6 = Array.from({ length: Math.floor(path.length / 6) }, (_, i) => ({ s: i * 6, at: at(i * 6, 0, 0) }));
  const line = every6.filter(({ s }) => jungleZoneAt(s) !== 'bridge');
  const [SIZE, X0, Z0, count] = [20, -500, -400, 46];
  const away = (x: number, z: number, from = line) => from.reduce((best, { at: [px, py, pz] }) => { const d = Math.hypot(px - x, pz - z); return d < best[0] ? [d, py] : best; }, [1e9, 0]);
  const grid = Array.from({ length: (count + 1) ** 2 }, (_, n): V => {
    const [x, z] = [X0 + (n % (count + 1)) * SIZE * 1.08, Z0 + Math.floor(n / (count + 1)) * SIZE];
    const [gap, road] = away(x, z);
    const high = land(x, z);
    return [x, gap < RIM + 15 ? Math.min(high, road) - 0.9 : high, z];
  });
  m.use('matte');
  for (let j = 0; j < count; j++) for (let i = 0; i < count; i++) {
    const n = j * (count + 1) + i;
    const [a, b, c, d] = [grid[n], grid[n + 1], grid[n + count + 2], grid[n + count + 1]];
    if (Math.max(a[1], b[1], c[1], d[1]) < -1) continue;
    const [x, y, z] = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4);
    m.base = a;
    const paint = soil(site, x, z, y);
    m.use('matte');
    m.face(paint, UP, a, b, c);
    m.face(dim(paint, 0.94), UP, a, c, d);
    // Tree tops, where nobody drives.
    if (y > 1.5 && (z > -290 || y > 78) && away(x, z, every6)[0] > 44 && chance(i, j) < (Math.hypot(x, z) < 330 ? 0.55 : 0.32)) {
      m.use('leaf');
      const tone = dim(nature(site, chance(i, j, 2) < 0.5 ? 'dark' : 'leaf'), 0.75 + chance(i, j, 3) * 0.45);
      m.turn((ring) => dim(tone, 0.8 + ring * 0.22), [x, y - 1, z], [[8, -1], [11.5, 8], [4.5, 15 + chance(i, j, 4) * 5]], 5);
    }
  }
  m.use('water');
  for (let k = 0; k < 24; k++) {
    const [z0, z1] = [-340 + k * 32, -308 + k * 32];
    m.base = [river(z0), 0, z0];
    const [w0, w1] = [wide(z0) + 26, wide(z1) + 26];
    m.face(mix(nature(site, 'water'), nature(site, 'deep'), 0.25 + chance(k) * 0.4), UP, [river(z0) - w0, 0, z0], [river(z0) + w0, 0, z0], [river(z1) + w1, 0, z1], [river(z1) - w1, 0, z1]);
  }
  m.use('matte', 0.25);
  for (let k = 0; k < 60; k++) {
    const z = -300 + k * 11;
    const x = river(z) + (chance(k) - 0.5) * wide(z) * 1.7;
    m.base = [x, 0, z];
    m.face(nature(site, 'foam'), UP, [x, 0.06, z], [x + 1.1, 0.06, z + 3], [x + 0.2, 0.06, z + 9], [x - 0.8, 0.06, z + 4]);
  }
}

const pieces = piecesOf(path.length);
const middles = Array.from({ length: pieces }, (_, i) => Math.round(((i + 0.5) * path.length) / pieces));
/** Trees hide what is far: one sees along the track, and from the bridge down the whole river. */
const sees = middles.map((s, i) => middles.flatMap((t, j) => {
  const apart = Math.min((j - i + pieces) % pieces, (i - j + pieces) % pieces);
  const open = jungleZoneAt(s) === 'bridge' || jungleZoneAt(s) === 'ford' ? 260 : 172;
  return apart <= 2 || Math.hypot(path.x[s] - path.x[t], path.z[s] - path.z[t]) < open ? [j] : [];
}));
const landmarks: Landmark[] = [{ name: 'falls', x: FALLS[0], y: 0, z: FALLS[1] + 26, from: middles.map((_, i) => i) }];

export const JUNGLE: Place = {
  id: 'jungle', credit: '', knots: JUNGLE_KNOTS, plots: [], landmarks, sees, most: 18, monuments: { falls },
  build: (site) => [() => ground(site), () => temple(site), ...things(site)],
  far,
};
