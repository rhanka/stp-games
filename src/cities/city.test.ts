import { afterEach, describe, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { createPerspectiveCamera } from '../gl3d/camera';
import type { Level } from '../gl3d/quality';
import { Scene } from '../gl3d/scene';
import { type City, createCity, drawCity, SHARE } from './city';
import { canWrite } from './letters';
import type { Mason } from './mason';
import { markRoad } from './mark';
import { type Path, pathOf } from './path';
import type { Place } from './place';
import { BEACH } from './places/beach';
import { JUNGLE } from './places/jungle';
import { PARIS } from './places/paris';
import { PARIS_BACK } from './places/parisBack';
import { PARIS_POINTS } from './places/parisPoints';
import { PASS } from './places/pass';
import { ground } from './street';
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

/** Models made at once in one frame, on this slowest computer: in the first picture and right after a jump, where nothing is ready, then in any other one, whole ones, and with the roads alone. */
const [FIRST, MOST, ROADS_TOO] = [21, 8, 10];
/** A model that went for a lighter one does not come back before this many frames. */
const HOLD = 30;
/** What a test looks at behind the city: the models that it keeps, and the slots that it ever gave. */
type Inside = { readonly made: Map<number, { used: number }>; readonly free: number[]; readonly slots: number; readonly frame: number };
const inside = (city: City) => city as unknown as Inside;

/** A scene that says after each frame which model stands for each piece, by the number of the piece; the monuments and the town far away come after the pieces. */
function watched(place: Place, level: Level) {
  const scene = new Scene({ view: { width: 1280, height: 720 }, theme: testTheme, reducedMotion: false, level });
  const slots = new Set<string>();
  const shown = new Map<number, number>();
  const still = scene.still.bind(scene);
  scene.still = (name, bake, draw, state) => {
    if (slots.has(name)) throw new Error(`Two models in ${name}`);
    slots.add(name);
    const key = Number(String(state).split('-').pop());
    const bare = (key >> 3) - place.sees.length - place.landmarks.length - 1;
    shown.set(bare < 0 ? key >> 3 : bare, key);
    still(name, bake, draw, state);
  };
  return (city: City, on: Path, s: number, warm: boolean) => {
    slots.clear();
    shown.clear();
    scene.begin(camera);
    drawCity(scene, city, sightAt(s, on), s, warm);
    return { ...scene.stats(), shown: new Map(shown) };
  };
}

/**
 * The worst order, always the same: two drives, each from the first picture of a new city, on a computer so slow that it does one task in a frame. Three laps without a
 * stop, where nearly nothing is ready in time; one that waits at each place, where a model of more details comes first and another stands in for it. Every frame counts:
 * its triangles, its calls, one slot for each model, the models made at once, no model that goes for a lighter one and is back at once, and, while one stands still, no
 * piece that goes away.
 */
function holdsItsShare(place: Place, theme: Theme, level: Level, on: Path): void {
  let clock = 0;
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('performance', { now: () => (clock += 1000) });
  const frame = watched(place, level);
  let [first, whole, most] = [0, 0, 0];
  const look = (city: City, s: number, warm: boolean, jump: boolean) => {
    const { hurried, hurriedBare } = city;
    const { triangles, drawCalls, shown } = frame(city, on, s, warm);
    if (triangles > SHARE[level] || drawCalls > 25) throw new Error(`${s} m: ${triangles} triangles for ${SHARE[level]}, ${drawCalls} calls`);
    const [models, roads] = [city.hurried - hurried, city.hurriedBare - hurriedBare];
    if (jump) first = Math.max(first, models + roads);
    else [whole, most] = [Math.max(whole, models), Math.max(most, models + roads)];
    return shown;
  };
  const [racer, walker] = [0, 1].map(() => createCity(place, theme, on));
  const blinks: string[] = [];
  /** Follows the model of each piece: one that comes back soon after a lighter one took its place. */
  const follow = (city: City) => {
    const { sizes } = city as unknown as { sizes: Map<number, number> };
    const last = new Map<number, number>();
    const left = new Map<string, number>();
    let at = 0;
    return (shown: ReadonlyMap<number, number>, where: string) => {
      at++;
      for (const [piece, key] of shown) {
        const before = last.get(piece);
        last.set(piece, key);
        if (before === undefined || before === key) continue;
        const gone = at - (left.get(`${piece} ${key}`) ?? -HOLD);
        if (gone < HOLD) blinks.push(`${where}: ${piece} after ${gone} frames`);
        if (sizes.get(key)! < sizes.get(before)!) left.set(`${piece} ${before}`, at);
        else left.delete(`${piece} ${before}`);
      }
    };
  };
  const [races, waits] = [follow(racer), follow(walker)];
  for (let s = 0; s < on.length * 3; s += 2) races(look(racer, s % on.length, false, s === 0), `${s} m`);
  for (let s = 0; s < on.length; s += 48) {
    const start = look(walker, s, true, true);
    waits(start, `${s} m, standing`);
    for (let i = 1; i < 300 && (i < 4 || !walker.ready); i++) {
      const shown = look(walker, s, true, false);
      expect([...shown.keys()].sort(), `${s} m: no piece comes or goes`).toEqual([...start.keys()].sort());
      waits(shown, `${s} m, standing`);
    }
  }
  // No slot is lost, whatever was made in a hurry while it was on its way.
  const { free, made, slots } = inside(racer);
  expect(free.length + made.size).toBe(slots);
  expect(first, 'models made at once in the first frame or after a jump').toBeLessThanOrEqual(FIRST);
  expect(whole, 'whole models made at once in another frame').toBeLessThanOrEqual(MOST);
  expect(most, 'models and roads made at once in another frame').toBeLessThanOrEqual(ROADS_TOO);
  expect(blinks, 'models that go for a lighter one and come back').toEqual([]);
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

describe('the slots of the models', () => {
  const line = pathOf(BEACH.knots);
  /** A computer so quick that it fills every slot in the first frame, and still has time: this eye and the next one ask for more models than there are slots. */
  const quick = () => {
    let clock = 0;
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('performance', { now: () => (clock += 2 / 600) });
    return { city: createCity(BEACH, SUNNY, line), frame: watched(BEACH, 'high') };
  };

  it('never hold a model that was made twice in one frame: two of them never drive each other out in turn', () => {
    const { city, frame } = quick();
    const put = vi.spyOn(inside(city).made, 'set');
    for (let i = 0; i < 400; i++) {
      put.mockClear();
      const s = Math.max(0, i - 4) * 2;
      frame(city, line, s, false);
      const keys = put.mock.calls.map(([key]) => key);
      expect(keys.length - new Set(keys).size, `models made again in frame ${i}`).toBe(0);
      if (i === 0) expect(inside(city).made.size, 'every slot is full').toBe(40);
    }
  });

  it('are enough when the frame shows a model in each of them: the next one has a slot for that frame, and no model goes', () => {
    const { city, frame } = quick();
    for (let i = 0; i < 4; i++) frame(city, line, 0, false);
    const { made } = inside(city);
    expect(made.size).toBe(40);
    const before = [...made.keys()];
    for (const model of made.values()) model.used = inside(city).frame + 1;
    const put = vi.spyOn(made, 'set');
    const half = Math.round(line.length / 2);
    expect(frame(city, line, half, false).shown.size).toBeGreaterThan(5);
    expect(put.mock.calls.length).toBeGreaterThan(5);
    for (const [key] of put.mock.calls) expect(made.has(key), `${key} was made in this frame`).toBe(true);
    for (const key of before) expect(made.has(key), `${key} shows in this frame`).toBe(true);
    for (let i = 0; i < 3; i++) frame(city, line, half, false);
    expect(made.size).toBe(40);
  });
});

it('sees from each piece of a place that piece itself', () => {
  for (const { id, sees } of [PARIS, PARIS_BACK, BEACH, JUNGLE, PASS]) sees.forEach((seen, piece) => expect(seen, `${id}, ${piece}`).toContain(piece));
});

it('lets the furthest pieces go, and never the one under the kart, in a place that is too heavy even at its plainest', () => {
  const sheet = (m: Mason, high: number, faces: number) => {
    m.base = [0, high, 0];
    m.use('matte');
    for (let i = 0; i < faces; i++) m.face([1, 1, 1], [0, 1, 0], [i, high, 0], [i + 1, high, 0], [i + 1, high, 1], [i, high, 1]);
  };
  // Each piece weighs its road and the same 3,000 triangles, and the horizon leaves room for one of them, not for the road of another beside it.
  const heavy: Place = { ...BEACH, landmarks: [], build: (site) => [() => ground(site), () => sheet(site.m, 100, 1500)] };
  // The clouds of the theme would weigh too, beside that horizon.
  const theme: Theme = { ...SUNNY, sky: () => {} };
  const least = createCity(heavy, theme, pathOf(BEACH.knots));
  const heaviest = Math.max(...BEACH.sees.map((_, piece) => least.build(piece, 0).model.indices.length / 3));
  const place: Place = { ...heavy, far: ({ m }) => sheet(m, 900, Math.floor((SHARE.low - heaviest - 20) / 2)) };
  const line = pathOf(place.knots);
  let clock = 0;
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('performance', { now: () => (clock += 1000) });
  const [city, frame] = [createCity(place, theme, line), watched(place, 'low')];
  const inner = city as unknown as { shown: (seen: unknown[], ...rest: unknown[]) => unknown[] };
  const look = vi.spyOn(inner, 'shown');
  let gone = 0;
  const count = place.sees.length;
  // In the first metres of a piece, where the one before is nearer to the eye, then in its middle.
  for (let piece = 0; piece < count; piece++) for (const share of [0.03, 0.5]) for (let i = 0; i < 6; i++) {
    const s = Math.ceil(((piece + share) * line.length) / count);
    const { triangles, shown } = frame(city, line, s, true);
    expect(triangles, `${s} m`).toBeLessThanOrEqual(SHARE.low);
    gone = Math.max(gone, look.mock.lastCall![0].length - [...shown.keys()].filter((one) => one < count).length);
    expect(shown.has(piece), `${s} m: the road under the kart shows`).toBe(true);
  }
  expect(gone, 'pieces that had to go').toBeGreaterThan(0);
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
