import type { Bounds, Point } from './grid';
import { Mason } from '../mason';
import { MODEL_FLOATS, type Material } from '../engine';
import { boundsOf } from './plan';
import type { Theme } from '../theme';
import { drawBuildings, drawGreen } from './buildings';
import { drawGrandBarriers, type BarrierPanel } from './grandBarriers';
import { drawLanterns, drawStreets, drawStreetTrees, type Detail, type StreetSegment } from './streets';
import { drawStreetLife } from './streetLife';
import { worldBounds, type Tile } from './tile';

export const STREET_FIXTURE_SEED = 768;
export const STREET_FIXTURE_REACH = 96;

class StreetFixtures extends Mason {
  override use(material: Material, glow = 0) {
    super.use(material, glow, STREET_FIXTURE_SEED);
  }
}

export function streetModel(tile: Tile, streets: readonly StreetSegment[], theme: Theme, detail: Detail, barriers?: readonly BarrierPanel[]) {
  const m = new Mason();
  drawStreets(m, tile, theme, detail, streets);
  if (barriers) drawGrandBarriers(m, theme, worldBounds(tile.xyz), barriers);
  return m.model();
}

export function frontageModels(tile: Tile, streets: readonly StreetSegment[], theme: Theme, detail: Detail, focus?: Point) {
  const fixtures = new StreetFixtures(), blocks = new Mason(), opera = new Mason();
  const lamps = drawLanterns(fixtures, tile, theme, detail, streets, focus);
  const trees = drawStreetTrees(fixtures, tile, theme, detail, streets);
  drawStreetLife(fixtures, tile, theme, detail, streets, [...lamps, ...trees], focus);
  drawBuildings(blocks, tile, streets, theme, detail, focus, opera);
  drawGreen(fixtures, tile, theme, detail, streets);
  return { fixtures: fixtures.model(), buildings: blocks.model(), opera: opera.model() };
}

/** Keep every visible tile in the submission when the view spans more than one batch per tile. */
export function joinModels(models: readonly ReturnType<Mason['model']>[]) {
  const vertices = new Float32Array(models.reduce((sum, model) => sum + model.vertices.length, 0));
  const indices = new Uint32Array(models.reduce((sum, model) => sum + model.indices.length, 0));
  let vertex = 0, index = 0;
  for (const model of models) {
    new Uint8Array(vertices.buffer, vertex * 4, model.vertices.byteLength).set(new Uint8Array(model.vertices.buffer, model.vertices.byteOffset, model.vertices.byteLength));
    for (const value of model.indices) indices[index++] = value + vertex / MODEL_FLOATS;
    vertex += model.vertices.length;
  }
  return { vertices, indices };
}

export interface Cell {
  bounds: Bounds;
  model: ReturnType<Mason['model']>;
}

export function wholeCell(model: ReturnType<Mason['model']>): Cell | undefined {
  if (!model.indices.length) return;
  const outline: Point[] = [];
  for (let i = 0; i < model.vertices.length; i += MODEL_FLOATS) {
    outline.push([model.vertices[i], model.vertices[i + 2]]);
  }
  return { model, bounds: boundsOf(outline) };
}

/** Group complete triangles by position. Bounds include the whole face, so a
 * roof or road face spanning a cell boundary cannot be clipped by that boundary. */
export function cellsOf({ vertices, indices }: ReturnType<Mason['model']>, size = 48): Cell[] {
  const span = 3 * size;
  const cells = new Map<string, number[]>();
  const x = (i: number) => vertices[i * MODEL_FLOATS];
  const z = (i: number) => vertices[i * MODEL_FLOATS + 2];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    const key = Math.floor((x(a) + x(b) + x(c)) / span) + '/' + Math.floor((z(a) + z(b) + z(c)) / span);
    const members = cells.get(key);
    if (members) members.push(a, b, c);
    else cells.set(key, [a, b, c]);
  }
  const packed = new Uint8Array(vertices.buffer, vertices.byteOffset, vertices.byteLength);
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
