import type { Bounds, Point } from './grid';
import { Mason } from '../mason';
import { MODEL_FLOATS } from '../engine';
import { boundsOf } from './plan';
import type { Theme } from '../theme';
import { drawBuildings, drawGreen, drawSkylineBuilding } from './buildings';
import { drawGrandBarriers, type BarrierPanel } from './grandBarriers';
import { drawLanterns, drawStreets, drawStreetTrees, type Detail, type StreetSegment } from './streets';
import { drawStreetLife } from './streetLife';
import { toWorld, worldBounds, type Tile } from './tile';

export function streetModel(tile: Tile, streets: readonly StreetSegment[], theme: Theme, detail: Detail, barriers?: readonly BarrierPanel[]) {
  const m = new Mason();
  drawStreets(m, tile, theme, detail, streets);
  if (barriers) drawGrandBarriers(m, theme, worldBounds(tile.xyz), barriers);
  return m.model();
}

export function frontageModels(tile: Tile, streets: readonly StreetSegment[], theme: Theme, detail: Detail, focus?: Point) {
  const fixtures = new Mason(), blocks = new Mason();
  const lamps = drawLanterns(fixtures, tile, theme, detail, streets, focus);
  const trees = drawStreetTrees(fixtures, tile, theme, detail, streets);
  drawStreetLife(fixtures, tile, theme, detail, streets, [...lamps, ...trees], focus);
  drawBuildings(blocks, fixtures, tile, streets, theme, detail, focus);
  drawGreen(fixtures, tile, theme, detail, streets);
  return { fixtures: fixtures.model(), buildings: blocks.model() };
}

export function skylineCells(tile: Tile, theme: Theme): Cell[] {
  return tile.buildings.flatMap((building) => {
    const ring = building.rings[0].map((p) => toWorld(tile, p));
    const m = new Mason();
    drawSkylineBuilding(m, building, ring, theme);
    const model = m.model();
    // Keep each building whole when its cell is culled or exceeds the budget.
    return model.indices.length ? [{ bounds: boundsOf(ring), model }] : [];
  });
}

/** Keep every visible tile in the submission when the view spans more than one batch per tile. */
export function joinModels(models: readonly ReturnType<Mason['model']>[]) {
  const vertices = new Float32Array(models.reduce((sum, model) => sum + model.vertices.length, 0));
  const indices = new Uint32Array(models.reduce((sum, model) => sum + model.indices.length, 0));
  let vertex = 0, index = 0;
  for (const model of models) {
    new Uint8Array(vertices.buffer, vertex * 4, model.vertices.byteLength).set(new Uint8Array(model.vertices.buffer));
    for (const value of model.indices) indices[index++] = value + vertex / MODEL_FLOATS;
    vertex += model.vertices.length;
  }
  return { vertices, indices };
}

export interface Cell {
  bounds: Bounds;
  model: ReturnType<Mason['model']>;
}

/** Group complete triangles by position. Bounds include the whole face, so a
 * roof or road face spanning a cell boundary cannot be clipped by that boundary. */
export function cellsOf({ vertices, indices }: ReturnType<Mason['model']>): Cell[] {
  const cells = new Map<string, number[]>();
  const x = (i: number) => vertices[i * MODEL_FLOATS];
  const z = (i: number) => vertices[i * MODEL_FLOATS + 2];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    const key = Math.floor((x(a) + x(b) + x(c)) / 144) + '/' + Math.floor((z(a) + z(b) + z(c)) / 144);
    const members = cells.get(key);
    if (members) members.push(a, b, c);
    else cells.set(key, [a, b, c]);
  }
  const packed = new Uint8Array(vertices.buffer);
  return [...cells.values()].map((members) => {
    const unique = [...new Set(members)];
    const index = new Map(unique.map((id, i) => [id, i]));
    const bytes = new Uint8Array(unique.length * MODEL_FLOATS * 4);
    unique.forEach((id, i) => {
      const size = MODEL_FLOATS * 4;
      bytes.set(packed.subarray(id * size, (id + 1) * size), i * size);
    });
    return {
      bounds: boundsOf(unique.map((id) => [x(id), z(id)])),
      model: { vertices: new Float32Array(bytes.buffer), indices: Uint32Array.from(members, (id) => index.get(id)!) },
    };
  });
}
