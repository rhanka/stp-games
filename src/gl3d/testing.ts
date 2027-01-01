/** Helpers for the tests of 3D games. They need neither a DOM nor WebGL. */
import type { GameInstance } from '../core/contract';
import { testTheme } from '../core/testing';
import type { Color, Theme } from '../gl/types';
import type { Shape } from './geometry';
import { type Batch, INSTANCE_FLOATS, type Model, Scene, trianglesOf } from './scene';
import { type Material, MATERIALS } from './materials';
import type { Level } from './quality';
import type { Mesh } from './shapes';
import type { Renderer3D, Vec3 } from './types';

/** One shape as it lies in the world, with every group applied. */
export interface RecordedShape {
  /** A box with cut edges is a `box` too. Two different meshes differ by their size. */
  shape: Exclude<Shape, 'bevelBox'> | 'mesh' | 'halo';
  /** Centre, in metres. */
  position: Vec3;
  /** Width, height and depth before the scale and the rotation of the groups. */
  size: Vec3;
  /** What the groups make of its width, its height and its depth. */
  scale: Vec3;
  /** Corner radius in metres, or the cut of the edges of a box. */
  radius: number;
  color: Color;
  /** Where the local y axis points, with the scale of the groups: [0, 1, 0] for an upright shape. */
  up: Vec3;
  material: Material;
  seed: number;
  glow: number;
  triangles: number;
}

export interface RecordingRenderer3DInit {
  width?: number;
  height?: number;
  reducedMotion?: boolean;
  theme?: Theme;
  /** What the device can afford. Default: `high`. */
  level?: Level;
}

type Rows = ArrayLike<number>;
/** A matrix of three rows after another one. */
const after = (a: Rows, b: Rows): number[] => [0, 4, 8].flatMap((row) => [0, 1, 2, 3].map((column) =>
  a[row] * b[column] + a[row + 1] * b[column + 4] + a[row + 2] * b[column + 8] + (column === 3 ? a[row + 3] : 0)));

const meshes = new WeakMap<RecordedShape, Mesh>();
/** The mesh of a recorded shape. Beside it, not in it: a shape is often written as text to be compared. */
export const meshOf = (shape: RecordedShape): Mesh | undefined => meshes.get(shape);

/** What a batch holds, one shape after the other. */
const recorded = (batch: Batch, group?: Rows, light = 0) => Array.from({ length: batch.count }, (_, index): RecordedShape => {
  const { shape, data } = batch;
  const own = data.subarray(index * INSTANCE_FLOATS, (index + 1) * INSTANCE_FLOATS);
  const m = group ? after(group, own) : own;
  const made: RecordedShape = {
    shape: own[23] > 0 ? 'halo' : shape === 'bevelBox' ? 'box' : shape as Exclude<Shape, 'bevelBox'> | 'mesh',
    position: [m[3], m[7], m[11]],
    size: [own[12], own[13], own[14]],
    scale: [0, 1, 2].map((axis) => Math.fround(Math.hypot(m[axis], m[axis + 4], m[axis + 8]))) as unknown as Vec3,
    radius: own[15],
    color: [own[16], own[17], own[18], own[19]],
    up: [m[1], m[5], m[9]],
    material: MATERIALS[own[20]],
    seed: own[21],
    glow: own[22] + light,
    triangles: trianglesOf(batch).count / 3,
  };
  if (batch.mesh) meshes.set(made, batch.mesh);
  return made;
});

/** What one frame costs, without the shadow maps. The budget is 40 draw calls and 60,000 triangles, 100,000 at most. */
export interface SceneStats {
  drawCalls: number;
  triangles: number;
  instances: number;
}

/** Cost of the last frame. For tests and for a look at the budget, not for the frame loop. */
export function sceneStats(scene: Scene): SceneStats {
  const views = scene.camera?.views.length ?? 0;
  const total = { drawCalls: 0, triangles: 0, instances: 0 };
  for (const batch of scene.batches) {
    const { count } = batch;
    if (count === 0) continue;
    total.drawCalls += views;
    total.triangles += (views * count * trianglesOf(batch).count) / 3;
    total.instances += count;
  }
  return total;
}

/** The real scene, without the graphics card. It throws on a non-finite number or a negative size. */
export class RecordingRenderer3D extends Scene {
  /** What each model is made of. */
  private readonly made = new Map<Model, readonly Batch[]>();

  constructor({ width = 360, height = 480, reducedMotion = false, theme = testTheme, level }: RecordingRenderer3DInit = {}) {
    super({ view: { width, height }, theme, reducedMotion, level });
  }

  /** Runs `render3d` for one new frame, then checks that it chose a camera and closed its groups. */
  record(game: Pick<GameInstance, 'render3d'>): this {
    this.reset();
    if (!game.render3d) throw new Error('This game has no render3d');
    game.render3d(this);
    if (!this.camera) throw new Error('render3d did not call begin');
    for (const { projection, view } of this.camera.views) {
      if (![...projection, ...view].every(Number.isFinite)) throw new Error('camera: non-finite number');
    }
    if (this.depth !== 0) throw new Error('render3d left a group open: push without pop');
    return this;
  }

  /** The shapes of the last frame, or those of one kind, with those of the models. Not in the order of the calls. */
  shapes(kind?: RecordedShape['shape']): RecordedShape[] {
    return this.batches.flatMap((batch) => {
      const parts = batch.model && this.made.get(batch.model);
      if (!parts) return recorded(batch);
      return Array.from({ length: batch.count }, (_, i) => batch.data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS))
        .flatMap((group) => parts.flatMap((part) => recorded(part, group, group[22])));
    }).filter(({ shape }) => !kind || shape === kind);
  }

  /** The real one, but nothing is baked: a test sees every shape of a model. */
  override still(name: string, _bake: unknown, draw: (renderer: Renderer3D) => void, state?: unknown) {
    super.still(name, (all) => {
      const batches = all.filter(({ count }) => count > 0);
      for (const { shape, data, count } of batches) {
        const used = data.subarray(0, count * INSTANCE_FLOATS);
        if (!used.every((value, i) => Number.isFinite(value) && (i % INSTANCE_FLOATS < 12 || i % INSTANCE_FLOATS > 14 || value >= 0))) {
          throw new Error(`still: ${name} has a ${shape} with a non-finite number or a negative size`);
        }
      }
      const model: Model = {
        vertices: new Float32Array(0),
        indices: new Uint32Array(batches.reduce((sum, batch) => sum + batch.count * trianglesOf(batch).count, 0)),
      };
      this.made.set(model, batches);
      return model;
    }, draw, state);
  }

  /** `still`: those of the triangles that belong to models. */
  stats(): SceneStats & { still: number } {
    const models = this.batches.filter(({ model }) => model);
    return { ...sceneStats(this), still: models.reduce((sum, { model, count }) => sum + (count * model!.indices.length) / 3, 0) };
  }

  protected override write(batch: Batch, ...values: [
    x: number, y: number, z: number, width: number, height: number, depth: number, radius: number, color: Color,
  ]) {
    const color = values[7];
    const numbers = values.slice(0, 7) as number[];
    if (![...numbers, ...color].every(Number.isFinite)) throw new Error(`${batch.shape}: non-finite number`);
    if (numbers.slice(3).some((size) => size < 0)) throw new Error(`${batch.shape}: negative size`);
    super.write(batch, ...values);
    if (batch.count > 0 && !batch.data.subarray((batch.count - 1) * INSTANCE_FLOATS, batch.count * INSTANCE_FLOATS).every(Number.isFinite)) {
      throw new Error(`${batch.shape}: non-finite group`);
    }
  }
}

/** Pass `meta.view` to get the size of a game. */
export const createRecordingRenderer3D = (init?: RecordingRenderer3DInit): RecordingRenderer3D => new RecordingRenderer3D(init);

/**
 * How many halos lie over a point of the picture, on average: 1 when all of them together cover as many pixels as the picture has.
 * A halo in the air is measured where it is drawn, as in DISC_VERTEX: each corner comes towards the eye by the width of the halo, along its own line of sight. So its depth changes, and its place in the picture does not.
 * The eye looks straight ahead; `wide` and `tall` are the tangents of half of its view. What stands before a halo is not counted: this is the most that it can cost.
 */
export function haloCover(scene: Scene, { x, y, z, lookX, lookZ, wide, tall }: { x: number; y: number; z: number; lookX: number; lookZ: number; wide: number; tall: number }): number {
  const [columns, rows] = [48, 48];
  let covered = 0;
  for (const { data, count } of scene.batches) for (let i = 0; i < count * INSTANCE_FLOATS; i += INSTANCE_FLOATS) {
    const light = data[i + 23];
    if (!light) continue;
    const [dx, dy, dz] = [data[i + 3] - x, data[i + 7] - y, data[i + 11] - z];
    const [long, deep] = [data[i + 12] / 2, data[i + 14] / 2];
    const [far, side] = [dx * lookX + dz * lookZ, dz * lookX - dx * lookZ];
    /** A corner of the card, as tangents of the view. */
    const corner = (right: number, up: number) => {
      const near = 1 - (long * 2) / Math.hypot(right, up, far);
      return [(right * near) / (far * near), (up * near) / (far * near)];
    };
    const [[left, low], [right, high]] = [corner(side - long, dy - deep), corner(side + long, dy + deep)];
    if (light !== 1 && far <= 0.2) continue;
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      const [u, v] = [((column + 0.5) / columns * 2 - 1) * wide, ((row + 0.5) / rows * 2 - 1) * tall];
      // In the air: a card that faces the eye. On the ground: where the line of sight meets it.
      const reach = dy / v;
      if (light !== 1 ? left < u && u < right && low < v && v < high : reach > 0.2 && Math.abs(lookX * reach - lookZ * u * reach - dx) < long && Math.abs(lookZ * reach + lookX * u * reach - dz) < deep) covered++;
    }
  }
  return covered / (columns * rows);
}
