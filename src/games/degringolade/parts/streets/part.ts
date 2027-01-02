import { cap, hex } from '../../../../cities/mason';
import { piecesOf, type Place } from '../../../../cities/place';
import type { Site } from '../../../../cities/street';
import type { Theme } from '../../../../cities/theme';
import { DAY } from '../../../../gl3d/moods';
import { mapCredit } from '../../preview';
import { paint } from '../../solid';
import type { Part } from '../../world';
import { building, neighbours } from './building';
import { unpack, type Axis, type Pack, type Point } from './layout';
import { camera, measure } from './line';
import { piece } from './monument';
import { prop, street } from './street';

const stone = hex(0xc9c4ba), dark = hex(0x354157);
const empty = () => {};
const daylight: Theme = {
  id: 'streets', year: 2027, night: false,
  mood: {
    ...DAY, pool: undefined, key: { direction: [-0.54, 0.7, 0.47], color: [1.6, 1.45, 1.28], soft: 0.14 },
    haze: { color: [0.67, 0.77, 0.87], density: 0.0028, start: 34, most: 0.87, sun: [0.16, 0.1, 0.04] },
    backdrop: { top: [0.1, 0.34, 0.69], middle: [0.58, 0.76, 0.95], bottom: [0.92, 0.94, 0.97], horizon: 0.49 },
  },
  fog: { near: 40, far: 510, color: [0.8, 0.88, 0.95, 1] },
  road: { coat: [dark, 'stone'], pavement: [stone, 'stone'], line: null, glow: 0, wet: null },
  extras: [], walls: [stone], wall: 'stone', glass: [dark], frame: stone, trim: stone, rail: dark,
  house: { storey: 3, ground: 4, window: [1, 2], bay: 3, deep: 0, added: 0 },
  roof: { paints: [dark], high: 3, inset: 1, material: 'stone' }, lit: { share: 0, glow: 0, paints: [], shops: 0 },
  shops: { paints: [], awnings: 0, stripes: [] }, signs: { paints: [], glow: 0, hanging: false, words: { en: [], fr: [] } },
  lamp: empty, barrier: empty, person: empty, crowd: { density: 0, paints: [] },
};

/** Spatial ownership is independent of visibility. A house spanning two districts
 * is still generated once. The existing city cache does frustum and budget selection. */
export function streets(id: `paris-${string}`, data: Pack): Part {
  const { road, houses, street: objects, monuments, crossings, water, turns } = unpack(data);
  const { path, stations, pace, edge } = measure(road);
  const { x, z, high, length, half } = path;
  const ground = Math.min(0, ...high);
  const count = piecesOf(length), size = length / count;
  const pieces = Array.from({ length: count }, (_, i) => i);
  const districts = pieces.map(() => [] as ((s: Site) => void)[]);
  const add = (s: number, draw: (site: Site) => void) => districts[Math.floor(s / size) % count].push(draw);
  function nearest([a, b]: Point) {
    let best = Infinity, index = 0;
    for (let j = 0; j < length; j += 2) {
      const d = (x[j] - a) ** 2 + (z[j] - b) ** 2;
      if (d < best) { best = d; index = j }
    }
    return index;
  }
  const owners = houses.map(h => nearest(h.rings[0][h.fronts?.[0][0] ?? 0]));
  const tops = neighbours(houses, owners.map(s => high[s]));
  owners.forEach((s, i) => add(s, site => building(site, houses[i], high[s], tops, ground)));
  for (const o of objects) {
    const s = nearest(o.at);
    add(s, site => prop(site, o, high[s]));
  }
  for (let i = 0; i < road.length - 1; i++) {
    // A long mapped link must not disappear as its owning district passes
    // behind the camera. Half a fragment plus half a district fits in 26 m.
    const length = stations[i + 1] - stations[i], count = Math.ceil(length / 14);
    const a = road[i], b = road[i + 1];
    const at = (j: number) => j >= count ? road[(i + 1 + j - count) % (road.length - 1)] :
      a.map((v, k) => k === 2 || k === 4 ? v : v + (b[k] - v) * j / count) as Axis;
    for (let j = 0; j < count; j++) {
      const p = at(j), q = at(j + 1), r = at(j + 2);
      add(stations[i] + length * (j + 0.5) / count, site => street(site, p, q, r, !j && crossings.includes(i)));
    }
  }
  const centre = (i: number) => Math.round((i + 0.5) * size);
  const near = (a: number, b: number, reach: number) => pieces.filter(j => Math.hypot(x[centre(j)] - a, z[centre(j)] - b) < reach);
  const place: Place = {
    id, credit: mapCredit, knots: [], plots: [], most: Math.max(1, Math.min(16, 17 - monuments.length)),
    sees: pieces.map(i => near(x[centre(i)], z[centre(i)], 460)),
    build(site) {
      return districts[Math.round(site.from / size)].map(make => () => make(site));
    },
    far({ m }) {
      m.use('stone');
      // Keep the triangles under the camera small. A single kilometre-wide
      // plane loses depth precision when clipped to the phone's near plane.
      for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
        m.base = [i * 128, ground - 0.16, j * 128];
        m.box(stone, m.base, [128, 0.2, 128], 0, 'u');
      }
      for (const ring of water) cap(m, [ring], -0.01, hex(0x45778c));
    },
    landmarks: monuments.map((parts, i) => {
      const [, x, z] = parts[0];
      return { name: String(i), x, z, y: high[nearest([x, z])], from: near(x, z, 560) };
    }),
    monuments: Object.fromEntries(monuments.map((parts, i) => [i, (site: Site) => {
      for (const p of parts) piece(site, p, place.landmarks[i].y);
    }])),
  };
  // Reserve the whole approach to a corner. No launchers or boxes in a pinch.
  const rows: number[] = [];
  for (let s = 60; s < length - 40; s += 10) {
    if (half[s] < 4.5 || pace[s] < 31 || pace[s + 32] < 27) continue;
    rows.push(s / length);
    s += 135;
  }
  const dark = paint(0x223754), bright = paint(0xffbb35), white = paint(0xf6f1dc);
  return {
    place, theme: daylight, mood: daylight.mood,
    circuit: {
      id, line: 0, knots: [], path, streets: { edge, pace, turns, camera },
      ramps: [], cuts: [], danger: rows[0] ?? 0,
      boxes: rows.filter((_, i) => i % 2 === 0),
      pads: rows.filter((_, i) => i % 4 === 1).map(s => [s, 0]),
      nuts: rows.filter((_, i) => i % 4 === 3).map(s => [s, -0.4, 0.4]),
    },
    ink: { rd: dark, rg: dark, ln: white, ds: white, kb: [white, bright], wl: dark, rl: white, un: dark, ac: bright, bd: dark },
    danger(m) { m.bx(bright, [-0.8, 0, -0.8], [0.8, 1.3, 0.8]); m.bx(dark, [-0.86, 1.3, -0.86], [0.86, 1.5, 0.86]) },
  };
}
