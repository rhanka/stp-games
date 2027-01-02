import { expect, it, vi } from 'vitest';
import { createCity } from '../../cities/city';
import { Mason } from '../../cities/mason';
import type { Site } from '../../cities/street';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { advance, createTestContext, testTheme } from '../../core/testing';
import { Scene } from '../../gl3d/scene';
import game from './index';
import { course, type Course } from './parts/streets/course';
import { ETOILE, finishes } from './preview';
import { etoile, section } from './testStreets';
import { buildTrack } from './track';
import * as world from './world';

const ctx = createTestContext({ seed: 17, meta: game.meta });
function start(part: Course) {
  return game.create({ ...ctx, part, options: { ...ctx.options, circuit: ETOILE } });
}
function picture(race: ReturnType<typeof start>, scene = new Scene({ view: { width: 412, height: 900 }, theme: testTheme, reducedMotion: true, level: 'low' })) {
  scene.reset();
  race.render3d!(scene);
  return scene.batches.filter(b => b.count && typeof b.state === 'string' && b.state.startsWith('streets'))
    .map(b => String(b.state).split('-')[0]);
}

it.each([['low', .6], ['plain', .72]] as const)('protects the next grid after %s at %f, even with every section cached', async (level, resolution) => {
  const choice = await course(ETOILE, 2);
  const grid = (await choice.prepare(section))!;
  await grid.refine!();
  const refine = vi.spyOn(grid, 'refine');
  const scene = Object.assign(new Scene({ view: { width: 1280, height: 800 }, theme: testTheme, reducedMotion: true, level: 'low' }), { resolution: .72 });
  const frame = () => new Set(picture(race, scene));
  let race = start(choice);
  try {
    await vi.waitFor(() => expect(frame()).toEqual(new Set(['streetsDetail'])));
    advance(race, 6);
    scene.level = level;
    scene.resolution = resolution;
    expect(frame()).toEqual(new Set(['streetsDetail']));
    scene.level = 'low';
    scene.resolution = .72;
    for (const [frames, duration, change] of [[10, 16], [150, 23], [150, 16.7, 75], [150, 16.7]]) {
      race.dispose?.();
      race = start(choice);
      await Promise.resolve();
      expect(frame()).toEqual(new Set(['streetsB']));
      expect(refine).toHaveBeenCalledOnce();
      advance(race, 6);
      let now = 100;
      const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
      try {
        for (let i = 0; i < frames; i++) {
          if (i === change) scene.level = 'medium';
          now += duration;
          race.update(1 / 60);
          expect(frame()).toEqual(new Set(['streetsB']));
        }
      } finally { clock.mockRestore(); }
    }
    race.dispose?.();
    race = start(choice);
    await vi.waitFor(() => expect(frame()).toEqual(new Set(['streetsDetail'])));
    expect(refine).toHaveBeenCalledTimes(2);
  } finally { race.dispose?.(); refine.mockRestore(); }
});

it('slices the first plain grid without forcing all its districts into the first frame', async () => {
  const { part } = await held();
  vi.stubGlobal('requestAnimationFrame', () => 1);
  const created = vi.spyOn(world, 'createWorld');
  const race = start(part);
  const scene = Object.assign(new Scene({ view: { width: 1280, height: 800 }, theme: testTheme, reducedMotion: true }), { resolution: 1 });
  let t = 0;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => t += .125);
  try {
    const city = created.mock.results[0].value.city;
    let frames = 0;
    while (!picture(race, scene).includes('streetsB')) {
      if (++frames > 120) throw Error('Plain grid missed the countdown');
    }
    expect(frames).toBeGreaterThan(0);
    expect(city.hurried).toBe(0);
    advance(race, 6);
    expect(race.status.value).toMatch(/Tour 1/);
  } finally {
    race.dispose?.();
    clock.mockRestore();
    created.mockRestore();
    vi.unstubAllGlobals();
  }
});

// Read the real files before the test. Only the last response is held back.
async function held() {
  const data = new Map(await Promise.all(finishes.map(async id => [id, await section(id)] as const)));
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  const part = await course(ETOILE, 2);
  const plain = await part.prepare(async name => {
    if (name === finishes.at(-1)) await wait;
    return data.get(name) ?? section(name);
  });
  return { part, plain, async deliver() {
    release();
    await new Promise(resolve => setTimeout(resolve, 0));
  } };
}

it.each(['driving', 'disposed', 'superseded'] as const)('does no modelling for a %s race on late delivery', async state => {
  const { part, plain, deliver } = await held();
  const create = vi.spyOn(world, 'createWorld');
  const first = start(part);
  let second: ReturnType<typeof start> | undefined;
  try {
    if (state === 'driving') {
      advance(first, 7);
      expect(first.status.value).toMatch(/Tour 1/);
    } else if (state === 'superseded') {
      second = start({ prepare: part.prepare, ready: { ...plain!, refine: undefined } });
    } else first.dispose?.();
    create.mockClear();
    await deliver();
    expect(create).not.toHaveBeenCalled();
    expect(part.ready === plain).toBe(true);
    if (state === 'driving') {
      expect(new Set(picture(first))).toEqual(new Set(['streetsB']));
      first.dispose?.();
      second = start(part);
      await vi.waitFor(() => expect(new Set(picture(second!))).toEqual(new Set(['streetsDetail'])));
      expect(part.ready?.circuit).toBe(plain!.circuit);
    }
  } finally {
    second?.dispose?.();
    first.dispose?.();
    create.mockRestore();
  }
});

it('finishes only the second of two grids sharing the same pending files', async () => {
  const { part, deliver } = await held();
  const first = start(part);
  const second = start(part);
  const create = vi.spyOn(world, 'createWorld');
  try {
    await deliver();
    await vi.waitFor(() => expect(new Set(picture(second))).toEqual(new Set(['streetsDetail'])));
    expect(create).toHaveBeenCalledOnce();
    expect(new Set(picture(first))).toEqual(new Set(['streetsB']));
  } finally {
    first.dispose?.();
    second.dispose?.();
    create.mockRestore();
  }
});

it.each(['exit', 'green light'])('suspends unfinished work at the %s and resumes on the next grid', async stop => {
  const { part, plain, deliver } = await held();
  const queue: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => queue.push(fn));
  const first = start(part);
  const tick = async () => {
    queue.splice(0).forEach(fn => fn(performance.now()));
    await new Promise(resolve => setTimeout(resolve, 0));
  };
  try {
    await deliver();
    // Force a yield even when all the files fit into one workstation frame.
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now += .2);
    try { await tick(); } finally { clock.mockRestore(); }
    expect(queue).toHaveLength(1);
    expect(part.ready === plain).toBe(true);
    expect(new Set(picture(first))).toEqual(new Set(['streetsB']));
    if (stop === 'exit') first.dispose?.();
    else advance(first, 7);
    await tick();
    expect(queue).toHaveLength(0);
    expect(part.ready === plain).toBe(true);
    const second = start(part);
    try {
      // A stale disposal cannot cancel its successor.
      first.dispose?.();
      for (let i = 0; i < 200; i++) {
        await tick();
        if (picture(second).includes('streetsDetail')) break;
      }
      expect(new Set(picture(second))).toEqual(new Set(['streetsDetail']));
      advance(second, 7);
      expect(new Set(picture(second))).toEqual(new Set(['streetsDetail']));
    } finally { second.dispose?.(); }
  } finally {
    first.dispose?.();
    vi.unstubAllGlobals();
  }
});

it.each(['wall', 'point', 'bays', 'shop', 'levels', 'width', 'edge', 'grid', 'junction'] as const)('rejects damaged %s before building any optional district', async damage => {
  const part = await course(ETOILE, 2);
  const plain = (await part.prepare(async name => {
    const data = await section(name);
    if (name === ETOILE + '-arc') {
      const arc = data as typeof import('./parts/paris-etoile-arc').default;
      const map = structuredClone(arc.map);
      if (damage === 'grid') map.grids[64][1] = 1;
      if (damage === 'junction') map.exits[0].splice(2, 2, ...map.exits[0].slice(0,2));
      return { ...arc, map };
    }
    if (name === ETOILE + '-fond0') {
      const copy = structuredClone(data) as number[][];
      const wall = copy[0];
      if (damage === 'wall') [wall[2], wall[3]] = [wall[0], wall[1]];
      if (damage === 'point') wall[1] = NaN;
      return copy;
    }
    if (name === ETOILE + '-rues0') {
      const copy = structuredClone(data) as [number, number[], number[], number[], string, number[][], number[]][][];
      const face = copy[0][0];
      if (damage === 'bays') face[1].fill(0);
      if (damage === 'shop') face[6] = [0, 0];
      if (damage === 'levels') face[3] = [0, 0];
      if (damage === 'width') face[2] = [];
      if (damage === 'edge') face[0] = 99999;
      return copy;
    }
    return data;
  }))!;
  expect(await plain.refine!() === undefined).toBe(true);
  expect(part.ready === plain).toBe(true);
  expect(plain.theme.id).toBe('streetsB');
});

it('prepares actual visible districts and the horizon without submitting or hurrying any of them', () => {
  const scene = new Scene({ view: { width: 412, height: 900 }, theme: testTheme, reducedMotion: true, level: 'low' });
  const track = buildTrack(etoile.circuit);
  const s = track.length - 15;
  const eye = { x: track.x[s], z: track.z[s], lookX: track.wayX[s], lookZ: track.wayZ[s], wide: .61 };
  scene.begin(createPerspectiveCamera(scene, { distance: 9 }));
  vi.stubGlobal('requestAnimationFrame', () => 0);
  const clock = vi.spyOn(performance, 'now');
  try {
    let t = 0;
    clock.mockImplementation(() => t += .125);
    const city = createCity(etoile.place, etoile.theme, track);
    let frames = 0;
    while (!city.draw(scene, eye, s, false, t + 3)) {
      expect(scene.batches.some(b => b.count > 0)).toBe(false);
      if (++frames > 300) throw Error('The grid never finished');
    }
    expect(frames).toBeGreaterThan(1);
    city.draw(scene, eye, s, true);
    expect(city.hurried).toBe(0);
    expect(scene.batches.some(b => b.count > 0)).toBe(true);
  } finally {
    clock.mockRestore();
    vi.unstubAllGlobals();
  }
});

it('splits the Arc and the distant walls without changing their models', () => {
  for (const landmark of etoile.place.landmarks.slice(0, 2)) {
    const build = (split: boolean) => {
      const m = new Mason(), jobs: (() => void)[] = [];
      const defer = (tasks: typeof jobs) => jobs.push(...tasks.reverse());
      const site = { m, detail: 2, defer: split ? defer : undefined } as Site;
      etoile.place.monuments[landmark.name](site, [landmark.x, landmark.y, landmark.z]);
      let count = 0;
      while (jobs.length) {
        jobs.pop()!();
        count++;
      }
      if (split) expect(count).toBeGreaterThan(8);
      return m.model();
    };
    const original = build(false), sliced = build(true);
    for (const key of ['indices', 'vertices'] as const) {
      expect(Buffer.from(sliced[key].buffer).equals(Buffer.from(original[key].buffer))).toBe(true);
    }
  }
});
