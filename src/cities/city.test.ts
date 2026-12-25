import { afterEach, describe, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { createPerspectiveCamera } from '../gl3d/camera';
import type { Level } from '../gl3d/quality';
import { Scene } from '../gl3d/scene';
import { type City, createCity, drawCity, SHARE } from './city';
import { canWrite } from './letters';
import { markRoad } from './mark';
import { type Path, pathOf } from './path';
import type { Place } from './place';
import { BEACH } from './places/beach';
import { JUNGLE } from './places/jungle';
import { PARIS } from './places/paris';
import { PARIS_BACK } from './places/parisBack';
import { PARIS_POINTS } from './places/parisPoints';
import { PASS } from './places/pass';
import type { Theme } from './theme';
import { ALPENGLOW } from './themes/alpenglow';
import { BELLE_EPOQUE } from './themes/belleEpoque';
import { CANOPY } from './themes/canopy';
import { CARTOON } from './themes/cartoon';
import { CYBERPUNK } from './themes/cyberpunk';
import { SUNNY } from './themes/seaside';
import { TODAY } from './themes/today';

const path = pathOf(PARIS.knots);
/** Metres between the edge of this road and the nearest wall that the city draws. */
function nearestWall({ plots }: Place, line: Path): number {
  let least = Infinity;
  for (const { ring, sides } of plots) sides.forEach((kind, i) => {
    if (kind === 0) return;
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
    for (let k = 0; k <= 8; k++) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8];
      for (let s = 0; s < line.length; s += 2) least = Math.min(least, Math.hypot(line.x[s] - x, line.z[s] - z) - line.half[s]);
    }
  });
  return least;
}
/** Metres of the radius at i, from the way `reach` metres before and after. */
const radius = ({ length, wayX, wayZ }: Path, i: number, reach: number): number => {
  const [a, b] = [(i + length - reach) % length, (i + reach) % length];
  return (reach * 2) / Math.max(1e-6, Math.abs(Math.atan2(wayX[a] * wayZ[b] - wayZ[a] * wayX[b], wayX[a] * wayX[b] + wayZ[a] * wayZ[b])));
};
const THEMES = [CYBERPUNK, TODAY, BELLE_EPOQUE, CARTOON];
const camera = createPerspectiveCamera({ width: 1280, height: 720 }, { distance: 10 });
const sightAt = (s: number, on = path) => ({ x: on.x[s] - on.wayX[s] * 6, z: on.z[s] - on.wayZ[s] * 6, lookX: on.wayX[s], lookZ: on.wayZ[s], wide: 1.1 });

/** One frame at each place, once everything that it asks for is made. */
function* drive(city: City, level: Level, step: number, on = path) {
  const scene = new Scene({ view: { width: 1280, height: 720 }, theme: testTheme, reducedMotion: false, level });
  for (let s = 0; s < on.length; s += step) {
    for (let i = 0; i < 300 && (i < 4 || !city.ready); i++) {
      scene.begin(camera);
      drawCity(scene, city, sightAt(s, on), s, true);
    }
    yield { s, ...scene.stats() };
  }
}

/** Models made at once in one frame, after the first picture: the pieces that come into sight together, on this slowest computer. */
const MOST = 8;

/**
 * The worst order, always the same: two drives, each from the first picture of a new city, on a computer so slow that it does one task in a frame. Three laps without a
 * stop, where nearly nothing is ready in time; one that waits at each place, where a model of more details comes first and another stands in for it. Every frame counts:
 * its triangles, its calls, one slot for each model, the models made at once, and no piece that goes away while one stands still.
 */
function holdsItsShare(place: Place, theme: Theme, level: Level, on: Path): void {
  let clock = 0;
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('performance', { now: () => (clock += 1000) });
  const scene = new Scene({ view: { width: 1280, height: 720 }, theme: testTheme, reducedMotion: false, level });
  const slots = new Map<string, number>();
  const still = scene.still.bind(scene);
  scene.still = (name, bake, draw, state) => {
    if (slots.has(name)) throw new Error(`Two models in ${name}`);
    // The number of the piece, whole or with its road alone; monuments and the town far away stay as they are.
    const index = Number(String(state).split('-').pop()) >> 3;
    const bare = index - place.sees.length - place.landmarks.length - 1;
    slots.set(name, bare < 0 ? index : bare);
    still(name, bake, draw, state);
  };
  const look = (city: City, s: number, warm: boolean) => {
    const before = city.hurried;
    slots.clear();
    scene.begin(camera);
    drawCity(scene, city, sightAt(s, on), s, warm);
    const { triangles, drawCalls } = scene.stats();
    if (triangles > SHARE[level] || drawCalls > 25) throw new Error(`${s} m: ${triangles} triangles for ${SHARE[level]}, ${drawCalls} calls`);
    return { made: city.hurried - before, pieces: [...slots.values()].sort((a, b) => a - b).join() };
  };
  const [racer, walker] = [0, 1].map(() => createCity(place, theme, on));
  let most = 0;
  for (let s = 0; s < on.length * 3; s += 2) {
    const { made } = look(racer, s % on.length, false);
    if (s > 0) most = Math.max(most, made);
  }
  // No slot is lost, whatever was made in a hurry while it was on its way.
  const { free, made: kept } = racer as unknown as { free: number[]; made: Map<number, unknown> };
  expect(free.length + kept.size).toBe(40);
  expect(most, 'models made at once in a frame').toBeLessThanOrEqual(MOST);
  for (let s = 0; s < on.length; s += 48) {
    const { pieces } = look(walker, s, true);
    for (let i = 1; i < 300 && (i < 4 || !walker.ready); i++) if (look(walker, s, true).pieces !== pieces) throw new Error(`${s} m: a piece came or went`);
  }
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('Paris', () => {
  it('is a circuit that one can race on', () => {
    expect(path.length).toBeGreaterThan(1900);
    let straight = 0;
    for (let i = 0; i < path.length; i++) if (radius(path, i, 5) > 200) straight++;
    expect(straight / path.length).toBeLessThan(0.8);
  });

  it('has no bend under 20 metres, whatever the way to measure it', () => {
    const dense = pathOf(PARIS_POINTS);
    const coarse = pathOf(PARIS.knots.map(([x, y, z, half]) => [Math.round(x * 10) / 10, y, Math.round(z * 10) / 10, half] as const));
    for (const line of [path, dense, coarse]) for (const reach of [4, 5, 6, 8]) {
      for (let i = 0; i < line.length; i++) if (radius(line, i, reach) < 20.5) throw new Error(`${i} m: ${radius(line, i, reach).toFixed(1)} m, felt over ${reach * 2} m`);
    }
  });

  it('is the same road as a list of points and as knots', () => {
    expect(PARIS_POINTS.length).toBe(path.length);
    PARIS_POINTS.forEach(([x, y, z, half], i) => {
      for (const [one, other] of [[x, path.x[i]], [y, path.high[i]], [z, path.z[i]], [half, path.half[i]]]) expect(Math.abs(one - other)).toBeLessThan(0.0051);
    });
  });

  it('has no wall on its road', () => expect(nearestWall(PARIS, path)).toBeGreaterThan(2));

  it('shows the road under an eye that is behind the racer', () => {
    PARIS.sees.forEach((seen, i) => expect(seen).toEqual(expect.arrayContaining([i, (i + PARIS.sees.length - 1) % PARIS.sees.length])));
  });

  it('says where its data come from, and that they were changed', () => {
    expect(PARIS.credit).toMatch(/IGN.*BD TOPO.*2026.*Licence Ouverte 2\.0.*modifiées/);
  });
});

describe('Paris the other way', () => {
  it('has no wall on its road', () => expect(nearestWall(PARIS_BACK, pathOf(PARIS_BACK.knots))).toBeGreaterThan(2));

  it('shows the road under an eye that is behind the racer, and the opera to who drives towards it', () => {
    const [back, count] = [pathOf(PARIS_BACK.knots), PARIS_BACK.sees.length];
    expect(back.length).toBe(path.length);
    PARIS_BACK.sees.forEach((seen, i) => expect(seen).toEqual(expect.arrayContaining([i, (i + count - 1) % count])));
    PARIS_BACK.plots.forEach(({ sides }, i) => {
      expect(sides.length).toBe(PARIS.plots[i].sides.length);
      for (const kind of sides) expect([0, 1, 2]).toContain(kind);
    });
    const [{ x, z, from }] = PARIS_BACK.landmarks;
    expect(from.some((piece) => {
      const s = Math.floor(((piece + 0.5) * back.length) / count);
      return (x - back.x[s]) * back.wayX[s] + (z - back.z[s]) * back.wayZ[s] > 100;
    })).toBe(true);
  });

  it.each(['high', 'medium', 'low'] as const)('holds its share of a frame in 1900: %s', (level) => holdsItsShare(PARIS_BACK, BELLE_EPOQUE, level, pathOf(PARIS_BACK.knots)), 60_000);
});

describe('a city', () => {
  it.each(THEMES.flatMap((theme) => (['high', 'medium', 'low'] as const).map((level) => ({ id: theme.id, theme, level }))))('holds its share of a frame on the lap: $id, $level', ({ theme, level }) => holdsItsShare(PARIS, theme, level, path), 60_000);

  it('makes the same models each time', () => {
    const [a, b] = [0, 1].map(() => createCity(PARIS, CYBERPUNK, path).build(3, 2).model);
    expect(a.vertices).toEqual(b.vertices);
    expect(a.indices).toEqual(b.indices);
    for (let i = 0; i < a.vertices.length; i += 10) expect(Number.isFinite(a.vertices[i] + a.vertices[i + 1] + a.vertices[i + 2])).toBe(true);
  });

  it('leaves the road to a game that has its own', () => {
    const [with_, without] = [true, false].map((road) => createCity(PARIS, CYBERPUNK, path, { road }).build(3, 1).model.indices.length);
    expect(without).toBeLessThan(with_);
  });

  it('lets a game mark its road after the wet one', () => {
    const scene = new Scene({ view: { width: 1280, height: 720 }, theme: testTheme, reducedMotion: false, level: 'high' });
    scene.begin(camera);
    drawCity(scene, createCity(PARIS, CYBERPUNK, path), sightAt(380), 380, true);
    const before = scene.batches.length;
    markRoad(scene, 2, 3, [0, 0, 0], 0.6);
    expect(scene.batches.length).toBe(before + 1);
    expect(scene.batches.at(-1)).toMatchObject({ translucent: true, count: 4 });
  });

  it('refuses the track of another place', () => {
    expect(() => createCity(PARIS, CYBERPUNK, pathOf(PARIS.knots.map(([x, y, z, half]) => [x * 2, y, z * 2, half] as const)))).toThrow('the circuit is not the one');
  });
});

describe('the other places', () => {
  it.each([[BEACH, SUNNY], [JUNGLE, CANOPY], [PASS, ALPENGLOW]].flatMap(([place, theme]) => (['high', 'medium', 'low'] as const).map((level) => ({ id: (place as Place).id, place: place as Place, theme: theme as Theme, level }))))('hold their share of a frame on the lap: $id, $level', ({ place, theme, level }) => holdsItsShare(place, theme, level, pathOf(place.knots)), 60_000);
});

it('makes no model twice in one frame: two of them never drive each other out in turn', () => {
  const line = pathOf(BEACH.knots);
  let clock = 0;
  vi.stubGlobal('requestAnimationFrame', () => 0);
  // A computer so quick that it fills every slot in the first frame, and still has time: this eye and the next one ask for more models than there are slots.
  vi.stubGlobal('performance', { now: () => (clock += 2 / 600) });
  const city = createCity(BEACH, SUNNY, line);
  const scene = new Scene({ view: { width: 1280, height: 720 }, theme: testTheme, reducedMotion: false, level: 'high' });
  const { made } = city as unknown as { made: Map<number, unknown> };
  const put = vi.spyOn(made, 'set');
  for (let frame = 0; frame < 4; frame++) {
    put.mockClear();
    scene.begin(camera);
    drawCity(scene, city, sightAt(0, line), 0, false);
    const keys = put.mock.calls.map(([key]) => key);
    expect(keys.length - new Set(keys).size, `models made again in frame ${frame}`).toBe(0);
    if (frame === 0) expect(made.size, 'every slot is full').toBe(40);
  }
});

describe('a theme', () => {
  it.each(THEMES)('has signs in both languages, with letters that exist: $id', ({ signs: { words: { fr, en } } }) => {
    expect(fr.length).toBe(en.length);
    for (const word of [...fr, ...en]) expect(canWrite(word), word).toBe(true);
  });
});

it('makes the mountains around the pass once, with the first picture, and never in the middle of a race', () => {
  const line = pathOf(PASS.knots);
  const far = vi.fn(PASS.far!);
  const drawn = [...drive(createCity({ ...PASS, far }, ALPENGLOW, line), 'high', 60, line)].map(() => far.mock.calls.length);
  expect(drawn.length).toBeGreaterThan(20);
  expect(new Set(drawn)).toEqual(new Set([1]));
});
