/**
 * The two maps that make things sit in their place: what the main light sees, for the cast shadows, and the heights of the scene
 * seen from above, for the dark corners. They cover the stage: what the camera shows of the scene, near enough for a sharp shadow.
 */
import { link } from '../gl/program';
import { INSTANCE_FLOATS } from './scene';
import { invert, multiply, transformPoint } from './matrix';
import { unit } from './moods';
import { HEIGHT_FRAGMENT, HEIGHT_VERTEX, SHADOW_FRAGMENT, SHADOW_VERTEX } from './shaders';
import type { Box3, Camera, MutableVec3, Vec3 } from './types';

export const SHADOW_SIZE = 1024;
export const HEIGHT_SIZE = 256;
/** Largest diagonal of an automatic stage on the ground, in metres: beyond, a shadow would be a few large steps. */
const REACH = 48;
/** Room added when a map has to grow, so that it does not change size at every move. */
const ROOM = 1.15;
/** Heights and depths are rounded to this many metres, for the same reason. */
const STEP = 0.25;

/** The instances of one opaque shape. */
export interface Casters { readonly data: Float32Array; readonly count: number }

/** What has changed since the maps were drawn. */
export const [NOTHING, MOVERS, ALL] = [0, 1, 2];
/** Whether to draw the scenery, the things that move in it, or both. */
export type Part = 'fixed' | 'moving' | 'all';

export interface MutableBox3 { min: MutableVec3; max: MutableVec3 }
export const emptyBox = (): MutableBox3 => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
const forget = ({ min, max }: MutableBox3) => {
  for (let i = 0; i < 3; i++) {
    min[i] = Infinity;
    max[i] = -Infinity;
  }
};

const between = new Float64Array(16);
const inverse = new Float64Array(16);
const point: MutableVec3 = [0, 0, 0];
const corners = new Float64Array(8 * 3);
const seen = emptyBox();

/** Box around what the eyes see, down to the share `reach` of the depth of the camera. */
function boxOfView(out: MutableBox3, camera: Camera, reach: number): void {
  forget(out);
  for (const { projection, view } of camera.views) {
    multiply(between, projection, view);
    if (!invert(inverse, between)) continue;
    for (let i = 0; i < 8; i++) {
      transformPoint(point, inverse, i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1);
      for (let axis = 0; axis < 3; axis++) corners[i * 3 + axis] = point[axis];
    }
    for (let i = 0; i < 8; i++) {
      for (let axis = 0; axis < 3; axis++) {
        const near = corners[(i & 3) * 3 + axis];
        const value = i & 4 ? near + (corners[i * 3 + axis] - near) * reach : near;
        out.min[axis] = Math.min(out.min[axis], value);
        out.max[axis] = Math.max(out.max[axis], value);
      }
    }
  }
}

/** Grows `out` with the instances that enter `limits`, cut at its sides. */
function addCasters(out: MutableBox3, { data, count }: Casters, limits: Box3): void {
  for (let i = 0; i < count * INSTANCE_FLOATS; i += INSTANCE_FLOATS) {
    let inside = true;
    for (let axis = 0; axis < 3; axis++) {
      const row = i + axis * 4;
      const half = (Math.abs(data[row]) * data[i + 12] + Math.abs(data[row + 1]) * data[i + 13] + Math.abs(data[row + 2]) * data[i + 14]) / 2;
      const low = Math.max(data[row + 3] - half, limits.min[axis]);
      const high = Math.min(data[row + 3] + half, limits.max[axis]);
      if (low > high) inside = false;
      point[axis] = low;
      top[axis] = high;
    }
    if (!inside) continue;
    for (let axis = 0; axis < 3; axis++) {
      out.min[axis] = Math.min(out.min[axis], point[axis]);
      out.max[axis] = Math.max(out.max[axis], top[axis]);
    }
  }
}
const top: MutableVec3 = [0, 0, 0];

/** Finds the stage of a frame. Returns false when nothing opaque is in view. */
export function findStage(out: MutableBox3, casters: readonly Casters[], camera: Camera): boolean {
  for (let reach = 1; ; reach *= 0.85) {
    boxOfView(seen, camera, reach);
    forget(out);
    for (const batch of casters) addCasters(out, batch, seen);
    if (out.min[0] > out.max[0]) return false;
    if (Math.hypot(out.max[0] - out.min[0], out.max[2] - out.min[2]) <= REACH || reach < 0.02) return true;
  }
}

/** Where the maps lie. Every number goes to the shaders. */
export interface Fit {
  /** 3 x 3, column-major; its rows are the axes to the right, up, and towards the light. */
  axes: Float32Array;
  /** Smallest right and up, largest height towards the light, then 1 / size of the box. */
  shadowFrom: MutableVec3;
  shadowScale: MutableVec3;
  /** Metres covered by the shadow map, then by the height map. */
  side: number;
  heightSide: number;
  /** Smallest x and z of the height map, then the lowest height and the metres above it. */
  heightFrom: [x: number, z: number];
  low: number;
  range: number;
}

export const createFit = (): Fit => ({
  axes: new Float32Array(9), shadowFrom: [0, 0, 0], shadowScale: [1, 1, 1], side: 0, heightSide: 0, heightFrom: [0, 0], low: 0, range: 1,
});

/** Keeps a size as long as it is large enough and not much too large. */
const steady = (side: number, needed: number) => (side >= needed && side <= needed * 1.7 ? side : needed * ROOM);
const down = (value: number, step: number) => Math.floor(value / step) * step;
const up = (value: number, step: number) => Math.ceil(value / step) * step;

/** Lays the maps over a stage. They move by whole pixels, so that the edge of a shadow does not shiver when the camera moves. */
export function fitMaps(fit: Fit, stage: Box3, light: Vec3): void {
  const towards = unit(light);
  const flat = Math.hypot(towards[0], towards[2]);
  const right: Vec3 = flat < 1e-3 ? [1, 0, 0] : [towards[2] / flat, 0, -towards[0] / flat];
  const above: Vec3 = [
    towards[1] * right[2] - towards[2] * right[1], towards[2] * right[0] - towards[0] * right[2], towards[0] * right[1] - towards[1] * right[0],
  ];
  const min: MutableVec3 = [0, 0, 0];
  const max: MutableVec3 = [0, 0, 0];
  [right, above, towards].forEach((axis, i) => {
    for (let j = 0; j < 3; j++) {
      fit.axes[j * 3 + i] = axis[j];
      const [a, b] = [axis[j] * stage.min[j], axis[j] * stage.max[j]];
      min[i] += Math.min(a, b);
      max[i] += Math.max(a, b);
    }
  });
  fit.side = steady(fit.side, Math.max(max[0] - min[0], max[1] - min[1], 0.5) * (1 + 8 / SHADOW_SIZE));
  const texel = fit.side / SHADOW_SIZE;
  fit.shadowFrom[0] = down((min[0] + max[0] - fit.side) / 2, texel);
  fit.shadowFrom[1] = down((min[1] + max[1] - fit.side) / 2, texel);
  fit.shadowFrom[2] = up(max[2], STEP);
  fit.shadowScale[0] = fit.shadowScale[1] = 1 / fit.side;
  fit.shadowScale[2] = 1 / (fit.shadowFrom[2] - down(min[2], STEP) + STEP);

  fit.heightSide = steady(fit.heightSide, Math.max(stage.max[0] - stage.min[0], stage.max[2] - stage.min[2], 0.5) * (1 + 8 / HEIGHT_SIZE));
  const step = fit.heightSide / HEIGHT_SIZE;
  fit.heightFrom[0] = down((stage.min[0] + stage.max[0] - fit.heightSide) / 2, step);
  fit.heightFrom[1] = down((stage.min[2] + stage.max[2] - fit.heightSide) / 2, step);
  fit.low = down(stage.min[1], STEP);
  fit.range = up(stage.max[1] - fit.low, STEP) || STEP;
}

/** Numbers of a fit, to know whether the maps must be drawn again. */
const numbersOf = ({ axes, shadowFrom, shadowScale, heightFrom, heightSide, low, range }: Fit) =>
  [...axes, ...shadowFrom, ...shadowScale, ...heightFrom, heightSide, low, range];

type Uniforms = Record<string, WebGLUniformLocation | null>;
const names = ['lightAxes', 'shadowFrom', 'shadowScale', 'heightBox', 'heightRange'];

export function setLightPlace(gl: WebGL2RenderingContext, at: Uniforms, { axes, shadowFrom, shadowScale }: ReturnType<typeof createFit>) {
  gl.uniformMatrix3fv(at.lightAxes, false, axes);
  gl.uniform3f(at.shadowFrom, ...shadowFrom);
  gl.uniform3f(at.shadowScale, ...shadowScale);
}

/** The textures and the programs that fill them. The texture unit 0 belongs to the 2D renderer: it stays as it is. */
export class Maps {
  static readonly SHADOW_UNIT = 1;
  static readonly HEIGHT_UNIT = 2;
  readonly fit = createFit();
  #gl: WebGL2RenderingContext;
  #undo: (() => void)[] = [];
  #shadow: { program: WebGLProgram; at: Uniforms; frame: WebGLFramebuffer };
  #height: { program: WebGLProgram; at: Uniforms; frame: WebGLFramebuffer };
  #heights: WebGLTexture;
  #drawn: number[] = [];
  /** Both maps with the scenery alone, when things move in it. */
  #base: { shadow: WebGLFramebuffer; height: WebGLFramebuffer } | null = null;

  /** Throws when the device refuses a program or a framebuffer, and then leaves nothing behind. */
  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
    try {
      const depths = this.#texture(Maps.SHADOW_UNIT, gl.DEPTH_COMPONENT24, SHADOW_SIZE, 1, gl.LINEAR);
      gl.activeTexture(gl.TEXTURE0 + Maps.SHADOW_UNIT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      gl.activeTexture(gl.TEXTURE0);
      this.#shadow = { ...this.#program(SHADOW_VERTEX, SHADOW_FRAGMENT), frame: this.#frame(gl.DEPTH_ATTACHMENT, depths) };
      this.#heights = this.#texture(Maps.HEIGHT_UNIT, gl.R8, HEIGHT_SIZE, Math.log2(HEIGHT_SIZE) + 1, gl.LINEAR_MIPMAP_LINEAR);
      this.#height = { ...this.#program(HEIGHT_VERTEX, HEIGHT_FRAGMENT), frame: this.#frame(gl.COLOR_ATTACHMENT0, this.#heights) };
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  dispose() {
    for (const undo of this.#undo.splice(0)) undo();
  }

  /** Metres of one point of the maps. */
  get shadowTexel() {
    return this.fit.side / SHADOW_SIZE;
  }

  get heightTexel() {
    return this.fit.heightSide / HEIGHT_SIZE;
  }

  /**
   * Draws the maps again when something moved: `change` says so for the instances, the rest is found here. `draw` draws a part of the opaque
   * instances with the current program. `layered`: a scenery with things that move. It has maps of its own from the start, which are copied when
   * only the movers have changed. Returns whether it drew: the framebuffer and the viewport are then to be set again.
   */
  update(stage: Box3, light: Vec3, change: number, layered: boolean, draw: (part: Part) => void): boolean {
    const { fit } = this, gl = this.#gl, shadow = this.#shadow, height = this.#height;
    fitMaps(fit, stage, light);
    const numbers = numbersOf(fit);
    const same = numbers.length === this.#drawn.length && numbers.every((value, i) => value === this.#drawn[i]);
    if (same && change === NOTHING) return false;
    this.#drawn = numbers;
    const kept = same && change === MOVERS && this.#base !== null;
    if (layered) this.#base ??= {
      shadow: this.#frame(gl.DEPTH_ATTACHMENT, null, this.#store(gl.DEPTH_COMPONENT24, SHADOW_SIZE)),
      height: this.#frame(gl.COLOR_ATTACHMENT0, null, this.#store(gl.R8, HEIGHT_SIZE)),
    };
    const base = this.#base;
    const fill = (map: typeof shadow, scenery: WebGLFramebuffer, size: number, what: GLenum) => {
      this.#setFit(map);
      const put = (frame: WebGLFramebuffer, part: Part) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.viewport(0, 0, size, size);
        if (part !== 'moving') gl.clear(what);
        // An empty border: without it, a shadow that touches the side of the map stretches to the horizon.
        if (map === shadow) gl.enable(gl.SCISSOR_TEST);
        gl.scissor(1, 1, size - 2, size - 2);
        draw(part);
        gl.disable(gl.SCISSOR_TEST);
      };
      if (layered) {
        if (!kept) put(scenery, 'fixed');
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scenery);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, map.frame);
        gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, what, gl.NEAREST);
      }
      put(map.frame, layered ? 'moving' : 'all');
    };

    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    fill(shadow, base?.shadow ?? shadow.frame, SHADOW_SIZE, gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE); // seen from above with z down the picture, the faces turn the other way

    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    fill(height, base?.height ?? height.frame, HEIGHT_SIZE, gl.COLOR_BUFFER_BIT);
    gl.blendEquation(gl.FUNC_ADD);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0 + Maps.HEIGHT_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.#heights);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    return true;
  }

  #setFit({ program, at }: { program: WebGLProgram; at: Uniforms }) {
    const { fit } = this, gl = this.#gl;
    const { heightFrom, heightSide, low, range } = fit;
    gl.useProgram(program);
    setLightPlace(gl, at, fit);
    gl.uniform4f(at.heightBox, heightFrom[0], heightFrom[1], 1 / heightSide, low);
    gl.uniform1f(at.heightRange, range);
  }

  #program(vertex: string, fragment: string) {
    const gl = this.#gl;
    const program = link(gl, vertex, fragment);
    this.#undo.push(() => gl.deleteProgram(program));
    return { program, at: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) };
  }

  #store(format: GLenum, size: number): WebGLRenderbuffer {
    const gl = this.#gl;
    const store = gl.createRenderbuffer();
    this.#undo.push(() => gl.deleteRenderbuffer(store));
    gl.bindRenderbuffer(gl.RENDERBUFFER, store);
    gl.renderbufferStorage(gl.RENDERBUFFER, format, size, size);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    return store;
  }

  /** Stays bound to its own unit. */
  #texture(unitNumber: number, format: GLenum, size: number, levels: number, small: GLenum): WebGLTexture {
    const gl = this.#gl;
    const texture = gl.createTexture();
    this.#undo.push(() => gl.deleteTexture(texture));
    gl.activeTexture(gl.TEXTURE0 + unitNumber);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    return texture;
  }

  #frame(attachment: GLenum, texture: WebGLTexture | null, store: WebGLRenderbuffer | null = null): WebGLFramebuffer {
    const gl = this.#gl;
    const frame = gl.createFramebuffer();
    this.#undo.push(() => gl.deleteFramebuffer(frame));
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    if (store) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, store);
    else gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, texture, 0);
    if (attachment === gl.DEPTH_ATTACHMENT) {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error(`WebGL framebuffer: ${status}`);
    return frame;
  }
}
