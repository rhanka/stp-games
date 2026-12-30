import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PARIS_POINTS } from '../../cities/places/parisPoints';
import { PARIS } from '../../cities/places/paris';
import { trackOf } from './circuits';
import './testCircuit';
import { pathOfPlace } from './world';
import { BEACH_GAP, zoneAt } from '../../cities/places/beach';
import { JUNGLE_GAP, jungleZoneAt } from '../../cities/places/jungle';
import { groundAt, HALF, isWater, liftAt, placeAt, read, roadAt, sideAt, wrap } from './track';
import { createRace } from './rules';
import { LANES } from './things';

const place = () => ({ x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 });

// V8 math differs between Node 22 and 24. Both sets of exact digests come from origin/main at 265055361.
const publishedTables = {
  ville: '437a1eba9eed9e5f963dd0f84e14da8b1e69a6c67dde5818932e44cc9d3cd169',
  paris: '40b3733e7299ae6b997af0a6a4d9feb21427913129db722bb2bd38142e661ff2',
  paris1900: '820b974c75ab5360107c2717e41c94d4fc3975e9e110c3f2ffbf886edb2e5edc',
  plage: 'aac55a1b808101bb768bab0f60f61f705722a24eaa8756135075ac7c85cd6ff6',
  jungle: 'ff3c7d25fb46f4e223e69a41b23b9b1e770ec87bb403a2c1837c7e968f52e665',
  col: '7628b8f71d1f19dbcc61f6d0068dea99850d465ba61555f646b763add8e48855',
} as const;

const node22Tables = {
  ...publishedTables,
  paris: '42bbeb9b6b7925d1cf334af12dbbcc50266cb3e4de035b3226d27fe9b69b26c0',
  paris1900: '036480ef1ae4dae8c8e9bfe73b60ac595229ab4e1f1f37cdd9ef3792d9b9695a',
};
const expectedTables = process.versions.node.split('.')[0] === '22' ? node22Tables : publishedTables;

it.each(['ville', 'paris', 'paris1900', 'plage', 'jungle', 'col'] as const)('retains the original track bytes for %s', (id) => {
  const { circuit, ...track } = trackOf(id);
  const hash = createHash('sha256');
  for (const value of Object.values(track)) {
    if (value instanceof Float64Array) hash.update(new Uint8Array(value.buffer));
    else hash.update(JSON.stringify(value));
  }
  for (const side of [-1, 1]) {
    const edges = track.half.map((_, i) => sideAt({ circuit, ...track }, i + 0.37, side));
    hash.update(new Uint8Array(edges.buffer));
  }
  expect(hash.digest('hex')).toBe(expectedTables[id]);
});

describe('circuit', () => {
  const track = trackOf('ville');

  it('closes on itself, in whole metres, without a step', () => {
    expect(track.length).toBeGreaterThan(900);
    for (let s = 0; s < track.length; s++) {
      const [a, b] = [placeAt(place(), track, s), placeAt(place(), track, s + 1)];
      expect(Math.hypot(a.x - b.x, a.z - b.z), `at ${s}`).toBeGreaterThan(0.85);
      expect(Math.hypot(a.x - b.x, a.z - b.z), `at ${s}`).toBeLessThan(1.15);
    }
  });

  it('never bends more than a slide can', () => {
    for (let s = 0; s < track.length; s++) expect(1 / Math.abs(track.bend[s]), `at ${s}`).toBeGreaterThan(19);
  });

  it('is a wide road: eight machines side by side', () => {
    expect(Math.min(...track.half)).toBeGreaterThanOrEqual(HALF);
  });

  it('puts the right of the road at positive d', () => {
    const [middle, right] = [placeAt(place(), track, 10), placeAt(place(), track, 10, 3)];
    // In the start line the road goes to -z: its right is +x.
    expect(middle.wayZ).toBeLessThan(-0.9);
    expect(right.x - middle.x).toBeCloseTo(3, 0);
  });

  it('has slopes that a wheel can follow and ramps that end on a step', () => {
    for (let s = 0; s < track.length; s++) expect(Math.abs(track.slope[s]), `at ${s}`).toBeLessThan(0.4);
    for (const { at, long } of track.circuit.ramps) {
      const end = Math.round(at * track.length) + long - 1;
      expect(roadAt(track, end) - roadAt(track, end + 1)).toBeGreaterThan(1.5);
    }
  });

  it('opens a way inside a bend, and only there', () => {
    const [cut] = track.cuts;
    const middle = (cut.from + cut.to) / 2;
    expect(sideAt(track, middle, cut.side)).toBeGreaterThan(sideAt(track, middle, -cut.side) + 8);
    expect(sideAt(track, cut.from - 5, cut.side)).toBeCloseTo(read(track.half, cut.from - 5) + 0.6);
  });

  it.each(['ville', 'paris', 'paris1900', 'plage', 'jungle', 'col'] as const)('keeps on the road what one takes, and the start: %s', (id) => {
    const track = trackOf(id);
    for (const { s, d } of [...track.pads, ...track.nuts]) expect(Math.abs(d), `at ${s}`).toBeLessThan(read(track.half, s));
    for (const s of track.boxes) for (const lane of LANES) {
      const d = lane * (read(track.half, s) - 1.2);
      expect(Math.abs(d), `box at ${s}`).toBeLessThan(sideAt(track, s, Math.sign(d)) - 1);
      if (isWater(track, s, d)) throw new Error(`box in the water at ${s}`);
    }
    const { karts } = createRace({ circuit: id, level: 'normal', seed: 1, karts: Array.from({ length: 7 }, () => ({ kart: 'lame', pilot: 'nox' })) });
    for (const { s, d } of karts) {
      const at = wrap(track, s);
      expect(Math.abs(d), `start at ${s}`).toBeLessThan(read(track.half, at) - 1.35);
    }
  });
});

describe('Paris the other way', () => {
  const [track, there] = [trackOf('paris1900'), trackOf('paris')];
  const LINES = track.circuit.line + there.circuit.line;

  it('is the same road, metre for metre, driven backwards', () => {
    expect(track.length).toBe(there.length);
    for (let s = 0; s < track.length; s++) {
      const same = (2 * track.length - LINES - s) % track.length;
      for (const table of ['x', 'z', 'half'] as const) expect(Math.abs(track[table][s] - there[table][same]), `${table} at ${s}`).toBeLessThan(0.02);
      expect(track.wayX[s] * there.wayX[same] + track.wayZ[s] * there.wayZ[same], `way at ${s}`).toBeLessThan(-0.999);
    }
  });

  it('jumps, launches and gives its boxes where the road is straight', () => {
    const straight = (from: number, long: number) => { for (let i = 0; i < long; i++) expect(Math.abs(read(track.bend, from + i)), `at ${from + i}`).toBeLessThan(1 / 120); };
    for (const { at, long } of track.circuit.ramps) straight(at * track.length, long + 30);
    for (const { s } of track.pads) straight(s, 8);
    for (const s of track.boxes) straight(s - 10, 12);
  });
});

describe('Paris', () => {
  const track = trackOf('paris');

  // Times and traces are kept on the devices: this road does not change any more.
  it('is the published road, to the centimetre', () => {
    expect(track.length).toBe(PARIS_POINTS.length);
    const { line, ramps } = track.circuit;
    PARIS_POINTS.forEach((_, s) => {
      const [x, y, z, half] = PARIS_POINTS[(s + line) % track.length];
      const lifted = ramps.some(({ at, long }) => s >= Math.round(at * track.length) && s < Math.round(at * track.length) + long);
      for (const [one, other] of [[x, track.x[s]], [z, track.z[s]], [half, track.half[s]], ...(lifted ? [] : [[y, track.high[s]]])]) expect(Math.abs(one - other), `at ${s}`).toBeLessThan(0.01);
    });
  });

  it('never bends more than a slide can', () => {
    for (let s = 0; s < track.length; s++) expect(1 / Math.abs(track.bend[s]), `at ${s}`).toBeGreaterThan(20);
  });

  it('gives the city its own metre 0: the opera is ahead where the place says that one sees it', () => {
    const path = pathOfPlace(track);
    expect([path.x[0], path.z[0]]).toEqual([PARIS_POINTS[0][0], PARIS_POINTS[0][2]]);
    const [{ x, z, from }] = PARIS.landmarks;
    const ahead = from.filter((piece) => {
      const s = Math.floor(((piece + 0.5) * path.length) / PARIS.sees.length);
      return (x - path.x[s]) * path.wayX[s] + (z - path.z[s]) * path.wayZ[s] > 0;
    });
    expect(ahead.length).toBeGreaterThan(from.length * 0.9);
  });

  it('jumps, launches and gives its boxes where the road is straight', () => {
    const straight = (from: number, long: number) => { for (let i = 0; i < long; i++) expect(Math.abs(read(track.bend, from + i)), `at ${from + i}`).toBeLessThan(1 / 120); };
    for (const { at, long } of track.circuit.ramps) straight(at * track.length, long + 30);
    for (const { s } of track.pads) straight(s, 8);
    for (const s of track.boxes) straight(s - 10, 12);
  });
});

describe.each([['plage', BEACH_GAP, zoneAt, 'raft'], ['jungle', JUNGLE_GAP, jungleZoneAt, 'bridge']] as const)('the track with a broken bridge: %s', (id, gap, zone, name) => {
  const track = trackOf(id);
  const fork = track.fork!;

  it('never bends more than a slide can, and is as wide as the others', () => {
    for (let s = 0; s < track.length; s++) expect(1 / Math.abs(track.bend[s]), `at ${s}`).toBeGreaterThan(20);
    expect(Math.min(...track.half)).toBeGreaterThan(6.9);
  });

  it('gives its pads, its boxes and its ramp where the road is straight', () => {
    const straight = (from: number, long: number) => { for (let i = 0; i < long; i++) expect(Math.abs(read(track.bend, from + i)), `at ${from + i}`).toBeLessThan(1 / 110); };
    for (const { s } of track.pads) straight(s, 8);
    for (const s of track.boxes) straight(s - 10, 12);
    straight(fork.s - 10, fork.water[0] + fork.water[1] + 20);
  });

  it('has its hole where the place draws none of its planks, and a road beside it', () => {
    for (let s = 0; s < track.length; s++) {
      const hole = s >= gap.from && s < gap.to;
      expect(isWater(track, s, 4), `at ${s}`).toBe(hole);
      if (hole) expect(zone(s)).toBe(name);
      for (const d of [fork.back - 1.5, fork.back, fork.back + 1.5]) expect(isWater(track, s, d)).toBe(false);
    }
  });

  it('goes up on the right alone, and ends on a step before the water', () => {
    const end = fork.s + fork.long;
    expect(liftAt(track, end - 0.01, 4)).toBeGreaterThan(fork.up * 0.98);
    expect(liftAt(track, end, 4)).toBe(0);
    expect(groundAt(track, end - 0.01, fork.back)).toBe(roadAt(track, end - 0.01));
    expect(isWater(track, end, 4)).toBe(false);
  });
});
