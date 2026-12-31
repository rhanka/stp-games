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
}

const downloads = new Map<string, ReturnType<typeof modelTiers>>();
const fitted = new WeakMap<Model, BoatMesh>();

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
  return { day, night: { ...model, vertices: nightVertices }, sides: waterline(day) };
}

export function boatMesh(look: BoatLook, kind: Vessel): BoatMesh | undefined {
  if (!globalThis.location || globalThis.navigator?.onLine === false) return;
  const fleet = look.child ? 'petit' : 'plaisance';
  const folder = './boat-models/v1/' + (look.child ? 'petit-port/' : 'port-de-plaisance/');
  const mesh = folder + names[fleet][kind] + '-low.car';
  let download = downloads.get(mesh);
  if (!download) {
    download = modelTiers(() => ({ mesh, atlas: folder + 'atlas.png' }));
    downloads.set(mesh, download);
  }
  download.want(0);
  const model = download.best(0)?.[0].model;
  if (!model?.indices.length || !model.atlas) return;
  let result = fitted.get(model);
  if (!result) {
    result = fit(model, kind === 'hero', look.child);
    fitted.set(model, result);
  }
  return result;
}

const prebuilt = () => {};

export function drawBoatMesh(r: Renderer3D, key: string, mesh: BoatMesh) {
  const model = r.theme.dark ? mesh.night : mesh.day;
  r.material('satin');
  r.still(key, () => model, prebuilt, model);
}
