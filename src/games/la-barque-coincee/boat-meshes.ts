import { half } from '../../gl3d/bake';
import { materialIndex } from '../../gl3d/materials';
import { MODEL_FLOATS, type Model } from '../../gl3d/scene';
import type { Renderer3D } from '../../gl3d/types';
import { modelTiers } from '../../gl3d/wcr1/models';
import type { BoatLook, Vessel } from './boat-looks';

const names = {
  petit: {
    hero: 'barque-enfant', skiff: 'remorqueur', dinghy: 'deriveur-raye',
    punt: 'plate', launch: 'coquillier', rib: 'pedalo',
    barge: 'gabare', trawler: 'maison-flottante', cruiser_sail: 'bac-pieton', river_cruiser: 'bateau-a-roues',
  },
  plaisance: {
    hero: 'barque-adulte', skiff: 'kayak-de-mer', dinghy: 'open-console',
    punt: 'annexe-pliante', launch: 'canot-acajou', rib: 'semi-rigide',
    barge: 'canot-sauvetage', trawler: 'chalutier', cruiser_sail: 'voilier-croisiere', river_cruiser: 'vedette-express',
  },
} as const satisfies Record<string, Record<Vessel, string>>;

export type HullEdge = readonly (readonly [along: number, side: number])[];

const scale = 0.94;
const height = 0.65;
const glass = half(materialIndex('glass'));

interface BoatMesh {
  day: Model;
  night: Model;
  sides: readonly [HullEdge, HullEdge];
  bakeDay: () => Model;
  bakeNight: () => Model;
}

interface BoatDownload {
  tiers: ReturnType<typeof modelTiers>;
  ready?: BoatMesh;
  retryAt: number;
}

const fleets = [new Map<Vessel, BoatDownload>(), new Map<Vessel, BoatDownload>()];

/** Sample each side of the mesh's intersection with the water plane, in board coordinates. */
function waterline({ vertices, indices }: Model): BoatMesh['sides'] {
  const edges: (readonly [number, number])[][] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const points: (readonly [number, number])[] = [];
    for (let j = 0; j < 3; j++) {
      const a = indices[i + j] * MODEL_FLOATS;
      const b = indices[i + (j + 1) % 3] * MODEL_FLOATS;
      const y = vertices[a + 1], v = vertices[b + 1];
      if (y === 0) points.push([vertices[a], vertices[a + 2]]);
      if ((y < 0 && v > 0) || (y > 0 && v < 0)) {
        const t = y / (y - v);
        points.push([vertices[a] + (vertices[b] - vertices[a]) * t,
          vertices[a + 2] + (vertices[b + 2] - vertices[a + 2]) * t]);
      }
    }
    if (points.length >= 2) edges.push(points);
  }

  let stern = Infinity, bow = -Infinity;
  for (const edge of edges) for (const [x] of edge) {
    stern = Math.min(stern, x);
    bow = Math.max(bow, x);
  }
  if (stern >= bow) return [[], []];
  const port: [number, number][] = [], starboard: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const x = i === 8 ? bow : stern + (bow - stern) * i / 8;
    let left = Infinity, right = -Infinity;
    for (const edge of edges) for (let j = 0; j < edge.length; j++) {
      const [a, u] = edge[j], [b, v] = edge[(j + 1) % edge.length];
      if (x < Math.min(a, b) || x > Math.max(a, b)) continue;
      const side = a === b ? u : u + (v - u) * (x - a) / (b - a);
      left = Math.min(left, side);
      right = Math.max(right, side);
    }
    if (Number.isFinite(left)) {
      port.push([x, left]);
      starboard.push([x, right]);
    }
  }
  return [port, starboard];
}

function fit(model: Model, hero: boolean, child: boolean): BoatMesh {
  const vertices = model.vertices.slice();
  const normals = new Int8Array(vertices.buffer);
  // Put the bow on +X, in the same local frame as the drawn boats and water.
  for (let v = 0; v < vertices.length; v += MODEL_FLOATS) {
    const x = vertices[v], z = vertices[v + 2];
    vertices[v] = -z * scale;
    vertices[v + 1] *= height;
    vertices[v + 2] = x * scale;
    for (const offset of [12, 16]) {
      const p = v * 4 + offset;
      const x = -normals[p + 2] / scale, y = normals[p + 1] / height, z = normals[p] / scale;
      const unit = 127 / (Math.hypot(x, y, z) || 127);
      normals[p] = Math.round(x * unit);
      normals[p + 1] = Math.round(y * unit);
      normals[p + 2] = Math.round(z * unit);
    }
  }
  const day = { ...model, vertices };
  const nightVertices = vertices.slice();
  const colors = new Uint8Array(nightVertices.buffer);
  const materials = new Uint16Array(nightVertices.buffer);
  for (let v = 0; v < vertices.length; v += MODEL_FLOATS) {
    const at = v * 2;
    if (child && materials[at + 12] === glass) {
      colors.set([255, 193, 101], v * 4 + 20);
      materials[at + 14] = half(0.38);
      materials[at + 19] = 0;
    } else if (hero) {
      materials[at + 14] = half(0.82);
    } else {
      const tint = child ? 191 : 219;
      colors.set([tint, tint, tint], v * 4 + 20);
    }
  }
  const night = { ...model, vertices: nightVertices };
  return { day, night, sides: waterline(day), bakeDay: () => day, bakeNight: () => night };
}

export function boatMesh(look: BoatLook, kind: Vessel): BoatMesh | undefined {
  const fleet = fleets[+look.child];
  let download = fleet.get(kind);
  if (download?.ready) return download.ready;
  const model = download?.tiers.best(0, true)?.[0].model;
  if (model?.indices.length && model.atlas && download) return download.ready = fit(model, kind === 'hero', look.child);
  if (globalThis.location === undefined || globalThis.navigator?.onLine === false) return;
  if (!download) {
    const folder = './boat-models/v1/' + (look.child ? 'petit-port/' : 'port-de-plaisance/');
    const name = names[look.child ? 'petit' : 'plaisance'][kind];
    const files = { mesh: folder + name + '-low.car', atlas: folder + 'atlas.png' };
    download = { tiers: modelTiers(() => files), retryAt: 0 };
    fleet.set(kind, download);
  }
  const now = performance.now();
  if (!download.tiers.pending(0) && now >= download.retryAt) {
    download.retryAt = now + 1000;
    download.tiers.want(0);
  }
  return undefined;
}

const prebuilt = () => {};

export function drawBoatMesh(r: Renderer3D, key: string, mesh: BoatMesh) {
  const dark = r.theme.dark;
  r.material('satin');
  r.still(key, dark ? mesh.bakeNight : mesh.bakeDay, prebuilt, dark ? mesh.night : mesh.day);
}
