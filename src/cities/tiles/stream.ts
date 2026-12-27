import type { Model } from '../engine';
import { SHARE } from '../city';
import type { Theme } from '../theme';
import { PILOT_BOX, PILOT_ZOOM, type Address, type Bounds, type Point } from './grid';
import { tileModel } from './model';
import type { Detail } from './streets';
import { readTile, tileKey, worldBounds, type Tile } from './tile';

export type Quality = 'high' | 'medium' | 'low';
export interface Eye {
  readonly x: number;
  readonly z: number;
  readonly lookX: number;
  readonly lookZ: number;
  readonly wide: number;
}

const VIEWS = {
  high: { reach: 410, detail: 2, near: 112 },
  medium: { reach: 325, detail: 1, near: 86 },
  low: { reach: 210, detail: 1, near: 32 },
} as const;
const PRELOAD = 72;
const MAX_CALLS = 23; // City allotment of 25, leaving ground and line-overlay calls.
const BAND = 34;

export const pilotAddresses: Address[] = [];
for (let x = PILOT_BOX[0]; x < PILOT_BOX[2]; x++) {
  for (let z = PILOT_BOX[1]; z < PILOT_BOX[3]; z++) pilotAddresses.push([PILOT_ZOOM, x, z]);
}

interface Entry {
  readonly address: Address;
  readonly key: string;
  readonly bounds: Bounds;
  distance: number;
  visible: boolean;
  warm: boolean;
  tile?: Tile;
  base?: Model;
  baseTheme?: string;
  detail?: { model: Model; key: string };
  loading?: true;
  retry?: number;
}

function visibility(bounds: Bounds, eye: Eye) {
  const [w, n, e, s] = bounds;
  const distance = Math.hypot(Math.max(w - eye.x, eye.x - e, 0), Math.max(n - eye.z, eye.z - s, 0));
  if (distance < 29) return { distance, visible: true };

  // Expand the ground bounds for buildings which extend from their owner tile
  // and the screen-space effect of tall roofs near the edge of the view.
  const xs = [w - eye.x - 22, e - eye.x + 22];
  const zs = [n - eye.z - 22, s - eye.z + 22];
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
  private lastFailure = '';
  readonly loads: number[] = [];
  readonly bakes: number[] = [];
  constructor(private readonly source: TileSource, addresses = pilotAddresses) {
    this.entries = addresses.map((address) => ({
      address, key: tileKey(address), bounds: worldBounds(address), distance: Infinity, visible: false, warm: false,
    }));
  }

  update(eye: Eye, quality: Quality, theme: Theme, overlayTriangles = 0) {
    const { reach, near, detail } = VIEWS[quality];
    const focus: Point = [Math.floor(eye.x / BAND) * BAND + BAND / 2, Math.floor(eye.z / BAND) * BAND + BAND / 2];
    const focusKey = `${theme.id}:${detail}:${focus.join(',')}`;

    for (const entry of this.entries) {
      const { distance, visible } = visibility(entry.bounds, eye);
      entry.distance = distance;
      entry.visible = visible && distance <= reach;
      entry.warm = entry.visible || distance <= PRELOAD;
      if (distance > reach + PRELOAD) {
        entry.tile = undefined;
        entry.base = undefined;
        entry.detail = undefined;
      }
      if (distance > near + 30) entry.detail = undefined;
    }
    const wanted = this.entries.filter((entry) => entry.warm).sort((a, b) => Number(b.visible) - Number(a.visible) || a.distance - b.distance);
    for (const entry of wanted) {
      if (this.reading >= 2) break;
      if (!entry.tile && !entry.loading && (entry.retry ?? 0) <= performance.now()) this.load(entry);
    }

    // At most one model is built per frame. Ground and masses arrive before ornaments.
    const missing = wanted.find((entry) => entry.tile && (!entry.base || entry.baseTheme !== theme.id) && (entry.visible || entry.distance < 40));
    const richer = wanted.find((entry) => entry.base && entry.distance < near && entry.detail?.key !== focusKey);
    if (missing) {
      missing.base = this.bake(missing.tile!, theme, 0);
      missing.baseTheme = theme.id;
      missing.detail = undefined;
    }
    else if (richer) richer.detail = { key: focusKey, model: this.bake(richer.tile!, theme, detail, focus) };

    const visible = wanted.filter((entry) => entry.visible);
    const chosen = visible.flatMap((entry) => entry.base ? [{ entry, model: entry.base }] : []);
    const budget = SHARE[quality] - overlayTriangles - 44;
    let triangles = chosen.reduce((total, { model }) => total + model.indices.length / 3, 0);
    // Omit the farthest complete models first if the base scenery alone fills the budget.
    while (chosen.length > MAX_CALLS || triangles > budget) {
      const removed = chosen.pop();
      if (!removed) break;
      triangles -= removed.model.indices.length / 3;
    }
    for (const choice of chosen) {
      const { entry } = choice;
      const refined = entry.detail?.model;
      if (!refined) continue;
      const extra = (refined.indices.length - choice.model.indices.length) / 3;
      if (triangles + extra > budget) continue;
      choice.model = refined;
      triangles += extra;
    }
    return {
      models: chosen.map(({ entry, model }) => ({ key: entry.key, model })),
      visible: visible.length,
      ready: visible.every((entry) => entry.base && entry.baseTheme === theme.id && (entry.distance >= near || entry.detail?.key === focusKey)),
      loading: this.reading,
      failures: wanted.filter(({ retry }) => retry !== undefined).length,
      lastFailure: this.lastFailure,
    };
  }

  private bake(tile: Tile, theme: Theme, detail: Detail, focus?: Point) {
    const start = performance.now();
    const model = tileModel(tile, theme, detail, focus);
    this.bakes.push(performance.now() - start);
    if (this.bakes.length > 240) this.bakes.shift();
    return model;
  }

  private load(entry: Entry) {
    this.reading++;
    entry.loading = true;
    const since = performance.now();
    void this.source.get(entry.address).then((body) => {
      const tile = readTile(JSON.parse(body), entry.address);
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
    const meshBytes = this.entries.reduce((sum, entry) => sum + bytesOf(entry.base) + bytesOf(entry.detail?.model), 0);
    return { active, meshBytes };
  }
}
