import type { Model } from '../engine';
import type { Theme } from '../theme';
import { contains, PILOT_BOX, PILOT_ZOOM, type Address, type Bounds, type Point } from './grid';
import { boundsOf, distance, expand } from './plan';
import { cellsOf, joinModels, tileModel, type Cell } from './model';
import type { Detail } from './streets';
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
  high: { reach: 365, detail: 2, near: 115, budget: 60_000, fog: 275 },
  medium: { reach: 335, detail: 1, near: 75, budget: 40_000, fog: 165 },
  low: { reach: 310, detail: 1, near: 36, budget: 25_000, fog: 155 },
} as const;
const PRELOAD = 84;
const SIDE_WARM = 155;
export const MAX_CALLS = 15;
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
  loading?: true;
  retry?: number;
}

interface TileMesh {
  streets: Cell[];
  fixtures: Cell[];
  buildings: Cell[];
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
  get(address: Address): Promise<string>;
}

/** Keep the small bodies once loaded, including after meshes or a connection are dropped. */
export class PlainTileSource implements TileSource {
  private readonly bodies = new Map<string, string>();
  constructor(private readonly base: URL, private readonly request: typeof fetch = (input, init) => fetch(input, init)) {}

  async get(address: Address): Promise<string> {
    const url = new URL(tileKey(address) + '.json', this.base);
    const key = url.href;
    const known = this.bodies.get(key);
    if (known !== undefined) return known;
    const response = await this.request(url);
    if (!response.ok) throw new Error('Tile ' + tileKey(address) + ' returned HTTP ' + response.status);
    const json = await response.text();
    readTile(JSON.parse(json), address);
    this.bodies.set(key, json);
    return json;
  }
}

export class TileStream {
  private readonly entries: Entry[];
  private reading = 0;
  private focus?: Point;
  private joined?: { parts: Model[]; model: Model };
  private readonly batches = new Map<string, { parts: Model[]; model: Model }>();
  private lastFailure = '';
  readonly loads: number[] = [];
  readonly bakes: number[] = [];
  constructor(private readonly source: TileSource, addresses = pilotAddresses, private readonly lapStreets?: ReadonlySet<string>) {
    this.entries = addresses.map((address) => ({
      address, key: tileKey(address), ground: worldBounds(address), distance: Infinity, visible: false, warm: false,
    }));
  }

  update(eye: Eye, quality: Quality, theme: Theme, extras = NO_EXTRAS, kart?: Point) {
    const { reach, near, detail, budget } = VIEWS[quality];
    const point: Point = kart ?? [eye.x, eye.z];
    if (!this.focus || distance(this.focus, point) >= 24) this.focus = point;
    const focus = this.focus;
    const ahead = { ...eye, wide: eye.wide + 0.58 };
    for (const entry of this.entries) {
      const bounds = entry.bounds ?? entry.ground;
      const view = visibility(bounds, eye);
      const approach = visibility(entry.bounds ?? expand(entry.ground, UNKNOWN_OVERHANG), ahead);
      entry.distance = view.distance;
      entry.visible = view.visible && view.distance < reach;
      entry.warm = entry.visible || view.distance < SIDE_WARM || (approach.visible && approach.distance < reach + PRELOAD);
      if (approach.distance > reach + PRELOAD * 2) {
        entry.tile = undefined;
        entry.base = undefined;
      }
      if (entry.distance > near + 65) entry.detail = undefined;
    }
    const wanted = this.entries.filter((entry) => entry.warm).sort((a, b) => a.distance - b.distance);
    const visible = wanted.filter(({ visible }) => visible);
    const underKart = kart && visible.find(({ ground }) => contains(kart, ground));
    const priority = [...(underKart ? [underKart] : []), ...visible.filter((entry) => entry !== underKart), ...wanted.filter(({ visible }) => !visible)];
    for (const entry of priority) {
      if (this.reading >= 2) break;
      if (!entry.tile && !entry.loading && (entry.retry ?? 0) <= performance.now()) this.load(entry);
    }

    const current = (entry: Entry) => entry.detail?.theme === theme.id && entry.detail.level === detail &&
      distance(entry.detail.focus, focus) < 1;
    const richer = priority.find((entry) => entry.tile && entry.distance < near && !current(entry));
    const fresh = (entry: Entry) => !!entry.base && entry.baseTheme === theme.id;
    const missing = priority.find((entry) => entry.tile && !fresh(entry));
    if (richer && richer === underKart && fresh(richer)) {
      richer.detail = { theme: theme.id, level: detail, focus, ...this.bake(richer.tile!, theme, detail, focus) };
    } else if (missing) {
      missing.base = this.bake(missing.tile!, theme, 0);
      missing.baseTheme = theme.id;
    } else if (richer) {
      richer.detail = { theme: theme.id, level: detail, focus, ...this.bake(richer.tile!, theme, detail, focus) };
    }

    const partsOf = (cells: readonly Cell[]) => cells.filter(({ bounds }) => {
      const view = visibility(bounds, eye);
      return view.visible && view.distance < reach;
    });
    const count = (parts: readonly Cell[]) => parts.reduce((sum, { model }) => sum + model.indices.length / 3, 0);
    const usable = (entry: Entry) => entry.detail && entry.detail.theme === entry.baseTheme &&
      entry.detail.level <= detail && entry.distance <= near + 35 ? entry.detail : undefined;
    const protectedDetail = underKart && usable(underKart);
    const streetParts = (mesh: TileMesh) => [...partsOf(mesh.streets), ...partsOf(mesh.fixtures)];
    const protectedCells = protectedDetail ? new Set([...partsOf(protectedDetail.streets), ...partsOf(protectedDetail.fixtures)
      .filter(({ bounds }) => contains(point, expand(bounds, near)))]) : new Set<Cell>();
    const chosen = visible.flatMap((entry) => {
      if (!entry.base) return [];
      const protectedStreet = entry === underKart && protectedDetail;
      return [{ entry, parts: [...streetParts(protectedStreet || entry.base), ...partsOf(entry.base.buildings)] }];
    });
    let triangles = GROUND_AND_SKY.triangles + extras.triangles + chosen.reduce((sum, { parts }) => sum + count(parts), 0);
    for (const choice of chosen) {
      const { entry } = choice;
      const refined = usable(entry);
      if (!refined) continue;
      const parts = [...streetParts(refined), ...partsOf(refined.buildings)];
      const extra = count(parts) - count(choice.parts);
      if (!parts.length || triangles + extra > budget) continue;
      choice.parts = parts;
      triangles += extra;
    }
    // A wide view can reach the cap on base meshes alone. Drop the farthest
    // cells first, even when the optional race overlays have filled the reserve.
    if (triangles > budget) {
      const farthest = chosen.flatMap((choice) => choice.parts.filter((cell) => !protectedCells.has(cell)).map((cell) =>
        ({ choice, cell, distance: visibility(cell.bounds, eye).distance }))).sort((a, b) => b.distance - a.distance);
      for (const { choice, cell } of farthest) {
        choice.parts = choice.parts.filter((part) => part !== cell);
        triangles -= cell.model.indices.length / 3;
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
    return {
      models,
      nearStreet: protectedCells.size > 0 && chosen.some(({ entry, parts }) =>
        entry === underKart && parts.filter((cell) => protectedCells.has(cell)).length === protectedCells.size) ?
        underKart?.key : undefined,
      visible: visible.length,
      missing: visible.filter(({ base }) => !base).length,
      ready: priority.every((entry) => !!entry.bounds) &&
        visible.every((entry) => entry.base && entry.baseTheme === theme.id && (entry.distance >= near || current(entry))),
      loading: this.reading,
      failures: wanted.filter(({ retry }) => retry !== undefined).length,
      lastFailure: this.lastFailure,
    };
  }

  private bake(tile: Tile, theme: Theme, detail: Detail, focus?: Point) {
    const start = performance.now();
    const models = tileModel(tile, theme, detail, focus, this.lapStreets);
    const mesh: TileMesh = { streets: cellsOf(models.streets), fixtures: cellsOf(models.fixtures), buildings: cellsOf(models.buildings) };
    this.bakes.push(performance.now() - start);
    if (this.bakes.length > 240) this.bakes.shift();
    return mesh;
  }

  private load(entry: Entry) {
    this.reading++;
    entry.loading = true;
    const since = performance.now();
    void this.source.get(entry.address).then((body) => {
      const tile = readTile(JSON.parse(body), entry.address);
      if (!entry.bounds) {
        const [w, n, e, s] = entry.ground;
        entry.bounds = boundsOf([[w, n], [e, s], ...tile.buildings.flatMap(({ rings }) => rings[0].map((p) => toWorld(tile, p)))]);
      }
      if (entry.warm) entry.tile = tile;
      entry.retry = undefined;
      this.loads.push(performance.now() - since);
      if (this.loads.length > 240) this.loads.shift();
    }).catch((error: unknown) => {
      this.lastFailure = String(error);
      entry.retry = performance.now() + 2500;
    }).finally(() => {
      entry.loading = undefined;
      this.reading--;
    });
  }

  memory() {
    const active = this.entries.filter((entry) => entry.tile).length;
    const bytesOf = (model?: Model) => model ? model.vertices.byteLength + model.indices.byteLength : 0;
    const bytesOfMesh = (mesh?: TileMesh) => mesh ?
      [...mesh.streets, ...mesh.fixtures, ...mesh.buildings].reduce((bytes, cell) => bytes + bytesOf(cell.model), 0) : 0;
    const batchBytes = [...this.batches.values()].reduce((sum, batch) => sum + bytesOf(batch.model), bytesOf(this.joined?.model));
    const meshBytes = this.entries.reduce((sum, entry) => sum + bytesOfMesh(entry.base) + bytesOfMesh(entry.detail), batchBytes);
    return { active, meshBytes };
  }
}
