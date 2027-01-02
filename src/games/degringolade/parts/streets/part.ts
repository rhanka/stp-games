import { cap, hex } from '../../../../cities/mason';
import { piecesOf, type Place } from '../../../../cities/place';
import type { Site } from '../../../../cities/street';
import type { Theme } from '../../../../cities/theme';
import { DAY } from '../../../../gl3d/moods';
import { dial } from './dial';
import { ETOILE, mapCredit, typicalWindows } from '../../preview';
import { texts } from '../../texts';
import { paint } from '../../solid';
import { wrap } from '../../track';
import type { Part } from '../../world';
import { building, elevation, neighbours, type Treatment } from './building';
import { unpack, type Axis, type Building, type Pack, type Point, type Prop, type Structure } from './layout';
import { camera, measure } from './line';
import { piece, returnsBetween } from './monument';
import { kerbEnds, prop, street } from './street';

const stone = hex(0xaaa499), dark = hex(0x354157);
const empty = () => {};
const noSigns: readonly string[] = [];
const daylight: Theme = {
  id: 'streets', year: 2027, night: false,
  mood: {
    ...DAY, pool: undefined, key: { direction: [-.72, .64, .48], color: [2.45, 2.02, 1.56], soft: .24 },
    shadow: .83, sky: [.43, .54, .71], bounce: [.37, .34, .31],
    occlusion: { radius: .68, strength: .22 }, saturation: 1.02, vignette: .13,
    haze: { color: [.67, .76, .84], density: .0022, start: 47, most: .86, sun: [.14, .09, .04] },
    backdrop: { top: [.12, .34, .66], middle: [.66, .79, .91], bottom: [.87, .9, .91], horizon: .52 },
  },
  fog: { near: 40, far: 510, color: [0.8, 0.88, 0.95, 1] },
  road: { coat: [dark, 'stone'], pavement: [stone, 'stone'], line: null, glow: 0, wet: null },
  air(r, { x, z }) {
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      r.halo(x + 1100 * Math.cos(a), 185 + 82 * Math.sin(i * 5), z + 1100 * Math.sin(a),
        420 + 110 * Math.cos(i), [1, .98, .95, .76], 'mist', 84 + 24 * Math.sin(i), i);
    }
  },
  real: true, extras: [], walls: [stone], wall: 'stone', glass: [dark], frame: stone, trim: stone, rail: dark,
  house: { storey: 3, ground: 4, window: [1, 2], bay: 3, deep: 0, added: 0 },
  roof: { paints: [dark], high: 3, inset: 1, material: 'stone' }, lit: { share: 0, glow: 0, paints: [], shops: 0 },
  shops: { paints: [], awnings: 0, stripes: [] }, signs: { paints: [], glow: 0, hanging: false, words: { en: noSigns, fr: noSigns } },
  lamp: empty, barrier: empty, person: empty, crowd: { density: 0, paints: [] },
};

export interface Sites {
  houses?: number;
  grids?: Record<number, number[]>;
  skyline?: Sites['sites'];
  surface?(...args: [...Parameters<typeof street>, number[]]): void;
  canopy?(at: Point): number;
  fixtures?(objects: Prop[], locate: (at: Point) => [station: number, y: number], jobs?: (() => void)[]): NonNullable<Theme['air']>;
  paving?(station: number): 'fan' | 'square' | 'plain';
  frontage?(index: number, b: Building): Point | undefined;
  /** Return true when a monument supplies its own shell and elevations. */
  envelope?(site: Site, index: number, b: Building, y: number, ground: number): boolean;
  house?(site: Site, index: number, b: Building, y: number, tops: Map<string, number>, ground: number): void;
  furniture?(site: Site, kind: number, p: Point, y: number): void;
  objects: number[][];
  prepare?(): Promise<void>;
  sites: {
    at: Point;
    reach?: number;
    detailedTo?: number;
    spans?: number[][];
    draw(site: Site, y: number, parts: Structure[], rings: Point[][], fronts: Pack[10][number]): void;
  }[];
  distant?: (Building & { base: number })[];
  banks?(add: (p: Point, draw: (site: Site) => void) => void, road: Axis[]): void;
  river?(water: Point[][], houses: Building[]): { far(site: Site): void; surface: NonNullable<Theme['air']> };
}

export function readStreets(data: Pack) {
  const map = unpack(data);
  return { ...map, ...measure(map.road) };
}

// Capture tools ask for the whole model synchronously.
export function streets(id: `paris-${string}`, data: Pack, mode?: Treatment, sites?: Sites): Part {
  const plan = planStreets(id, readStreets(data), mode, sites);
  for (;;) {
    const step = plan.next();
    if (step.done) return step.value;
  }
}

/** Spatial ownership is independent of visibility. A house spanning two districts
 * is still generated once. The existing city cache does frustum and budget selection. */
export function* planStreets(id: `paris-${string}`, data: ReturnType<typeof readStreets>, mode: Treatment = typicalWindows(id) ? 'B' : 'A', sites?: Sites): Generator<void, Part> {
  const { road, monuments, crossings, water, turns, elevations, bridges, returns, path, stations, pace, edge } = data;
  const objects = data.street.slice(), houses = data.houses.slice();
  // The shared party walls and the roof cap must use the same eaves.
  for (const [index, [height]] of Object.entries(sites?.grids ?? {})) houses[+index] = { ...houses[+index], height };
  const walks = crossings.map(i => stations[i]);
  const { x, z, high, length, half, wayX, wayZ } = path;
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
  const owners: number[] = [];
  for (const [i, h] of houses.entries()) {
    owners.push(nearest(sites?.frontage?.(i, h) ?? h.rings[0][h.fronts?.[0][0] ?? 0]));
    yield;
  }
  const tops = neighbours(houses, owners.map(s => high[s]));
  if (sites?.houses !== undefined && sites.houses !== houses.length) throw Error('Street drawing does not match map');
  owners.forEach((s, i) => add(s, site => sites?.house
    ? sites.house(site, i, houses[i], high[s], tops, ground)
    : building(site, houses[i], high[s], tops, ground, mode)));
  for (const [x, z, kind, angle] of sites?.objects ?? []) objects.push({ at: [x, z], kind, angle, height: 0 });
  const positions = new Map<Point, number>();
  for (const { at } of objects) {
    positions.set(at, nearest(at));
    yield;
  }
  const jobs: (() => void)[] = [];
  const fixtures = sites?.fixtures?.(objects, at => {
    const s = positions.get(at)!;
    return [s, high[s]];
  }, jobs);
  for (const job of jobs) {
    job();
    yield;
  }
  sites?.banks?.((p, draw) => add(nearest(p), draw), road);
  for (const o of objects) {
    const s = positions.get(o.at)!;
    add(s, site => {
      prop(site, o, high[s], !!sites?.house, !o.kind ? sites?.canopy?.(o.at) : undefined);
      sites?.furniture?.(site, o.kind, o.at, high[s]);
    });
  }
  for (let i = 0; i < road.length - 1; i++) {
    yield;
    // A long mapped link must not disappear as its owning district passes
    // behind the camera. Half a fragment plus half a district fits in 26 m.
    const metres = stations[i + 1] - stations[i], step = stations.at(-1)! / count;
    // End a strip exactly at its district boundary. When the low detail
    // renderer has room for one district it must still own the asphalt
    // beneath the driver, whichever way the camera points.
    const cuts = [0];
    for (let j = Math.floor(stations[i] / step) + 1; j * step < stations[i + 1] - .001; j++) {
      const t = j * step - stations[i];
      if (t > .001) cuts.push(t);
    }
    cuts.push(metres);
    const offsets = [0];
    for (let k = 1; k < cuts.length; k++) {
      const part = cuts[k] - cuts[k - 1], n = Math.ceil(part / 14);
      for (let j = 1; j <= n; j++) offsets.push(cuts[k - 1] + part * j / n);
    }
    const a = road[i], b = road[i + 1];
    const at = (j: number) => j >= offsets.length - 1 ? road[(i + 2 + j - offsets.length) % (road.length - 1)] :
      a.map((v, k) => k === 2 || k === 4 ? v : v + (b[k] - v) * offsets[j] / metres) as Axis;
    for (let j = 0; j < offsets.length - 1; j++) {
      const p = at(j), q = at(j + 1), r = at(j + 2);
      const station = stations[i] + (offsets[j] + offsets[j + 1]) / 2;
      const kerbs = kerbEnds(road, i, p, q);
      add(station * size / step, site => (sites?.surface ?? street)(site, p, q, r, !j && crossings.includes(i), station, bridges.includes(i) && !sites?.banks, kerbs, sites?.paving?.(station), walks));
    }
  }
  const centre = (i: number) => Math.round((i + 0.5) * size);
  const near = (a: number, b: number, reach: number) => pieces.filter(j => Math.hypot(x[centre(j)] - a, z[centre(j)] - b) < reach);
  const marks = sites?.sites ?? monuments.map((parts): Sites['sites'][number] => ({
    at: [parts[0][1], parts[0][2]],
    draw(site, y, parts, rings, fronts) {
      for (const p of parts) piece(site, p, y);
      if (rings.length) returnsBetween(site, rings, fronts, parts, y);
      for (const [a, b, colour, front] of fronts) {
        const h = front[3].at(-1)!;
        const at = ([x, z]: Point, dy: number) => [x, y + dy, z] as const;
        site.m.face(hex(colour), [a[1] - b[1], 0, b[0] - a[0]], at(a, 0), at(b, 0), at(b, h), at(a, h));
        elevation(site, a, b, y, front, hex(colour), stone, 0);
      }
    },
  }));
  yield;
  const river = sites?.river?.(water, houses);
  const horizon = marks.some(mark => mark.spans?.length);
  const visible = sites?.skyline ? marks.concat(sites.skyline) : marks;
  const mood = sites?.skyline ? { ...daylight.mood, haze: { ...daylight.mood.haze!, density: .0014, most: .58 } }
    : horizon ? { ...daylight.mood, haze: { ...daylight.mood.haze!, most: .65 } } : daylight.mood;
  // Across the square many avenues fall in the same view. Limit distant
  // blocks at Étoile while the Arc keeps its independent 560 m approach.
  const etoile = id === ETOILE, dense = !!sites?.house;
  const place: Place = {
    id, credit: etoile ? texts.streets.credit : mapCredit, knots: [], plots: [], reserve: 2600 + (fixtures ? 2300 : 0),
    // At Garnier the two carriageways run side by side. Keep room for
    // the outbound surface even when the inbound blocks are nearer.
    most: sites?.skyline ? 6 : etoile ? 11 : Math.max(1, Math.min(dense ? 9 : 16, 17 - marks.length)),
    sees: pieces.map(i => near(x[centre(i)], z[centre(i)], sites?.skyline ? (etoile ? 198 : 113) : dense ? 280 : etoile ? 340 : 460)),
    build(site) {
      return districts[Math.round(site.from / size)].map(make => () => make(site));
    },
    far(site) {
      const { m } = site;
      const groundColour = sites?.skyline ? hex(0x807e7a) : stone;
      m.use('felt');
      // Keep the triangles under the camera small. A single kilometre-wide
      // plane loses depth precision when clipped to the phone's near plane.
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
        if (river && Math.abs(i) <= 3 && Math.abs(j) <= 3) continue;
        m.base = [i * 208, ground - 0.16, j * 208];
        m.box(groundColour, m.base, [208, 0.2, 208], 0, 'u');
      }
      if (river) return river.far(site);
      if (sites?.distant) {
        const blocks = sites.distant, tops = neighbours(blocks, blocks.map(b => b.base));
        for (const b of blocks) building({ ...site, detail: 0 }, b, b.base, tops, ground, mode);
      }
      m.use('water');
      for (const ring of water) cap(m, [ring], -.01, hex(0x427685));
    },
    landmarks: visible.map(({ at: [x, z], reach = 560, spans, detailedTo }, i) => ({
      name: String(i), x, z, y: high[nearest([x, z])], spans, detailedTo,
      from: spans ? pieces.filter(j => spans.some(([a, b]) => b >= j * size && a <= (j + 1) * size)) : near(x, z, reach),
    })),
    monuments: Object.fromEntries(visible.map(({ draw }, i) => [i, (site: Site) =>
      draw(site, place.landmarks[i].y, monuments[i] ?? [], returns[i] ?? [], elevations[i] ?? [])])),
  };
  // Reserve the whole approach to a corner. No launchers or boxes in a pinch.
  const rows: number[] = [];
  for (let s = 60; s < length - 40; s += 10) {
    if (half[s] < 4.5 || pace[s] < 31 || pace[s + 32] < 27) continue;
    rows.push(s / length);
    s += 135;
  }
  // A hill made entirely of narrow streets has space for individual
  // pickups on its straights, without a launch pad or a five-box row.
  const boxes = rows.filter((_, i) => i % 2 === 0);
  if (!boxes.length) for (let s = 70; s < length - 50; s += 10) {
    if (half[s] < 2.5 || pace[s] < 20 || pace[s + 20] < 20 || Math.abs(wayX[s] * wayZ[s + 15] - wayZ[s] * wayX[s + 15]) > .1) continue;
    boxes.push(s / length);
    s += 240;
  }
  const dark = paint(0x223754), bright = paint(0xffbb35), white = paint(0xf6f1dc);
  return {
    place, theme: { ...daylight, mood, id: 'streets' + (sites?.house ? 'Detail' : mode), air(r, eye) {
      daylight.air!(r, eye);
      fixtures?.(r, eye);
      river?.surface(r, eye);
    } }, mood,
    circuit: {
      id, line: 0, knots: [], path, streets: { edge, pace, turns, camera, dial },
      ramps: [], cuts: [], danger: rows[0] ?? 0,
      boxes,
      pads: rows.filter((_, i) => i % 4 === 1).map(s => [s, 0]),
      nuts: rows.filter((_, i) => i % 4 === 3).map(s => [s, -0.4, 0.4]),
    },
    ink: {
      rd: dark, rg: dark, ln: white, ds: white, kb: [white, bright], wl: dark, rl: white, un: dark, ac: bright, bd: dark,
      // Point across the approach before a named turn. A forward chevron
      // here would direct the driver into the rail on the unused branch.
      chevron(solid, track, at, s, half, bend) {
        const turn = turns.find(([t]) => wrap(track, t - s) < 24);
        if (turn) {
          const d = turn[1] * Math.min(1.5, half * 0.5);
          if (wrap(track, turn[0] - s) >= 4) for (const side of [-1, 1]) {
            const end = s + side * 2.3;
            solid.fa(bright, at(s, 0, -500), at(end, -d, 0), at(end, -d * 0.46, 0), at(s, d, 0), at(s, d * 0.46, 0));
          }
        } else if (Math.abs(bend) > 1 / 90) for (const side of [-1, 1]) {
          const d = side * Math.min(1.55, half * 0.5);
          solid.fa(bright, at(s, 0, -500), at(s, d, 0), at(s + 0.8, d, 0), at(s + 2.5, 0, 0), at(s + 1.7, 0, 0));
        }
      },
    },
    danger(m) { m.bx(bright, [-0.8, 0, -0.8], [0.8, 1.3, 0.8]); m.bx(dark, [-0.86, 1.3, -0.86], [0.86, 1.5, 0.86]) },
  };
}
