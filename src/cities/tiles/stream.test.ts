import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import audit from '../../../debug/city-data/paris-grand-loop.json';
import { Mason } from '../mason';
import * as mesh from './model';
import { drawGrandSpectators, grandSpectators } from './grandSpectators';
import { testTheme } from '../../core/testing';
import { TODAY } from '../themes/today';
import { DROUOT_NEIGHBOURS, type Address, type Point } from './grid';
import { barrierPanels } from './grandBarriers';
import { sparkCost } from './grandContacts';
import { drawGrandPickups, grandRoadFeatures } from './grandPickups';
import { drawGrid } from './grandKarts';
import type { Closure, RoadMetre } from './grandRoad';
import { GRAND_START, installGrandRace, newGrandRace } from './grandRace';
import { toward } from './plan';
import { Scene } from '../../gl3d/scene';
import { gridLoadingMessage, MAX_CALLS, pilotAddresses, PlainTileSource, STREET_LOOKAHEAD, TILE_TIMEOUT, TileStream, VIEWS, type Eye } from './stream';
import { readTile, tileHeader, tileKey, worldBounds } from './tile';

const origin: Address = [17, 66384, 45084];
const fixture = (address: Address) => JSON.stringify({ ...tileHeader(address), buildings: [], roads: [], crossings: [], cover: [] });
const parsed = (address: Address) => readTile(JSON.parse(fixture(address)), address);
const eyeAt = (address: Address): Eye => {
  const [w, n, e, s] = worldBounds(address);
  return { x: (w + e) / 2, z: (n + s) / 2, lookX: 0, lookZ: -1, wide: 0.9 };
};

describe('city streaming', () => {
  it('reopens previously loaded tile bodies offline and retries unsuccessful downloads', async () => {
    const [zoom, x, z] = origin;
    const retry: Address = [zoom, x + 1, z];
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(fixture(origin)))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(fixture(retry)));
    const source = new PlainTileSource(new URL('https://example.invalid/paris/'), request);
    const original = await source.get(origin);
    expect(readTile(original, origin)).toBe(original);
    expect(() => readTile(original, retry)).toThrow('Invalid city tile');
    await expect(source.get(retry)).rejects.toThrow('503');
    await expect(source.get(retry)).resolves.toEqual(parsed(retry));
    request.mockRejectedValue(new Error('offline'));
    await expect(source.get(origin)).resolves.toBe(original);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('uses two requests at once, builds models and drops them when the eye leaves', async () => {
    const requested: Address[] = [];
    const pending: (() => void)[] = [];
    const addresses: Address[] = [origin, [17, 66384, 45083], [17, 66385, 45084]];
    const stream = new TileStream({ get: (address) => {
      requested.push(address);
      return new Promise((resolve) => pending.push(() => resolve(parsed(address))));
    } }, addresses);
    const eye = eyeAt(origin);
    expect(stream.update(eye, 'high', TODAY).loading).toBe(2);
    expect(requested[0]).toEqual(origin);
    expect(stream.update(eye, 'high', TODAY).loading).toBe(2);
    expect(requested).toHaveLength(2);
    for (const release of pending.splice(0)) release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(stream.update(eye, 'high', TODAY).models.some(({ key }) => key === origin.join('/'))).toBe(true);
    expect(stream.memory().meshBytes).toBeGreaterThan(0);
    const far = stream.update({ ...eye, x: eye.x - 1200 }, 'high', TODAY);
    expect(far.models).toEqual([]);
    expect(stream.memory()).toEqual({ active: 0, meshBytes: 0 });
    for (const release of pending.splice(0)) release();
  });
});

it('reserves every extra draw and triangle before batching the visible tiles', async () => {
  const addresses = Array.from({ length: 4 }, (_, i): Address => [17, 66384, 45084 - i]);
  const stream = new TileStream({ get: async (address) => parsed(address) }, addresses);
  const extras = { drawCalls: MAX_CALLS - 3, triangles: VIEWS.high.budget - 20 };
  const eye = eyeAt(origin);
  for (let i = 0; i < 12; i++) {
    stream.update(eye, 'high', TODAY, extras);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  const { models } = stream.update(eye, 'high', TODAY, extras);
  expect(models).toHaveLength(1);
  expect(models.reduce((sum, { model }) => sum + model.indices.length / 3, extras.triangles + 13)).toBeLessThanOrEqual(VIEWS.high.budget);
});

it('keeps the detailed street under and ahead of the kart and the buildings within 80 m at all 88 poses', async () => {
  const addresses = [...pilotAddresses, ...DROUOT_NEIGHBOURS];
  const bodies = new Map(addresses.map((a) => [tileKey(a), readFileSync('debug/city-data/' + tileKey(a) + '.json', 'utf8')]));
  const route = audit.routes.find(({ id }) => id === audit.driving.road)!;
  const lapStreets = new Set(route.sourceRoads.map(({ street }) => street));
  const metres = audit.driving.metres as unknown as readonly RoadMetre[];
  const panels = barrierPanels(metres, audit.driving.closures as unknown as readonly Closure[]);
  const { track } = installGrandRace(metres);
  const area = { x: 0, y: 0, width: 1280, height: 720 };
  const scene = new Scene({ view: area, theme: testTheme, reducedMotion: true });
  const views = { views: [{ area, projection: new Float32Array(16), view: new Float32Array(16) }] };
  const race = newGrandRace(1);
  const roadFeatures = grandRoadFeatures(track, metres).indices.length / 3;
  for (const quality of ['high', 'low'] as const) {
    const stream = new TileStream({ get: async (address) => readTile(JSON.parse(bodies.get(tileKey(address))!), address) }, addresses, lapStreets, panels);
    const peaks = { triangles: 0, drawCalls: 0 };
    for (let i = 0; i < 88; i++) {
      const s = i * 20, [x, z] = metres[s], [tx, tz] = metres[(s + 7) % metres.length];
      scene.begin(views);
      drawGrid(scene, track, race, new Array<number>(8).fill(0));
      drawGrandPickups(scene, track, race, s - GRAND_START);
      const grid = scene.stats();
      const extras = { drawCalls: grid.drawCalls, triangles: grid.triangles + sparkCost.triangles + roadFeatures };
      const kart: Point = [x, z];
      const [ax, az] = metres[(s + STREET_LOOKAHEAD) % metres.length];
      const ahead: Point = [ax, az];
      const [lookX, lookZ] = toward(kart, [tx, tz]);
      const eye = { x: x - 6.8 * lookX, z: z - 6.8 * lookZ, lookX, lookZ, wide: 1.006 };
      let view = stream.update(eye, quality, TODAY, extras, kart, ahead);
      for (let retry = 0; !view.ready && retry < 60; retry++) {
        await Promise.resolve();
        view = stream.update(eye, quality, TODAY, extras, kart, ahead);
      }
      const triangles = view.models.reduce((sum, { model }) => sum + model.indices.length / 3, extras.triangles + 13);
      const label = quality + ' at ' + s + ' m';
      expect(view.ready, label).toBe(true);
      expect(view.nearStreet, label).toBeTruthy();
      expect(view.aheadStreet, label).toBeTruthy();
      expect(view.droppedNearBuildings, label).toBe(0);
      peaks.triangles = Math.max(peaks.triangles, triangles);
      peaks.drawCalls = Math.max(peaks.drawCalls, view.models.length + extras.drawCalls + 2);
      expect(triangles, label).toBeLessThanOrEqual(VIEWS[quality].budget);
      expect(view.models.length + extras.drawCalls + 2, label).toBeLessThanOrEqual(MAX_CALLS);
    }
    console.log(quality, peaks);
  }
}, 120_000);

it('times out stalled reads, reports a retry to the grid and recovers both slots', async () => {
  vi.useFakeTimers();
  const addresses: Address[] = [origin, [17, 66384, 45083]];
  const signals: AbortSignal[] = [];
  const stream = new TileStream({ get: (address, signal) => {
    signals.push(signal!);
    return signals.length <= 2 ? new Promise(() => {}) : Promise.resolve(parsed(address));
  } }, addresses);
  const update = () => stream.update(eyeAt(origin), 'low', TODAY);
  try {
    expect(update().loading).toBe(2);
    await vi.advanceTimersByTimeAsync(TILE_TIMEOUT);
    expect(signals.every(({ aborted }) => aborted)).toBe(true);
    const failed = update();
    expect(failed.loading).toBe(0);
    expect(gridLoadingMessage(failed)).toMatch(/Retrying/);
    stream.retryNow();
    expect(update().loading).toBe(2);
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 6; i++) update();
    expect(update().ready).toBe(true);
    expect(gridLoadingMessage(update())).toBeUndefined();
  } finally {
    stream.dispose();
    vi.useRealTimers();
  }
});

it('releases a synchronous failure and aborts live requests on disposal', async () => {
  let signal: AbortSignal | undefined;
  const get = vi.fn((_: Address, token?: AbortSignal): Promise<never> => {
    signal = token;
    throw new Error('offline');
  });
  const stream = new TileStream({ get }, [origin]);
  const update = () => stream.update(eyeAt(origin), 'low', TODAY);
  expect(update()).toMatchObject({ loading: 0, failures: 1 });
  get.mockImplementation((_, token) => {
    signal = token;
    return new Promise(() => {});
  });
  stream.retryNow();
  expect(update().loading).toBe(1);
  stream.dispose();
  expect(signal?.aborted).toBe(true);
  expect(stream.memory()).toEqual({ active: 0, meshBytes: 0 });
  await Promise.resolve();
});

it('rejects invalid tiles from a custom source before any bake and accepts a valid retry', async () => {
  const get = vi.fn().mockResolvedValueOnce({ ...parsed(origin), v: 2 }).mockResolvedValueOnce(parsed(origin));
  const stream = new TileStream({ get }, [origin]);
  const update = () => stream.update(eyeAt(origin), 'low', TODAY);
  try {
    update();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(update()).toMatchObject({ failures: 1, lastFailure: 'Error: Invalid city tile ' + tileKey(origin), models: [] });
    expect(stream.bakes).toHaveLength(0);
    stream.retryNow();
    update();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(update().ready).toBe(true);
  } finally {
    stream.dispose();
  }
});

it('evicts the least recently used parsed tile from a full cache', async () => {
  const addresses: Address[] = [origin, [17, 66384, 45083], [17, 66384, 45082]];
  const request = vi.fn<typeof fetch>();
  for (const address of [...addresses, addresses[1]]) request.mockResolvedValueOnce(new Response(fixture(address)));
  const source = new PlainTileSource(new URL('https://example.invalid/'), request, 2);
  const first = await source.get(origin);
  await source.get(addresses[1]);
  expect(await source.get(origin)).toBe(first);
  await source.get(addresses[2]);
  await source.get(addresses[1]);
  expect(request).toHaveBeenCalledTimes(4);
});

it('keeps the same joined tiles when nearby entries swap distance and the extras exhaust the call cap', async () => {
  const addresses: Address[] = [origin, [17, 66385, 45084], [17, 66384, 45083]];
  const stream = new TileStream({ get: async (address) => parsed(address) }, addresses);
  const [, n, e] = worldBounds(origin);
  const eye = { ...eyeAt(origin), x: e - 8, z: n + 24, wide: 4 };
  const extras = { drawCalls: MAX_CALLS - 2, triangles: 0 };
  const update = (view = eye) => stream.update(view, 'low', TODAY, extras);
  for (let i = 0; i < 8; i++) {
    update();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  const { models } = update();
  expect(models.map(({ key }) => key)).toEqual(['far-tiles']);
  const turned = update({ ...eye, x: e + 8 });
  expect(turned.models[0].model).toBe(models[0].model);
  expect(models[0].model.indices.length).toBeGreaterThan(6);
  stream.dispose();
});

it('keeps street detail across focus jumps and skips unreserved low-quality frontage', async () => {
  const stream = new TileStream({ get: async (address) => parsed(address) }, [origin]);
  const eye = eyeAt(origin);
  const update = (kart?: Point) => stream.update(eye, 'low', TODAY, undefined, kart, kart);
  update();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(update().ready).toBe(true);
  expect(stream.bakes).toHaveLength(1);
  const frontage = vi.spyOn(mesh, 'frontageModels');
  try {
    expect(update([eye.x, eye.z]).ready).toBe(true);
    expect(update([eye.x + 28, eye.z]).ready).toBe(true);
    expect(stream.bakes).toHaveLength(2);
    expect(frontage).not.toHaveBeenCalled();
    const far = stream.update({ ...eye, x: eye.x + 1000 }, 'low', TODAY, undefined, [eye.x, eye.z], [eye.x, eye.z]);
    expect(far.ready).toBe(true);
    expect(far.nearStreet).toBe(tileKey(origin));
    expect(stream.memory().meshBytes).toBeGreaterThan(0);
    expect(stream.update({ ...eye, x: eye.x + 1000 }, 'low', TODAY).models).toEqual([]);
    expect(stream.memory()).toEqual({ active: 0, meshBytes: 0 });
  } finally {
    frontage.mockRestore();
    stream.dispose();
  }
});

it.each(['medium', 'high'] as const)('keeps base fixtures while upgrading a reserved tile to %s', async (quality) => {
  const other: Address = [17, 66384, 45083];
  const eye = eyeAt(origin), ahead = eyeAt(other);
  const triangle = new Mason();
  triangle.face([1, 1, 1], [0, 1, 0], [eye.x, 0, eye.z], [eye.x + 1, 0, eye.z + 1], [eye.x + 1, 0, eye.z]);
  const model = triangle.model(), empty = new Mason().model();
  const roads = vi.spyOn(mesh, 'streetModel').mockReturnValue(model);
  const frontage = vi.spyOn(mesh, 'frontageModels').mockImplementation((_tile, _streets, _theme, detail) =>
    ({ fixtures: detail === 0 ? model : empty, buildings: empty, opera: empty }));
  let releaseOther!: () => void;
  const stream = new TileStream({ get: (address) => address === origin ? Promise.resolve(parsed(origin)) :
    new Promise((resolve) => { releaseOther = () => resolve(parsed(other)); }) }, [origin, other]);
  const update = (level: 'low' | typeof quality) =>
    stream.update(eye, level, TODAY, undefined, [eye.x, eye.z], [ahead.x, ahead.z]);
  const indexCount = (view: ReturnType<typeof update>) => view.models.find(({ key }) => key === tileKey(origin))?.model.indices.length;
  try {
    update('low');
    await new Promise((resolve) => setTimeout(resolve, 0));
    update('low');
    const low = update('low');
    expect(low.nearStreet).toBe(tileKey(origin));
    expect(indexCount(low)).toBe(6);
    releaseOther();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const upgrading = update(quality);
    expect(upgrading.ready).toBe(false);
    expect(indexCount(upgrading)).toBe(6);
  } finally {
    stream.dispose();
    roads.mockRestore();
    frontage.mockRestore();
  }
});

it('trims a nearby building before the street ahead, including with only a base mesh', async () => {
  const eye = eyeAt(origin);
  const triangle = (z: number) => {
    const m = new Mason();
    m.face([1, 1, 1], [0, 1, 0], [eye.x, 0, z], [eye.x + 1, 0, z + 1], [eye.x + 1, 0, z]);
    return m.model();
  };
  const street = triangle(eye.z - 48), building = triangle(eye.z - 24), empty = new Mason().model();
  const roads = vi.spyOn(mesh, 'streetModel').mockReturnValue(street);
  const frontage = vi.spyOn(mesh, 'frontageModels').mockReturnValue({ fixtures: empty, buildings: building, opera: empty });
  const stream = new TileStream({ get: async () => parsed(origin) }, [origin]);
  try {
    stream.update(eye, 'low', TODAY);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const view = stream.update(eye, 'low', TODAY, { drawCalls: 0, triangles: VIEWS.low.budget - 14 });
    expect(view.models).toHaveLength(1);
    expect(view.models[0].model.vertices[2]).toBe(street.vertices[2]);
  } finally {
    stream.dispose();
    roads.mockRestore();
    frontage.mockRestore();
  }
});

it('submits the same static crowd geometry on successive frames', () => {
  const metres = audit.driving.metres as unknown as readonly RoadMetre[];
  const { track } = installGrandRace(metres);
  const init = { view: { width: 1280, height: 720 }, theme: testTheme, reducedMotion: true };
  const crowd = grandSpectators(track, metres, audit.driving.closures as unknown as readonly Closure[], TODAY, init);
  const scene = new Scene(init);
  const instanced = vi.spyOn(scene, 'mesh');
  const draw = () => {
    scene.begin({ views: [] });
    drawGrandSpectators(scene, crowd, [crowd.x, crowd.z], [1, 0], 105);
    return scene.batches.filter(({ count }) => count > 0);
  };
  const first = draw();
  expect(first.length).toBeGreaterThan(0);
  expect(first.every(({ shape }) => shape === 'still')).toBe(true);
  expect(draw()[0]).toBe(first[0]);
  expect(instanced).not.toHaveBeenCalled();
});

it('bakes spectators for a selected bend even when its closure crosses metre zero', () => {
  const metres = audit.driving.metres as unknown as readonly RoadMetre[];
  const { track } = installGrandRace(metres);
  const init = { view: { width: 1280, height: 720 }, theme: testTheme, reducedMotion: true };
  const start = metres.findIndex((row) => row[5] >= 1626);
  const normal = grandSpectators(track, metres, [], TODAY, init);
  const wrapped = grandSpectators(track, metres, [[start, 8, -1, metres[start][2], metres[8][2]]], TODAY, init);
  const size = (crowd: typeof normal) => crowd.pieces.reduce((sum, { model }) => sum + model.indices.length, 0);
  expect(size(wrapped)).toBeGreaterThan(size(normal));
});
