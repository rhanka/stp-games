import type { Model } from '../engine';
import type { Theme } from '../theme';
import type { BarrierPanel } from './grandBarriers';
import { contains, PILOT_BOX, PILOT_ZOOM, type Address, type Bounds, type Point } from './grid';
import { boundsOf, distance, expand } from './plan';
import { cellsOf, frontageModels, joinModels, STREET_FIXTURE_REACH, streetModel, wholeCell, type Cell } from './model';
import { streetsOf, type Detail } from './streets';
import { readTile, tileKey, toWorld, worldBounds, type Tile } from './tile';

export type Quality = 'high' | 'medium' | 'low';
export interface Eye {
  readonly x: number;
  readonly z: number;
  readonly lookX: number;
  readonly lookZ: number;
  readonly wide: number;
}

export const VIEWS = {
  high: { reach: 365, detail: 2, near: 115, budget: 90_000, fog: 275 },
  medium: { reach: 335, detail: 1, near: 75, budget: 55_000, fog: 165 },
  low: { reach: 310, detail: 1, near: 36, budget: 32_000, fog: 155 },
} as const;
const PRELOAD = 84;
export const TILE_TIMEOUT = 10_000;
const RETRY_DELAY = 2500;
const TILE_CACHE_SIZE = 32;
const SIDE_WARM = 155;
export const MAX_CALLS = 24;
export const STREET_LOOKAHEAD = 40;
export const BUILDING_RESERVE = 80;
const GROUND_AND_SKY = { triangles: 13, drawCalls: 2 };
type RenderCost = typeof GROUND_AND_SKY;
const NO_EXTRAS: RenderCost = { triangles: 0, drawCalls: 0 };
const UNKNOWN_OVERHANG = 200; // The largest overhang in the checked-in pilot is 191.3 m.

export const pilotAddresses: Address[] = [];
for (let x = PILOT_BOX[0]; x < PILOT_BOX[2]; x++) {
  for (let z = PILOT_BOX[1]; z < PILOT_BOX[3]; z++) pilotAddresses.push([PILOT_ZOOM, x, z]);
}

interface Entry {
  readonly address: Address;
  readonly key: string;
  readonly ground: Bounds;
  bounds?: Bounds;
  distance: number;
  visible: boolean;
  warm: boolean;
  tile?: Tile;
  base?: TileMesh;
  baseTheme?: string;
  detail?: TileMesh & { theme: string; level: Detail; focus: Point };
  loading?: AbortController;
  retry?: number;
}

interface TileMesh {
  streets: Cell[];
  fixtures: Cell[];
  buildings: Cell[];
  opera?: Cell;
}

function sameParts(prior: readonly Model[] | undefined, current: readonly Model[]) {
  return prior?.length === current.length && prior.every((part, i) => part === current[i]);
}


function visibility(bounds: Bounds, eye: Eye) {
  const [w, n, e, s] = bounds;
  const distance = Math.hypot(Math.max(w - eye.x, eye.x - e, 0), Math.max(n - eye.z, eye.z - s, 0));
  if (distance < 22) return { distance, visible: true };

  // Leave a margin at the edges of the horizontal frustum for the pitched camera.
  const xs = [w - eye.x - 12, e - eye.x + 12];
  const zs = [n - eye.z - 12, s - eye.z + 12];
  const corners = xs.flatMap((x) => zs.map((z) => ({
    depth: x * eye.lookX + z * eye.lookZ, side: x * eye.lookZ - z * eye.lookX,
  })));
  return { distance, visible: corners.some(({ depth }) => depth > 0) &&
    corners.some(({ depth, side }) => depth * eye.wide + side > 0) &&
    corners.some(({ depth, side }) => depth * eye.wide - side > 0) };
}

export interface TileSource {
  get(address: Address, signal?: AbortSignal): Promise<Tile>;
}

/** Keep a bounded cache of validated tiles even after meshes have been dropped. */
export class PlainTileSource implements TileSource {
  private readonly tiles = new Map<string, Tile>();
  constructor(private readonly base: URL, private readonly request: typeof fetch = (input, init) => fetch(input, init),
    private readonly capacity = TILE_CACHE_SIZE) {}

  async get(address: Address, signal?: AbortSignal): Promise<Tile> {
    signal?.throwIfAborted();
    const key = tileKey(address);
    const known = this.tiles.get(key);
    if (known) {
      this.tiles.delete(key);
      this.tiles.set(key, known);
      return known;
    }
    const response = await this.request(new URL(key + '.json', this.base), { signal });
    if (!response.ok) throw new Error('Tile ' + key + ' returned HTTP ' + response.status);
    const body: unknown = await response.json();
    signal?.throwIfAborted();
    const tile = readTile(body, address);
    this.tiles.set(key, tile);
    if (this.tiles.size > this.capacity) this.tiles.delete(this.tiles.keys().next().value!);
    return tile;
  }
}

export function gridLoadingMessage({ ready, failures }: { ready: boolean; failures: number }) {
  return !ready && failures > 0 ? 'Street tiles could not load. Retrying…' : undefined;
}

export class TileStream {
  private readonly entries: Entry[];
  private reading = 0;
  private disposed = false;
  private focus?: Point;
  private joined?: { parts: Model[]; model: Model };
  private readonly batches = new Map<string, { parts: Model[]; model: Model }>();
  private lastFailure = '';
  readonly loads: number[] = [];
  readonly bakes: number[] = [];
  constructor(private readonly source: TileSource, addresses = pilotAddresses, private readonly lapStreets?: ReadonlySet<string>,
    private readonly barriers?: readonly BarrierPanel[]) {
    this.entries = addresses.map((address) => ({
      address, key: tileKey(address), ground: worldBounds(address), distance: Infinity, visible: false, warm: false,
    }));
  }

  update(eye: Eye, quality: Quality, theme: Theme, extras = NO_EXTRAS, kart?: Point, aheadOnLap?: Point) {
    if (this.disposed) throw new Error('Tile stream is disposed');
    const { reach, near, detail, budget } = VIEWS[quality];
    const point: Point = kart ?? [eye.x, eye.z];
    if (!this.focus || distance(this.focus, point) >= 24) this.focus = point;
    const focus = this.focus;
    const ahead = { ...eye, wide: eye.wide + 0.58 };
    const front = kart && (aheadOnLap ?? [kart[0] + eye.lookX * STREET_LOOKAHEAD, kart[1] + eye.lookZ * STREET_LOOKAHEAD]);
    const underKart = kart && this.entries.find(({ ground }) => contains(kart, ground));
    const inFront = front && this.entries.find(({ ground }) => contains(front, ground));
    const reserved = new Set([underKart, inFront].filter((entry): entry is Entry => !!entry));
    for (const entry of this.entries) {
      const bounds = entry.bounds ?? entry.ground;
      const view = visibility(bounds, eye);
      const approach = visibility(entry.bounds ?? expand(entry.ground, UNKNOWN_OVERHANG), ahead);
      entry.distance = view.distance;
      entry.visible = reserved.has(entry) || view.visible && view.distance < reach;
      entry.warm = entry.visible || view.distance < SIDE_WARM || (approach.visible && approach.distance < reach + PRELOAD);
      if (approach.distance > reach + PRELOAD * 2) {
        entry.tile = undefined;
        entry.base = undefined;
      }
      if (!reserved.has(entry) && entry.distance > near + 65) entry.detail = undefined;
    }
    const wanted = this.entries.filter((entry) => entry.warm).sort((a, b) => a.distance - b.distance);
    const visible = wanted.filter(({ visible }) => visible);
    const priority = [...reserved, ...visible.filter((entry) => !reserved.has(entry)), ...wanted.filter(({ visible }) => !visible)];
    for (const entry of priority) {
      if (this.reading >= 2) break;
      if (!entry.tile && !entry.loading && (entry.retry ?? 0) <= performance.now()) void this.load(entry);
    }

    const current = (entry: Entry) => entry.detail?.theme === theme.id && entry.detail.level === detail &&
      distance(entry.detail.focus, focus) < 1;
    const richer = priority.find((entry) => entry.tile && (reserved.has(entry) || entry.distance < near) && !current(entry));
    const fresh = (entry: Entry) => !!entry.base && entry.baseTheme === theme.id;
    const missing = priority.find((entry) => entry.tile && !fresh(entry));
    if (richer && (!missing || reserved.has(richer) && fresh(richer))) {
      const retained = richer.detail?.theme === theme.id && richer.detail.level === detail ? richer.detail.streets : undefined;
      richer.detail = { theme: theme.id, level: detail, focus, ...this.bake(richer.tile!, theme, detail, focus, retained) };
    } else if (missing) {
      missing.base = this.bake(missing.tile!, theme, 0);
      missing.baseTheme = theme.id;
    }

    const partsOf = (cells: readonly Cell[], keep?: Point) => cells.filter(({ bounds }) => {
      if (keep && contains(keep, expand(bounds, 3))) return true;
      const view = visibility(bounds, eye);
      return view.visible && view.distance < reach;
    });
    const count = (parts: readonly Cell[]) => parts.reduce((sum, { model }) => sum + model.indices.length / 3, 0);
    const usable = (entry: Entry) => entry.detail && entry.detail.theme === entry.baseTheme &&
      entry.detail.level <= detail && (reserved.has(entry) || entry.distance <= near + 35) ? entry.detail : undefined;
    const fixturesOf = (mesh: TileMesh) => partsOf(mesh.fixtures)
      .filter(({ bounds }) => visibility(bounds, eye).distance < STREET_FIXTURE_REACH);
    const protectedCells = new Set<Cell>();
    const foregroundStreets = new Set<Cell>();
    const nearBuildings = new Set<Cell>();
    const landmarks = new Set<Cell>();
    const nearbyFixtures = new Set<Cell>();
    const chosen = visible.flatMap((entry) => {
      if (!entry.base) return [];
      const detail = reserved.has(entry) && usable(entry);
      const keep = entry === inFront ? front : undefined;
      const streets = partsOf((detail || entry.base).streets, keep);
      for (const part of streets) if (visibility(part.bounds, eye).distance < 72) foregroundStreets.add(part);
      if (detail) {
        for (const part of streets) {
          const bounds = expand(part.bounds, 2);
          if (entry === underKart && contains(point, bounds) || keep && contains(keep, bounds)) protectedCells.add(part);
        }
      }
      const fixtures = fixturesOf(quality === 'low' ? entry.base : detail || entry.base);
      for (const part of fixtures) if (visibility(part.bounds, eye).distance < 36) nearbyFixtures.add(part);
      const buildings = partsOf(entry.base.buildings);
      for (const part of buildings) if (visibility(part.bounds, eye).distance < BUILDING_RESERVE) nearBuildings.add(part);
      const opera = entry.base.opera ? partsOf([entry.base.opera]) : [];
      for (const part of opera) landmarks.add(part);
      return [{ entry, opera, parts: [...streets, ...fixtures, ...buildings, ...opera] }];
    });
    let triangles = GROUND_AND_SKY.triangles + extras.triangles + chosen.reduce((sum, { parts }) => sum + count(parts), 0);
    for (const choice of chosen) {
      const { entry } = choice;
      const refined = usable(entry);
      if (!refined || quality === 'low') continue;
      const parts = [...partsOf(refined.streets, entry === inFront ? front : undefined), ...fixturesOf(refined),
        ...partsOf(refined.buildings), ...choice.opera];
      const extra = count(parts) - count(choice.parts);
      if (!parts.length || triangles + extra > budget) continue;
      choice.parts = parts;
      triangles += extra;
    }
    let droppedNearBuildings = 0;
    if (triangles > budget) {
      const keepRank = (cell: Cell) => {
        if (nearBuildings.has(cell) || landmarks.has(cell)) return 3;
        if (foregroundStreets.has(cell)) return 3;
        const [w, n, e, s] = cell.bounds;
        const x = (w + e) / 2 - eye.x, z = (n + s) / 2 - eye.z;
        const depth = x * eye.lookX + z * eye.lookZ;
        const across = Math.abs(x * eye.lookZ - z * eye.lookX);
        // Preserve the forward street corridor as side and rear geometry falls away.
        if (depth > 35 && across < 24 + depth * 0.13) return 2;
        return nearbyFixtures.has(cell) ? 1 : 0;
      };
      const farthest = chosen.flatMap((choice) => choice.parts.filter((cell) => !protectedCells.has(cell)).map((cell) =>
        ({ choice, cell, distance: visibility(cell.bounds, eye).distance }))).sort((a, b) =>
        keepRank(a.cell) - keepRank(b.cell) || b.distance - a.distance);
      for (const { choice, cell } of farthest) {
        choice.parts = choice.parts.filter((part) => part !== cell);
        triangles -= cell.model.indices.length / 3;
        if (nearBuildings.has(cell)) droppedNearBuildings++;
        if (triangles <= budget) break;
      }
    }
    const models = chosen.flatMap(({ entry, parts: cells }) => {
      const parts = cells.map(({ model }) => model);
      if (!parts.length) return [];
      if (parts.length === 1) return [{ key: entry.key, model: parts[0] }];
      let batch = this.batches.get(entry.key);
      if (!batch || !sameParts(batch.parts, parts)) {
        batch = { parts, model: joinModels(parts) };
        this.batches.set(entry.key, batch);
      }
      return [{ key: entry.key, model: batch.model }];
    });
    const drawn = new Set(models.map(({ key }) => key));
    for (const key of this.batches.keys()) if (!drawn.has(key)) this.batches.delete(key);
    const maxTiles = MAX_CALLS - GROUND_AND_SKY.drawCalls - extras.drawCalls;
    if (models.length > maxTiles) {
      const parts = models.splice(maxTiles - 1).map(({ model }) => model);
      if (!this.joined || !sameParts(this.joined.parts, parts)) {
        this.joined = { parts, model: joinModels(parts) };
      }
      models.push({ key: 'far-tiles', model: this.joined.model });
    } else this.joined = undefined;
    const detailedStreetAt = (entry: Entry | undefined, at: Point | undefined) => at && entry &&
      chosen.find((choice) => choice.entry === entry)?.parts.some((part) =>
        protectedCells.has(part) && usable(entry)?.streets.includes(part) && contains(at, expand(part.bounds, 1))) ? entry.key : undefined;
    return {
      models,
      nearStreet: detailedStreetAt(underKart, kart),
      aheadStreet: detailedStreetAt(inFront, front),
      droppedNearBuildings,
      visible: visible.length,
      missing: visible.filter(({ base }) => !base).length,
      ready: priority.every((entry) => !!entry.bounds) &&
        visible.every((entry) => entry.base && entry.baseTheme === theme.id &&
          (!reserved.has(entry) && entry.distance >= near || current(entry))),
      loading: this.reading,
      failures: wanted.filter(({ retry }) => retry !== undefined).length,
      lastFailure: this.lastFailure,
    };
  }

  private bake(tile: Tile, theme: Theme, detail: Detail, focus?: Point, retained?: Cell[]) {
    const start = performance.now();
    const roads = streetsOf(tile, this.lapStreets, this.barriers !== undefined);
    const streets = retained ?? cellsOf(streetModel(tile, roads, theme, detail, this.barriers), detail ? 16 : 48);
    const models = frontageModels(tile, roads, theme, detail, focus);
    const mesh: TileMesh = { streets, fixtures: cellsOf(models.fixtures, 24), buildings: cellsOf(models.buildings, 24),
      opera: detail ? undefined : wholeCell(models.opera) };
    this.bakes.push(performance.now() - start);
    if (this.bakes.length > 240) this.bakes.shift();
    return mesh;
  }

  retryNow() {
    for (const entry of this.entries) if (entry.retry !== undefined) entry.retry = 0;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const entry of this.entries) entry.loading?.abort();
    this.entries.length = 0;
    this.batches.clear();
    this.joined = undefined;
  }

  private async load(entry: Entry) {
    const request = new AbortController();
    entry.loading = request;
    this.reading++;
    const since = performance.now();
    const timeout = setTimeout(() => request.abort(new Error('Tile request timed out')), TILE_TIMEOUT);
    let onAbort: () => void = () => {};
    try {
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(request.signal.reason);
        request.signal.addEventListener('abort', onAbort, { once: true });
      });
      const tile = await Promise.race([aborted, this.source.get(entry.address, request.signal)]);
      request.signal.throwIfAborted();
      if (!entry.bounds) {
        const [w, n, e, s] = entry.ground;
        entry.bounds = boundsOf([[w, n], [e, s], ...tile.buildings.flatMap(({ rings }) => rings[0].map((p) => toWorld(tile, p)))]);
      }
      if (entry.warm) entry.tile = tile;
      entry.retry = undefined;
      this.loads.push(performance.now() - since);
      if (this.loads.length > 240) this.loads.shift();
    } catch (error) {
      if (!this.disposed) {
        this.lastFailure = String(error);
        entry.retry = performance.now() + RETRY_DELAY;
      }
    } finally {
      clearTimeout(timeout);
      request.signal.removeEventListener('abort', onAbort);
      entry.loading = undefined;
      this.reading--;
    }
  }

  memory() {
    const active = this.entries.filter((entry) => entry.tile).length;
    const bytesOf = (model?: Model) => model ? model.vertices.byteLength + model.indices.byteLength : 0;
    const bytesOfMesh = (mesh?: TileMesh) => mesh ?
      [...mesh.streets, ...mesh.fixtures, ...mesh.buildings].reduce((bytes, cell) => bytes + bytesOf(cell.model),
        bytesOf(mesh.opera?.model)) : 0;
    const batchBytes = [...this.batches.values()].reduce((sum, batch) => sum + bytesOf(batch.model), bytesOf(this.joined?.model));
    const meshBytes = this.entries.reduce((sum, entry) => sum + bytesOfMesh(entry.base) + bytesOfMesh(entry.detail), batchBytes);
    return { active, meshBytes };
  }
}
