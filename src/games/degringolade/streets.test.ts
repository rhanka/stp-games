import { expect, it, vi } from 'vitest';
import { createCity, SHARE } from '../../cities/city';
import { cap, Mason } from '../../cities/mason';
import { advance, createRecordingRenderer, createTestContext, testTheme } from '../../core/testing';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { MODEL_FLOATS, Scene } from '../../gl3d/scene';
import { sceneStats } from '../../gl3d/testing';
import game from './index';
import { createEye, createEyeCamera } from './eye';
import { dial } from './parts/streets/dial';
import { ETOILE, finishes, review, streetSections, typicalWindows } from './preview';
import { localReview } from './review/local';
import { en, fr } from './texts';
import * as memory from './memory';
import { courses as facadeCourses } from './parts/streets/building';
import { course } from './parts/streets/course';
import { assemble, type Sections } from './parts/streets/layout';
import { streets, type Sites } from './parts/streets/part';
import type { Site } from '../../cities/street';
import { createStreetRace, etoile as part, opera, iles, montmartre, invalides, section } from './testStreets';
import { createRace, isOver, step } from './rules';
import { buildTrack, sideAt } from './track';

const { circuit } = part, track = buildTrack(circuit);
const courses = [part, opera, iles, montmartre, invalides];
const grid = [
  { kart: 'comete', pilot: 'remi' }, { kart: 'lame', pilot: 'nox' },
  { kart: 'frelon', pilot: 'croc' }, { kart: 'bulldog', pilot: 'bison' },
  { kart: 'lame', pilot: 'moka' }, { kart: 'frelon', pilot: 'vesper' },
  { kart: 'bulldog', pilot: 'suie' }, { kart: 'comete', pilot: 'moka' },
] as const;

it('keeps the review out of ordinary choices and preserves the existing Paris ids', () => {
  const choices = game.meta.options!.find(o => o.id === 'circuit')!.choices.map(c => c.value);
  expect(review).toBeUndefined();
  expect(streetSections).toEqual(['paris-etoile-0', 'paris-etoile-1', 'paris-etoile-sites']);
  expect(finishes).toEqual(['arc','facades','sol','rues0','rues1','fond0','fond1'].map(s => 'paris-etoile-' + s));
  for (const id of [...streetSections, ...finishes]) expect(choices).not.toContain(id);
  expect(courses.map(p => buildTrack(p.circuit).length)).toEqual([2076, 2260, 2644, 1391, 2789]);
  for (const { circuit } of courses) {
    expect(choices.includes(circuit.id)).toBe(circuit.id === ETOILE);
    expect(game.meta.parts!.only!.includes(circuit.id)).toBe(circuit.id === ETOILE);
    expect(game.selection!.rememberSelection!({ circuit: circuit.id })).toBe(false);
  }
  expect(choices).toEqual(['paris', 'plage', 'jungle', 'col', ETOILE]);
  expect(game.meta.credits?.map(c => c.href)).toEqual([
    'https://www.openstreetmap.org/copyright',
    'https://raw.githubusercontent.com/stp-platform/stp-games/main/scripts/streets/etoile.json',
    'https://github.com/stp-platform/stp-games/blob/main/scripts/streets/ETOILE.md',
  ]);
  expect(choices).toContain('paris');
  const parts = game.meta.parts!;
  const looks = game.meta.options!.find(o => o.id === parts.variants!.option)!;
  expect(parts.first).toBe(game.meta.options!.find(o => o.id === parts.option)!.default);
  expect(looks.when).toEqual({ option: parts.option, value: parts.variants!.parent });
  expect(looks.choices.map(c => c.value)).toEqual([parts.variants!.parent, ...parts.variants!.only]);
  expect(parts.only).toEqual([...choices, ...parts.variants!.only, ...streetSections, ...finishes]);
  expect(parts.only!.filter(id => id === circuit.id)).toEqual([ETOILE]);
  expect(typicalWindows(ETOILE)).toBe(true);
  expect(part.theme.id).toBe('streetsDetail');
  expect(fr.streets.timing).toMatch(/Sans record/);
  expect(en.streets.timing).toMatch(/No saved time/);
  expect(fr.streets.data).toContain('connexion requise');
  expect(en.streets.data).toContain('internet required');
  expect(game.meta.parts?.variants?.only).toContain('paris1900');
  expect(game.selection!.rememberSelection!({ circuit: circuit.id })).toBe(false);
  expect(track.length).toBe(2076);
  expect(track.circuit.ramps).toHaveLength(0);
  expect(track.boxes.length).toBeGreaterThan(1);
  expect(part.place.credit).toContain('OpenStreetMap');
});

it('matches each local review to its own playable sections', () => {
  for (const part of courses.slice(1)) {
    const id = part.circuit.id;
    const local = localReview(new URLSearchParams({ paris: id.slice('paris-'.length), facade: 'B' }).toString());
    expect(local.choice?.value).toBe(id);
    expect(local.typical).toBe(true);
    expect(local.parts).toEqual([id, id + '-0', id + '-1', ...(id === 'paris-montmartre' ? [id + '-2'] : []), id + '-sites']);
    expect(local.parts.some(name => game.meta.parts!.only!.includes(name))).toBe(false);
    const ctx = createTestContext({ meta: game.meta });
    expect(() => game.create({ ...ctx, part, options: { ...ctx.options, circuit: id } })).toThrow('Invalid kart setup');
  }
});

it('updates the same camera coordinates on successive street frames', () => {
  const camera = createEyeCamera({ width: 412, height: 915 });
  const eye = createEye();
  const position = vi.spyOn(track.circuit.streets!, 'camera');
  try {
    eye.s = 1650;
    camera.look(eye, track, 412 / 915, true);
    const x = camera.sight.x;
    eye.s = 1800;
    camera.look(eye, track, 412 / 915, true);
    expect(camera.sight.x).not.toBe(x);
    expect(position.mock.results[1].value).toBe(position.mock.results[0].value);
  } finally {
    position.mockRestore();
  }
});

it('finishes Étoile without reading a best, building a ghost or writing a record', () => {
  const read = vi.spyOn(memory, 'bestOf');
  const write = vi.spyOn(memory, 'saveBest');
  const trace = vi.spyOn(memory, 'createTrace');
  const ctx = createTestContext({ seed: 7, meta: game.meta });
  const race = game.create({ ...ctx, options: { ...ctx.options, circuit: ETOILE, tours: '1' }, part });
  try {
    advance(race, 180);
    expect(race.outcome.value?.message).toMatch(/Tu finis/);
    expect(read).not.toHaveBeenCalled();
    expect(trace).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  } finally {
    race.dispose?.();
    vi.restoreAllMocks();
  }
});

it('keeps an incomplete survey off the grid and reuses the assembled course on a rematch', async () => {
  const choice = await course('paris-montmartre', 3);
  const attempts: string[] = [];
  expect(await choice.prepare(async name => {
    attempts.push(name);
    return name.endsWith('-1') ? undefined : section(name);
  })).toBeUndefined();
  expect(attempts).toEqual(['paris-montmartre-0', 'paris-montmartre-1']);
  expect(choice.ready).toBeUndefined();
  expect(await choice.prepare(async name => name.endsWith('-sites') ? undefined : section(name))).toBeUndefined();
  expect(choice.ready).toBeUndefined();
  const built = await choice.prepare(section);
  expect(built?.circuit.id).toBe('paris-montmartre');
  expect(choice.ready).toBe(built);
  expect(await choice.prepare(async () => { throw new Error('asked for a file again') })).toBe(built);
});

it('races the original Étoile while a drawing is pending, absent or rejected, then changes only the view', async () => {
  const choice = await course(ETOILE, 2);
  const requests: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let attempt = 0;
  const basic = (await choice.prepare(async name => {
    requests.push(name);
    if (name === finishes[0]) {
      if (++attempt === 1) { await gate; return; }
      if (attempt === 2) throw new Error('Offline');
    }
    return section(name);
  }))!;
  expect(requests).toEqual(streetSections);
  expect(basic.theme.id).toBe('streetsB');
  const ctx = createTestContext({ seed: 7, meta: game.meta });
  const race = game.create({ ...ctx, part: choice, options: { ...ctx.options, circuit: ETOILE, tours: '1' } });
  try {
    const pending = basic.refine!();
    expect(requests).toEqual([...streetSections, ...finishes]);
    expect(await choice.prepare(section)).toBe(basic);
    advance(race, 10);
    expect(race.status.value).toMatch(/Tour 1/);
    release();
    expect(await pending).toBeUndefined();
    expect(await basic.refine!()).toBeUndefined();
    expect(choice.ready).toBe(basic);
    const drawing = await basic.refine!();
    expect(drawing?.theme.id).toBe('streetsDetail');
    expect(drawing?.circuit).toBe(basic.circuit);
    expect(choice.ready).toBe(drawing);
    expect(choice.ready?.refine).toBeUndefined();
    advance(race, 170);
    expect(race.outcome.value?.message).toMatch(/Tu finis/);
  } finally { race.dispose?.(); }
});

it('loads one monument set per course, with finite meshes and a cheaper distance model', () => {
  // The additional nine marks at Étoile are mutually exclusive sectors
  // of the second row. Only the Arc is a permanent monument.
  const sectors = part.place.landmarks.filter(mark => mark.spans);
  expect(sectors).toHaveLength(9);
  expect(courses.map(p => p.place.landmarks.length - (p===part ? sectors.length : 0))).toEqual([1, 3, 4, 3, 3]);
  for (const { place } of courses) {
    const totals = [1, 2].map(detail => place.landmarks.reduce((sum, mark) => {
      const m = new Mason();
      place.monuments[mark.name]({ m, detail } as Site, [mark.x, mark.y, mark.z]);
      const { vertices, indices } = m.model();
      expect(indices.length).toBeGreaterThan(0);
      for (let i = 0; i < vertices.length; i += MODEL_FLOATS) {
        if (!vertices.subarray(i, i + 3).every(Number.isFinite)) throw Error(place.id + ' ' + mark.name);
      }
      return sum + indices.length;
    }, 0));
    expect(totals[1]).toBeGreaterThan(totals[0]);
  }
});

it('clips the two distant skylines to short openings within the surveyed streets', () => {
  for (const [part, open, blocked] of [[montmartre, 718, 723], [invalides, 946, 980]] as const) {
    const skyline = part.place.landmarks.at(-1)!;
    const visible = (s: number) => skyline.spans!.some(([a, b]) => a <= s && s <= b);
    expect(visible(open)).toBe(true);
    expect(visible(blocked)).toBe(false);
    expect(skyline.from.length).toBeLessThan(part.place.sees.length / 4);
  }
});

it('caps concave footprints with an open courtyard, all faces up', () => {
  const m = new Mason();
  cap(m, [[[0, 0], [10, 0], [10, 10], [5, 10], [5, 8], [0, 8]], [[2, 2], [2, 5], [4, 5], [4, 2]]], 7, [1, 1, 1]);
  const { vertices, indices } = m.model();
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = Array.from(indices.slice(i, i + 3), j => j * MODEL_FLOATS);
    const size = (vertices[b + 2] - vertices[a + 2]) * (vertices[c] - vertices[a])
      - (vertices[c + 2] - vertices[a + 2]) * (vertices[b] - vertices[a]);
    expect(size).toBeGreaterThan(0);
    area += size / 2;
  }
  expect(area).toBe(84);
});

it('keeps a distant courtyard from subdividing all the other roof strips', () => {
  const m = new Mason();
  const courts = Array.from({ length: 20 }, (_, i): [number, number][] => {
    const x = i + 1, z = i * 4 + 1;
    return [[x, z], [x, z + 2], [x + 50, z + 2], [x + 50, z]];
  });
  cap(m, [[[0, 0], [100, 0], [100, 100], [0, 100]], ...courts], 9, [1, 1, 1]);
  expect(m.triangles).toBe(2 + courts.length * 6);
});

it('steers inside the three tight island corners at low speed', () => {
  const t = buildTrack(iles.circuit);
  for (const s of [871, 2199, 2630]) {
    expect(Math.max(...t.bend.slice(s - 5, s + 6))).toBeGreaterThan(1 / 17);
    expect(Math.min(...t.circuit.streets!.pace.slice(s - 5, s + 6))).toBeLessThanOrEqual(12);
  }
});

it('keeps the published course, lane widths, hazards and finish times under the new scenery', async () => {
  const [a,b,sites] = await Promise.all(streetSections.map(section));
  const control = streets(ETOILE, assemble([a,b] as Sections), 'B', sites as Sites);
  expect(control.theme.id).toBe('streetsB');
  expect(part.theme.id).toBe('streetsDetail');
  // Each invocation of measure returns a fresh edge closure. Compare
  // both of its lane profiles over the lap as well as all other fields.
  const measured = (road: typeof circuit) => {
    const { edge, ...streets } = road.streets!;
    return { ...road, streets, edges: [-1,1].map(side =>
      Float64Array.from({length:4*track.length}, (_,i) => edge(i/4, side))) };
  };
  expect(measured(part.circuit)).toEqual(measured(control.circuit));
  const finishes = (road: typeof circuit) => {
    const route = buildTrack(road);
    const race = createRace({ circuit: ETOILE, level: 'normal', karts: grid, laps: 3, seed: 217 }, route);
    while (!isOver(race) && race.time<390) step(race, [], route);
    expect(isOver(race)).toBe(true);
    return race.karts.map(k => [k.rank,k.finish]);
  };
  expect(finishes(part.circuit)).toEqual(finishes(control.circuit));
});

it('sizes typical windows from the wall span and preserves known or estimated floor counts', () => {
  const house = { rings: [], wall: 0, roof: 0, height: 20, rise: 3, ordinary: true, floors: 5 };
  expect(facadeCourses(house, 12)).toEqual({ height: 17, levels: 5, bays: 4 });
  expect(facadeCourses({ ...house, floors: -6 }, 18)).toEqual({ height: 17, levels: 6, bays: 6 });
  expect(facadeCourses({ ...house, floors: 0 }, 1)).toEqual({ height: 17, levels: 5, bays: 0 });
});

for (const { circuit } of courses) for (const level of ['nuit', 'normal', 'fou'] as const) it(circuit.id + ' ' + level + ' takes every machine through three laps without a reset', () => {
  const track = buildTrack(circuit);
  const race = createRace({ circuit: circuit.id, level, karts: grid, laps: 3, seed: 217 }, track);
  let backs = 0, boxes = 0, laps = 0, excess = -Infinity;
  while (!isOver(race) && race.time < 390) {
    step(race, [], track);
    for (const k of race.karts) {
      excess = Math.max(excess, Math.abs(k.d) + 1.45 - sideAt(track, k.s, Math.sign(k.d)));
    }
    for (const e of race.events) {
      if (e.type === 'back') backs++;
      if (e.type === 'box') boxes++;
      if (e.type === 'lap') laps++;
    }
  }
  console.info(level, { backs, boxes, laps, excess, times: race.karts.map(k => k.finish?.toFixed(2)) });
  expect(isOver(race)).toBe(true);
  expect(backs).toBe(0);
  expect(boxes).toBeGreaterThan(0);
  expect(laps).toBe(24);
  expect(excess).toBeLessThan(0.0001);
});

const view = { width: 412, height: 915 };
it('draws the Étoile minimap with fewer strokes and keeps the metre samples within 0.2 px', () => {
  const race = createRace({ circuit: circuit.id, level: 'normal', karts: grid, laps: 1, seed: 217 }, track);
  const r = createRecordingRenderer(view);
  dial(track, [], race, 0, [])(r, { ...view, x: 0, y: 0 });
  const segments = r.calls.filter(c => c.method === 'line').map(c => c.args);
  expect(segments.length).toBeLessThan(track.length / 20);
  expect(segments.at(-1)!.slice(2, 4)).toEqual(segments[0].slice(0, 2));
  const { x, z } = track;
  const left = Math.min(...x), right = Math.max(...x), north = Math.min(...z), south = Math.max(...z);
  const scale = 67 / Math.max(right - left, south - north);
  let worst = 0;
  for (let i = 0; i < track.length; i++) {
    const u = view.width - 50 + (x[i] - (left + right) / 2) * scale;
    const v = 106 + (z[i] - (north + south) / 2) * scale;
    const closest = Math.min(...segments.map(([a, b, c, d]) => {
      const dx = c - a, dy = d - b;
      const t = Math.max(0, Math.min(1, ((u - a) * dx + (v - b) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(a + t * dx - u, b + t * dy - v);
    }));
    worst = Math.max(worst, closest);
  }
  expect(worst).toBeLessThanOrEqual(.2);
});

it('warns both inside and outside drivers before Marceau and holds a completed split', () => {
  const race = createRace({ circuit: circuit.id, level: 'normal', karts: grid, laps: 3, seed: 217 }, track);
  const turns = circuit.streets!.turns;
  const turn = turns.find(([, , name]) => name === 'Avenue Marceau')!;
  expect(fr.streets.directions[turns[0][2]]).toBe('Avenue des Champs-Élysées');
  expect(en.streets.directions[turns[0][2]]).toBe('Champs-Elysees');
  expect(turn[1]).toBe(1);
  expect(turn[0]).toBeGreaterThan(950);
  expect(turn[0]).toBeLessThan(965);
  const r = createRecordingRenderer(view);
  const free = { ...view, x: 0, y: 0 };
  const splits: number[] = [];
  const draw = dial(track, turns, race, 0, splits);
  for (const d of [-8, 8]) for (const approach of [68, 22]) {
    r.reset();
    Object.assign(race.karts[0], { s: turn[0] - approach, d });
    race.time = 30;
    draw(r, free);
    expect(r.texts()).toContain('Avenue Marceau');
    expect(r.texts()).toContain('0 : 30,00');
  }
  r.reset();
  race.time = 59.99999;
  draw(r, free);
  expect(r.texts()).toContain('1 : 00,00');
  splits.push(64.25);
  race.time = 65;
  race.karts[0].s = track.length + 11;
  r.reset();
  draw(r, free);
  expect(r.texts()).toEqual(['1 : 04,25']);
});

for (const part of courses) for (const vitesse of ['nuit', 'normal', 'fou']) for (const aide of ['oui', 'non']) {
  const { circuit } = part;
  it(circuit.id + ' reaches the finish with the player controls on ' + vitesse + ', aide ' + aide, () => {
    const ctx = createTestContext({ seed: 9, meta: game.meta });
    const race = createStreetRace({ ...ctx, options: { ...ctx.options, circuit: circuit.id, tours: '3', vitesse, aide }, part });
    try {
      advance(race, 360);
      expect(race.outcome.value?.result).toBe('finished');
    } finally {
      race.dispose?.();
    }
  });
}

for (const part of courses) for (const level of ['high', 'medium', 'low', 'plain'] as const) {
  const { circuit } = part, track = buildTrack(circuit);
  it(circuit.id + ' keeps the city within its share every five metres in both directions on ' + level, () => {
    const city = createCity(part.place, part.theme, track);
    const scene = new Scene({ view, theme: testTheme, level, reducedMotion: false });
    const camera = createPerspectiveCamera(scene, { distance: 9 });
    let peak = 0, draws = 0;
    for (let s = 0; s < track.length; s += 5) for (const sign of [-1, 1]) {
      scene.reset();
      scene.begin(camera);
      city.draw(scene, { x: track.x[s], z: track.z[s], lookX: sign * track.wayX[s], lookZ: sign * track.wayZ[s], wide: 0.82 }, s, false);
      const { triangles, drawCalls } = sceneStats(scene);
      peak = Math.max(peak, triangles);
      draws = Math.max(draws, drawCalls);
    }
    console.info('city', level, peak, draws);
    expect(peak).toBeLessThanOrEqual(SHARE[level]);
    expect(draws).toBeLessThanOrEqual(25);
  });
  it(circuit.id + ' plays the review through the actual race with the grid on ' + level, () => {
    const ctx = createTestContext({ seed: 2, meta: game.meta });
    const race = createStreetRace({ ...ctx, options: { ...ctx.options, circuit: circuit.id, tours: '1' }, part });
    const scene = new Scene({ view, theme: testTheme, level, reducedMotion: false });
    let peak = 0, calls = 0;
    for (let i = 0; i < 180 && !race.outcome.value; i++) {
      scene.reset();
      race.render3d!(scene);
      const { triangles, drawCalls } = sceneStats(scene);
      peak = Math.max(peak, triangles);
      calls = Math.max(calls, drawCalls);
      advance(race, 1);
    }
    console.info('game', level, peak, calls, race.outcome.value);
    expect(race.outcome.value).toBeTruthy();
    expect(peak).toBeLessThanOrEqual(level === 'high' ? 100_000 : level === 'medium' ? 60_000 : 35_000);
    expect(calls).toBeLessThanOrEqual(40);
    race.dispose?.();
  });
}
