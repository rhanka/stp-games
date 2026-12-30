import type { Color, Theme } from '../gl/types';
import { buildGeometry, type Geometry, type Range, type Shape, SHAPES } from './geometry';
import { DEFAULT_MATERIAL, type Material, materialIndex } from './materials';
import type { ImageChoice, Level, Memory } from './quality';
import type { Mesh } from './shapes';
import type { Area, Camera, Renderer3D, SceneLook } from './types';

/**
 * Floats of one instance: the three rows of its 3 x 4 matrix, its size and corner radius, its colour, then its material, the seed
 * of its grain, its glow and one spare.
 * The matrix places the shape without its size, so that the shader can keep corners round and normals right.
 */
export const INSTANCE_FLOATS = 24;
const FIRST_CAPACITY = 64;
const MAX_DEPTH = 16;
const SHADOW_STRENGTH = 0.26;
const ROWS = 12; // floats of a 3 x 4 matrix, row by row
const OWN = 3; // material, seed and glow of a group

/** Cut on the edges of a box, in metres. A box thinner than `SHARP` is a detail: the cut would not be seen. */
const BEVEL = 0.03;
const SHARP = 0.1;
/** From this width and depth on, a box is a piece of ground: a cut would draw a line between two of them. */
const GROUND = 9;

/** Triangles with their own colours and materials, as `bake` of bake.ts writes them. */
export type Model = Pick<Geometry, 'vertices' | 'indices'> & { atlas?: ImageBitmap };
export type Bake = (batches: readonly Batch[]) => Model;
/**
 * One vertex of a model, 40 bytes: its position, as 3 floats; then, as 4 signed bytes each, its normal and the normal of its shape before
 * any group; its colour, as 4 bytes; then, as 4 half floats each, its material, seed and glow, and its place in its shape.
 */
export const MODEL_FLOATS = 10;

/** Instances of one shape, drawn by one call for each eye. */
export interface Batch {
  readonly shape: Shape | 'mesh' | 'still';
  /** Of the shape `mesh` only. */
  readonly mesh?: Mesh;
  /** Of the shape `still` only, with the state that it shows. */
  readonly model?: Model;
  readonly state?: unknown;
  readonly translucent: boolean;
  /** A model shown outside any group: the scenery, whose shadows are kept while those of the others are drawn again. */
  fixed?: boolean;
  data: Float32Array;
  count: number;
}

export interface SceneInit {
  view: { width: number; height: number };
  theme: Theme;
  reducedMotion: boolean;
  /** The quality of a round that goes on in a new view: this one starts no higher. Default: `high`. */
  level?: Level;
  /** What the player has chosen for the pictures. Default: `auto`. */
  image?: ImageChoice;
  /** The current round's options, for renderers with game-specific settings. */
  options?: Readonly<Record<string, string>>;
  /** Of the game: a renderer may keep what it has learnt for each one. */
  name?: string;
  /** Where to keep it. Default: nowhere. */
  memory?: Memory;
}

/** What one frame costs, without the shadow maps. The budget is 40 draw calls and 60,000 triangles, 100,000 at most. */
export interface SceneStats {
  drawCalls: number;
  triangles: number;
  instances: number;
}

let shared: Geometry | null = null;
/** Built on first use: 2D games never pay for it. */
export const sharedGeometry = (): Geometry => (shared ??= buildGeometry());

const createBatch = (shape: Batch['shape'], translucent: boolean, more?: Pick<Batch, 'mesh' | 'model' | 'state'>): Batch =>
  ({ ...more, shape, translucent, data: new Float32Array((more ? 1 : FIRST_CAPACITY) * INSTANCE_FLOATS), count: 0 });

/** The triangles of a batch: a part of `indices`. */
export function trianglesOf({ shape, mesh, model }: Batch): Model & Range {
  const own = mesh ?? model;
  if (own) return { vertices: own.vertices, indices: own.indices, first: 0, count: own.indices.length };
  const { vertices, indices, ranges } = sharedGeometry();
  return { vertices, indices, ...ranges[shape as Shape] };
}

const createBatches = (shapes: readonly Shape[], translucent: boolean) =>
  Object.fromEntries(shapes.map((shape): [Shape, Batch] => [
    shape, createBatch(shape, translucent),
  ])) as Record<Shape, Batch>;

const OPAQUE: Color = [1, 1, 1, 1];
const SOLIDS = SHAPES.filter((shape) => shape !== 'shadow');

/** Turns the calls of a game into instance data, with no WebGL: the renderer uploads it, the tests read it. */
export class Scene implements Renderer3D {
  width: number;
  height: number;
  free: Area;
  theme: Theme;
  reducedMotion: boolean;
  level: Level;

  /** Null until `begin`. */
  camera: Camera | null = null;
  look: SceneLook | undefined;
  /** In drawing order: opaque shapes, shadows, translucent shapes. A mesh gets its own the first time it is drawn. */
  readonly batches: Batch[];
  /** Models that a new state has replaced, and everything of another `look.set`: the renderer frees them. */
  readonly dropped: Batch[] = [];
  /** Open groups. */
  depth = 0;

  #solids = createBatches(SOLIDS, false);
  #glass = createBatches(SOLIDS, true);
  #shadows = createBatches(['shadow'], true).shadow;
  #meshes = [new Map<Mesh, Batch>(), new Map<Mesh, Batch>()] as const;
  #stills = new Map<string, Batch>();
  #set: string | undefined;
  #shadowColor: [number, number, number, number] = [0, 0, 0, 0];
  #stack = new Float64Array((MAX_DEPTH + 1) * ROWS);
  #own = new Float64Array((MAX_DEPTH + 1) * OWN);

  constructor({ view, theme, reducedMotion, level = 'high' }: SceneInit) {
    this.width = view.width;
    this.height = view.height;
    this.free = { x: 0, y: 0, width: view.width, height: view.height };
    this.theme = theme;
    this.reducedMotion = reducedMotion;
    this.level = level;
    this.batches = [...Object.values(this.#solids), this.#shadows, ...Object.values(this.#glass)];
    this.reset();
  }

  declare settled?: boolean;
  declare busy?: boolean;

  /** Forgets the last frame. */
  reset() {
    this.camera = null;
    this.look = undefined;
    this.depth = 0;
    this.#stack.fill(0, 0, ROWS);
    this.#stack[0] = this.#stack[5] = this.#stack[10] = 1;
    this.#own[0] = materialIndex(DEFAULT_MATERIAL);
    this.#own[1] = this.#own[2] = 0;
    for (let i = 0; i < this.batches.length; i++) this.batches[i].count = 0;
  }

  begin(camera: Camera, look?: SceneLook) {
    this.reset();
    this.camera = camera;
    this.look = look;
    if (this.#set !== look?.set) this.#forget(look?.set);
    const { theme } = this, shadowColor = this.#shadowColor;
    const color = look?.shadow ?? (theme.dark ? theme.background : theme.inverse);
    for (let i = 0; i < 4; i++) shadowColor[i] = color[i];
    if (!look?.shadow) shadowColor[3] = SHADOW_STRENGTH;
  }

  /** Nothing that was made for another set stays. */
  #forget(set: string | undefined) {
    const { batches, dropped } = this, meshes = this.#meshes, stills = this.#stills;
    this.#set = set;
    for (const known of [...meshes, stills]) {
      for (const batch of known.values()) dropped.push(...batches.splice(batches.indexOf(batch), 1));
      known.clear();
    }
  }

  push() {
    if (this.depth === MAX_DEPTH) throw new Error('push: too many groups');
    const from = this.depth * ROWS;
    this.#stack.copyWithin(from + ROWS, from, from + ROWS);
    const own = this.depth++ * OWN;
    this.#own.copyWithin(own + OWN, own, own + OWN);
  }

  pop() {
    if (this.depth === 0) throw new Error('pop: no open group');
    this.depth--;
  }

  translate(x: number, y: number, z: number) {
    const m = this.#stack;
    const end = (this.depth + 1) * ROWS;
    for (let i = end - ROWS; i < end; i += 4) m[i + 3] += m[i] * x + m[i + 1] * y + m[i + 2] * z;
  }

  rotateX(angle: number) {
    this.#rotate(1, 2, angle);
  }

  rotateY(angle: number) {
    this.#rotate(2, 0, angle);
  }

  rotateZ(angle: number) {
    this.#rotate(0, 1, angle);
  }

  scale(x: number, y = x, z = x) {
    const m = this.#stack;
    const end = (this.depth + 1) * ROWS;
    for (let i = end - ROWS; i < end; i += 4) {
      m[i] *= x;
      m[i + 1] *= y;
      m[i + 2] *= z;
    }
  }

  material(material: Material, seed = 0) {
    this.#own[this.depth * OWN] = materialIndex(material);
    this.#own[this.depth * OWN + 1] = seed;
  }

  glow(amount: number) {
    this.#own[this.depth * OWN + 2] = amount;
  }

  box(x: number, y: number, z: number, width: number, height: number, depth: number, color: Color, radius?: number) {
    const least = Math.min(width, height, depth);
    if (this.look?.sharp) this.#add('box', x, y, z, width, height, depth, 0, color);
    else if (radius === undefined && least >= SHARP && Math.min(width, depth) < GROUND) {
      this.#add('bevelBox', x, y, z, width, height, depth, Math.min(BEVEL, least * 0.08), color);
    } else if (radius !== undefined && radius > 0) this.#add('roundedBox', x, y, z, width, height, depth, Math.min(radius, width / 2, height / 2, depth / 2), color);
    else this.#add('box', x, y, z, width, height, depth, 0, color);
  }

  cylinder(x: number, y: number, z: number, radius: number, height: number, color: Color) {
    this.#add('cylinder', x, y, z, radius * 2, height, radius * 2, 0, color);
  }

  cone(x: number, y: number, z: number, radius: number, height: number, color: Color) {
    this.#add('cone', x, y, z, radius * 2, height, radius * 2, 0, color);
  }

  sphere(x: number, y: number, z: number, radius: number, color: Color) {
    this.#add('sphere', x, y, z, radius * 2, radius * 2, radius * 2, 0, color);
  }

  mesh(mesh: Mesh, x: number, y: number, z: number, color: Color) {
    const { size, centre } = mesh;
    const translucent = color[3] < 1;
    const known = this.#meshes[translucent ? 1 : 0];
    let batch = known.get(mesh);
    if (!batch) {
      known.set(mesh, (batch = createBatch('mesh', translucent, { mesh })));
      this.batches.splice(translucent ? this.batches.length : this.batches.indexOf(this.#shadows), 0, batch);
    }
    this.write(batch, x + centre[0], y + centre[1], z + centre[2], size[0], size[1], size[2], 0, color);
  }

  shadow(x: number, y: number, z: number, width: number, depth: number) {
    this.write(this.#shadows, x, y, z, width, 1, depth, 0, this.#shadowColor);
  }

  halo(x: number, y: number, z: number, size: number, color: Color, flat = false) {
    const shadows = this.#shadows;
    const { count } = shadows;
    this.write(shadows, x, y, z, size, 1, size, 0, color);
    if (shadows.count > count) shadows.data[shadows.count * INSTANCE_FLOATS - 1] = flat ? 1 : 2;
  }

  still(name: string, bake: Bake, draw: (renderer: Renderer3D) => void, state?: unknown, translucent = false) {
    const { camera, look, theme } = this;
    if (!camera) throw new Error('Call begin before drawing');
    let batch = this.#stills.get(name);
    if (!batch || batch.state !== state || batch.translucent !== translucent) {
      const scene = new Scene({ view: this, theme, reducedMotion: this.reducedMotion, level: this.level });
      scene.begin(camera, look);
      draw(scene);
      if (scene.batches.some(({ translucent, count }) => translucent && count > 0)) throw new Error(`still: ${name} has a translucent shape`);
      batch = this.#addStill(name, bake(scene.batches), state, translucent);
    }
    this.#writeStill(batch);
  }

  /** Submit geometry that was already baked, using the model as the retained state. */
  stillModel(name: string, model: Model) {
    if (!this.camera) throw new Error('Call begin before drawing');
    const known = this.#stills.get(name);
    const batch = known && known.state === model && !known.translucent ? known : this.#addStill(name, model, model, false);
    this.#writeStill(batch);
  }

  forgetStill(name: string) {
    const batch = this.#stills.get(name);
    if (!batch) return;
    this.#stills.delete(name);
    this.dropped.push(...this.batches.splice(this.batches.indexOf(batch), 1));
  }

  #addStill(name: string, model: Model, state: unknown, translucent: boolean) {
    this.forgetStill(name);
    const batch = createBatch('still', translucent, { model, state });
    this.#stills.set(name, batch);
    const { batches } = this;
    batches.splice(translucent ? batches.length : batches.indexOf(this.#shadows), 0, batch);
    return batch;
  }

  #writeStill(batch: Batch) {
    batch.fixed = this.depth === 0 && batch.count === 0;
    this.write(batch, 0, 0, 0, 1, 1, 1, 0, OPAQUE);
  }

  under(_state: unknown, draw: (renderer: Renderer3D) => void) {
    draw(this);
  }

  /** Cost of the last frame. For tests and for a look at the budget, not for the frame loop. */
  stats(): SceneStats {
    const views = this.camera?.views.length ?? 0;
    const total = { drawCalls: 0, triangles: 0, instances: 0 };
    for (const batch of this.batches) {
      const { count } = batch;
      if (count === 0) continue;
      total.drawCalls += views;
      total.triangles += (views * count * trianglesOf(batch).count) / 3;
      total.instances += count;
    }
    return total;
  }

  /** Turns the axis `a` towards the axis `b`. */
  #rotate(a: number, b: number, angle: number) {
    const m = this.#stack;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const end = (this.depth + 1) * ROWS;
    for (let i = end - ROWS; i < end; i += 4) {
      const first = m[i + a];
      const second = m[i + b];
      m[i + a] = first * cos + second * sin;
      m[i + b] = second * cos - first * sin;
    }
  }

  #add(shape: Shape, x: number, y: number, z: number, width: number, height: number, depth: number, radius: number, color: Color) {
    this.write((color[3] < 1 ? this.#glass : this.#solids)[shape], x, y, z, width, height, depth, radius, color);
  }

  protected write(batch: Batch, x: number, y: number, z: number, width: number, height: number, depth: number, radius: number, color: Color) {
    if (!this.camera) throw new Error('Call begin before drawing');
    if (width <= 0 || height <= 0 || depth <= 0 || color[3] <= 0) return;
    let to = batch.count * INSTANCE_FLOATS;
    if (to === batch.data.length) {
      const larger = new Float32Array(batch.data.length * 2);
      larger.set(batch.data);
      batch.data = larger;
    }
    const { data } = batch;
    const m = this.#stack;
    const end = (this.depth + 1) * ROWS;
    for (let i = end - ROWS; i < end; i += 4) {
      data[to++] = m[i];
      data[to++] = m[i + 1];
      data[to++] = m[i + 2];
      data[to++] = m[i] * x + m[i + 1] * y + m[i + 2] * z + m[i + 3];
    }
    data[to++] = width;
    data[to++] = height;
    data[to++] = depth;
    data[to++] = radius;
    data[to++] = color[0];
    data[to++] = color[1];
    data[to++] = color[2];
    data[to++] = color[3];
    const own = this.depth * OWN;
    data[to++] = this.#own[own];
    data[to++] = this.#own[own + 1];
    data[to++] = this.#own[own + 2];
    data[to] = 0;
    batch.count++;
  }
}
