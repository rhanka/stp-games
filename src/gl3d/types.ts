// The drawing contracts come from @sentropic/scene; the scene keeps the theme of the site.
import type { Area, Camera, SceneLook, Vec3 } from '@sentropic/scene/types';
import type { Color, Theme } from '../gl/types';
import type { Material } from './materials';
import type { Level } from './quality';
import type { Bake } from './scene';
import type { Mesh } from './shapes';

export * from '@sentropic/scene/types';

/**
 * Low-poly drawing in metres. Valid only during `GameInstance.render3d`.
 *
 * `x`, `y`, `z` is always the centre of the shape, in the space of the current group. The order of the calls does not
 * matter: nearer shapes hide the others. A colour with an alpha below 1 gives a translucent shape, drawn after the opaque
 * ones and the shadows; translucent shapes are not sorted.
 * Shapes are kept in instance buffers: no call allocates, except when a scene is larger than any scene before it.
 */
export interface Renderer3D {
  readonly theme: Theme;
  /** Logical size of the box: `meta.view`, or the stage of a screen held flat for a game with `meta.wide`. */
  readonly width: number;
  readonly height: number;
  /**
   * What the controls of the page leave free, in the same units: it can start below 0 and be larger than the view, because the scene
   * is drawn on the whole screen. Texts and buttons of the game may go there.
   */
  readonly free: Area;
  /** True when the player asked for reduced motion: draw the end state of animations and do not glide the camera. */
  readonly reducedMotion: boolean;
  /**
   * What the device can afford: at `low` and `plain`, a scene of many triangles draws fewer of them. It goes down in the very frame where
   * the lights and the size of the picture do, and goes up before the first frame of a round only, in the same view.
   */
  readonly level: Level;
  /** Linear resolution of the selected step, before device pixel limits. */
  readonly resolution?: number;

  /** First call of a frame: chooses the camera and the look. Forgets everything drawn before. */
  begin(camera: Camera, look?: SceneLook): void;

  /** Opens a group: the moves that follow apply to its shapes only. At most 16 levels. */
  push(): void;
  /** Closes the group and goes back to the space of its parent. */
  pop(): void;
  /** Moves apply from the outside in: `translate` then `rotateY` turns the shapes around the translated origin. */
  translate(x: number, y: number, z: number): void;
  rotateX(angle: number): void;
  rotateY(angle: number): void;
  rotateZ(angle: number): void;
  /** Positive factors only. One argument scales every axis. */
  scale(x: number, y?: number, z?: number): void;

  /**
   * What the shapes that follow in this group are made of, down to its groups. The default is a plain satin that keeps the colours.
   * `seed` shifts the grain, so that two planks differ: make it from the place of the thing.
   */
  material(material: Material, seed?: number): void;
  /** Light given by the shapes that follow in this group, as a share of their colour: 0.3 for a short time on a thing that was hit. */
  glow(amount: number): void;

  /**
   * `width` along x, `height` along y, `depth` along z. A `radius` in metres rounds every edge, and 0 keeps them sharp. By default
   * they are cut by 3 centimetres or less, except on very thin boxes and on the ground. A look that is `sharp` cuts and rounds none.
   */
  box(x: number, y: number, z: number, width: number, height: number, depth: number, color: Color, radius?: number): void;
  /** Axis along y. */
  cylinder(x: number, y: number, z: number, radius: number, height: number, color: Color): void;
  /** Axis along y, the tip up. */
  cone(x: number, y: number, z: number, radius: number, height: number, color: Color): void;
  sphere(x: number, y: number, z: number, radius: number, color: Color): void;
  /** A shape of `shapes.ts`. Here `x`, `y`, `z` is the place of its own origin, and not of its middle. One draw call for each mesh. */
  mesh(mesh: Mesh, x: number, y: number, z: number, color: Color): void;
  /**
   * Soft shadow lying on a horizontal surface at height `y`: a disc, or a stadium when the sides differ. It draws nothing where the
   * real shadows are, and stays for what is far away and for the devices without them.
   */
  shadow(x: number, y: number, z: number, width: number, depth: number): void;
  /**
   * Light in the air, that adds to what is behind it: a disc of this width that fades to its edge. It faces the eye and comes in front of
   * the thing that it is around; `flat`, it lies on a horizontal surface at height `y`. The alpha of `color` is its strength. All of them
   * and the discs of `shadow` take one call. Use `'mist'` for an absorbing puff. With reduced motion, draw only what stays lit.
   */
  halo(x: number, y: number, z: number, size: number, color: Color, flat?: boolean | 'mist' | 'puddle' | 'spray', length?: number, phase?: number, age?: number): void;

  /**
   * A model that is drawn once by `draw`, with the calls of a frame on the renderer that it receives, then shown as one thing by one call.
   * `name` says which model, the same everywhere: call it in several groups to show it several times. Another `state` makes it again,
   * which takes some milliseconds: for a thing that changes, not for one that moves. No translucent shape. `bake` is the function of bake.ts:
   * the game brings it, so that the others do not pay for it.
   *
   * As soon as a frame has one of them, they are the only things that throw shadows, and the shadows are drawn once: they stay where they
   * were until a model, `look.stage` or `look.shadows` changes. Give a `stage`: the one found by itself follows what moves. So a scenery of
   * 100,000 triangles costs one call. What moves then needs `shadow`, which also draws where the real shadows are. The scenery is what is shown
   * outside any group: its own shadows are kept apart, and only those of the other models are drawn again.
   */
  still(name: string, bake: Bake, draw: (renderer: Renderer3D) => void, state?: unknown, translucent?: boolean): void;
  /**
   * What stays where it is without being a model outside any group: clouds, the light of the sun, a ground that has two states. A renderer that
   * keeps a still picture (fluid.ts) draws it there, once for each `state`, on another renderer; the others draw it at once, at each frame, on
   * this one: a thing may move a little there. Outside any group.
   */
  under(state: unknown, draw: (renderer: Renderer3D) => void): void;
  /** From `begin` on: what `still` shows outside any group is drawn once for many frames, so it may have more triangles. */
  readonly keeps?: boolean;
  /**
   * False while the device is still looked at, at the start of a round: about two seconds at the most. The pictures can stop for a moment there, when
   * they become lighter. A game of fast action lets nothing go before that. Always true where nothing is chosen by the first frames.
   */
  readonly settled?: boolean;
  /** Written in each frame that has something on its way, such as a ball in play: a renderer of steps then keeps its level until a frame without it. */
  busy?: boolean;
}

export type { Vec3 };
