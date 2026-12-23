/** Helpers for the tests of 3D games. They need neither a DOM nor WebGL. */
import type { GameInstance } from '../core/contract';
import { testTheme } from '../core/testing';
import type { Color, Theme } from '../gl/types';
import type { Shape } from './geometry';
import { type Batch, INSTANCE_FLOATS, Scene } from './scene';
import { DEFAULT_MATERIAL, type Material, MATERIALS } from './materials';
import type { Renderer3D, Vec3 } from './types';

/** One shape as it lies in the world, with every group applied. */
export interface RecordedShape {
  /** A box with cut edges is a `box` too. Two different meshes differ by their size. */
  shape: Exclude<Shape, 'bevelBox'> | 'mesh' | 'halo';
  /** Centre, in metres. */
  position: Vec3;
  /** Width, height and depth before the scale and the rotation of the groups. */
  size: Vec3;
  /** Corner radius in metres, or the cut of the edges of a box. */
  radius: number;
  color: Color;
  /** Where the local y axis points, with the scale of the groups: [0, 1, 0] for an upright shape. */
  up: Vec3;
  material: Material;
  seed: number;
  glow: number;
}

export interface RecordingRenderer3DInit {
  width?: number;
  height?: number;
  reducedMotion?: boolean;
  theme?: Theme;
}

/** The real scene, without the graphics card. It throws on a non-finite number or a negative size. */
export class RecordingRenderer3D extends Scene {
  constructor({ width = 360, height = 480, reducedMotion = false, theme = testTheme }: RecordingRenderer3DInit = {}) {
    super({ view: { width, height }, theme, reducedMotion });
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

  /** The shapes of the last frame, or those of one kind. Not in the order of the calls. */
  shapes(kind?: RecordedShape['shape']): RecordedShape[] {
    const named = this.batches.map((batch) => ({ ...batch, shape: batch.shape === 'bevelBox' ? 'box' : batch.shape as Exclude<Shape, 'bevelBox'> | 'mesh' }));
    return named.flatMap(({ shape, data, count }) =>
      Array.from({ length: count }, (_, index): RecordedShape => {
        const at = (i: number) => data[index * INSTANCE_FLOATS + i];
        return {
          shape: at(23) > 0 ? 'halo' : shape,
          position: [at(3), at(7), at(11)],
          size: [at(12), at(13), at(14)],
          radius: at(15),
          color: [at(16), at(17), at(18), at(19)],
          up: [at(1), at(5), at(9)],
          material: MATERIALS[at(20)],
          seed: at(21),
          glow: at(22),
        };
      })).filter(({ shape }) => !kind || shape === kind);
  }

  /** The shapes of a model, as if they were drawn at each frame: a test sees every one of them, whatever the state. */
  override still(_name: string, _bake: unknown, draw: (renderer: Renderer3D) => void) {
    this.push();
    this.material(DEFAULT_MATERIAL);
    draw(this);
    this.pop();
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
