import { link } from '../gl/program';
import type { Color, Theme } from '../gl/types';
import { VERTEX_FLOATS } from './geometry';
import { buildNoise, NOISE_SIZE, surfaceTable } from './materials';
import { invert, multiply } from './matrix';
import { backdropOf, type Behind, type Mood, moodOf, skyColorOf, unit } from './moods';
import { QualityMeter } from '@sentropic/scene/quality';
import { type ImageChoice, type Level, type Meter, pixelRatioFor, type Quality, QUALITIES, WorkClock } from './quality';
import { type Batch, INSTANCE_FLOATS, type Model, MODEL_FLOATS, Scene, type SceneInit, sharedGeometry, trianglesOf } from './scene';
import type { Mesh } from './shapes';
import { ALL, createFit, emptyBox, findStage, Maps, MOVERS, NOTHING, type Part, setLightPlace } from './shadows';
import {
  BACKDROP_FRAGMENT, BACKDROP_LIGHTS, BACKDROP_VERTEX, DISC_FRAGMENT, DISC_VERTEX, LIT_VERTEX, litFragment, PLAIN_FRAGMENT, PLAIN_VERTEX,
} from './shaders';
import { atlasShaders } from './wcr1/atlasShaders';
import type { Area, Camera, EyeView, Lamp, Mat4, Renderer3D, SceneLook, Vec3 } from './types';

export { type Batch, INSTANCE_FLOATS, type Model, MODEL_FLOATS, trianglesOf } from './scene';

const DEFAULT_LIGHT: Vec3 = [-0.45, 0.8, 0.4];
const DEFAULT_AMBIENT = 0.55;
const NONE: Vec3 = [0, 0, 0];
const NO_FIT = createFit();
/** What each part of a vertex of a model is for. The first one takes 12 bytes, those of bytes 4, those of halves 8. */
const MODEL_LAYOUT = [[0, 3, 'FLOAT'], [1, 4, 'BYTE'], [9, 4, 'BYTE'], [6, 4, 'UNSIGNED_BYTE'], [7, 4, 'HALF_FLOAT'], [8, 4, 'HALF_FLOAT']] as const;
const GRAIN_UNIT = 3;
export const MODEL_ATLAS_UNIT = 5;

/** Two matrices and an area. */
const EYE_FLOATS = 36;
/** Three colours or places of 3 numbers, `shadows`, then two lamps of 7 numbers. */
const AIR_FLOATS = 23;
const NO_LAMPS: readonly Lamp[] = [];
let noise: Uint8Array | null = null;
/** No limit in a uniform. */
const FAR_AWAY = 1e6;

/** Copies the instances of a batch when they differ from the last ones, and says whether they did. */
export function keep({ data, count }: Batch, buffer: Sent): boolean {
  const length = count * INSTANCE_FLOATS;
  if (buffer.data.length !== length) {
    buffer.data = data.slice(0, length);
    return true;
  }
  if (!differs(buffer.data, data)) return false;
  buffer.data.set(data.subarray(0, length));
  return true;
}

/** The first array is the snapshot, which can be shorter than the source. */
function differs(snapshot: Float32Array, data: Float32Array) {
  for (let i = 0; i < snapshot.length; i++) if (snapshot[i] !== data[i]) return true;
  return false;
}

export interface Program {
  program: WebGLProgram;
  /** Location of every uniform that the shaders declare. */
  at: Readonly<Record<string, WebGLUniformLocation | null>>;
}

/** The place of the eye for the shader: xyz / w, or a direction to it with w = 0 when the lines of the view are parallel. */
export function eyeOf(out: Float64Array, { projection, view }: Pick<EyeView, 'projection' | 'view'>): Float64Array {
  multiply(between, projection, view);
  if (!invert(inverse, between)) return out.fill(0);
  // The eye is the point that the projection sends to depth alone.
  const [x, y, z, w] = [-inverse[8], -inverse[9], -inverse[10], -inverse[11]];
  const length = Math.hypot(x, y, z);
  const flat = Math.abs(w) <= 1e-5 * length;
  const scale = flat ? length : w;
  out[0] = x / scale;
  out[1] = y / scale;
  out[2] = z / scale;
  out[3] = flat ? 0 : 1;
  return out;
}

/**
 * Writes in `out` the projection that draws in the rectangle `wide` what `projection` draws in the rectangle `narrow`, with the same
 * picture in it and more around it. Rectangles are left, bottom, right, top.
 */
export function widen(out: Mat4, projection: Mat4, wide: readonly number[], narrow: readonly number[]): void {
  for (let axis = 0; axis < 2; axis++) {
    const size = wide[axis + 2] - wide[axis];
    const scale = (narrow[axis + 2] - narrow[axis]) / size;
    const shift = (narrow[axis] + narrow[axis + 2] - wide[axis] - wide[axis + 2]) / size;
    for (let column = 0; column < 16; column += 4) out[column + axis] = projection[column + axis] * scale + projection[column + 3] * shift;
  }
  for (let column = 0; column < 16; column += 4) {
    out[column + 2] = projection[column + 2];
    out[column + 3] = projection[column + 3];
  }
}

const between = new Float64Array(16);
const inverse = new Float64Array(16);

/** Instances as the graphics card holds them. `data` is a copy, and `late` says that it still has to be sent. */
export interface Sent {
  vertexArray: WebGLVertexArrayObject;
  instances: WebGLBuffer;
  data: Float32Array;
  late: boolean;
  joints?: Float32Array;
}

/** Vertices and indices on the graphics card. */
interface Mould { vertices: WebGLBuffer; elements: WebGLBuffer; revision?: number; vertexBytes?: number; indexBytes?: number }

export const isSolid = ({ shape, translucent }: Batch) => !translucent && shape !== 'shadow';

/** Where the box of the game lies on the canvas, in pixels. The rest of the canvas is around it. */
export interface Placement {
  readonly left: number;
  readonly top: number;
  /** Pixels per logical unit. */
  readonly scale: number;
}

/** The passage from the scene to what is behind it, outside the box: a share of the smaller side of the box. */
export const PASSAGE = 0.12;

/** The angle of an eye around the scene, in radians: 0 when it looks along -z. */
export const headingOf = ({ view }: Pick<EyeView, 'view'>): number => Math.atan2(-view[8], view[0]);

/** Around the y axis, as `rotateY` does. */
const turned = ([x, y, z]: Vec3, angle: number): Vec3 =>
  [x * Math.cos(angle) + z * Math.sin(angle), y, z * Math.cos(angle) - x * Math.sin(angle)];

/** What a picture is made from. */
export type Recorded = Pick<Scene, 'batches' | 'camera' | 'look' | 'theme'>;

/** Draws a `Scene` on the context of the 2D renderer, which then restores its own program and buffers. */
export class SceneRenderer {
  /** The scene is always drawn beside the canvas, with smooth edges: the canvas needs none. */
  static readonly beside: boolean = false;
  protected readonly gl: WebGL2RenderingContext;
  protected readonly scene: Scene;
  /** Its canvas can have less than one pixel for one of the page: too few for a 2D view. */
  readonly coarse: boolean = false;
  /** Why the lights cannot be shown on this device: the scene is then drawn with the simple rendering. */
  failure: unknown;
  protected solid!: Program;
  #disc!: Program;
  #atlases = new Map<ImageBitmap, WebGLTexture>();
  /** Null with the simple rendering. */
  #backdrop: Program | null = null;
  #mood!: Mood;
  #behind!: Behind;
  /** What is really behind the scene, see `colorBehind`, colour of the fog, then its start and its end, as they were last recorded. */
  protected readonly air = new Float64Array(AIR_FLOATS);
  /** The sky of the simple rendering, worked out once for a frame, and what it was made from. */
  #sky: [number, number, number, number] = [0, 0, 0, 1];
  #skyLook: SceneLook | undefined;
  #skyTheme: Theme | null = null;
  /** What `mood` and `behind` were made from. */
  #lookFor: { look: SceneLook | undefined; theme: Theme } | null = null;
  #eye = new Float64Array(4);
  #wide: Mat4 = new Float32Array(16);
  protected maps: Maps | null = null;
  #surfaces = surfaceTable();
  #halos = new Float32Array(BACKDROP_LIGHTS * 4);
  /** Place and 1 / reach of two lamps, then their two colours. */
  #lampNumbers = new Float32Array(14);
  #haloColors = new Float32Array(BACKDROP_LIGHTS * 4);
  #stage = emptyBox();
  protected solids: Batch[] = [];
  /** Made when a batch is first drawn: a mesh can come at any time. */
  protected readonly buffers = new Map<Batch, Sent>();
  /** Of the meshes, and of all the unit shapes together under `null`. */
  #moulds = new Map<Mesh | Model | null, Mould>();
  /** The models that threw the shadows of the maps, and `look.shadows` at that time. */
  #cast: Batch[] = [];
  #moment = 0;
  /** The scenery has moved since the maps were drawn; there is a scenery, and something else that throws shadows. */
  #stale = false;
  #layered = false;
  /** Directions of the lights of the mood, as the eye sees them now. */
  protected lights: Record<'key' | 'rim' | 'window', Vec3> = { key: [0, 1, 0], rim: [0, 1, 0], window: [0, 1, 0] };
  #heading = 0;
  #grain: WebGLTexture | null = null;
  protected readonly meter: Meter;
  #clock: WorkClock;
  /** Between the last two frames that were drawn one after the other, or 0. */
  #interval = 0;
  /** Time of the last frame that was drawn, or 0 when the one before was not. */
  #lastDrawn = 0;
  /** Matrices and areas of the last frame, then its look and its theme. */
  #eyes = new Float32Array(0);
  protected shown: { look: SceneLook | undefined; theme: Theme; camera: boolean } | null = null;

  /** The context needs a depth buffer. */
  constructor(gl: WebGL2RenderingContext, init: SceneInit, scene = new Scene(init), meter: Meter = new QualityMeter(init.memory, undefined, init.level)) {
    this.gl = gl;
    this.meter = meter;
    this.meter.image = init.image;
    this.#clock = new WorkClock(gl);
    this.scene = scene;
    this.setup();
  }

  /** Changes the logical size of the areas of the cameras. */
  setView(view: { width: number; height: number }) {
    this.scene.width = view.width;
    this.scene.height = view.height;
    this.scene.free = { x: 0, y: 0, ...view };
  }

  /** What the controls of the page leave, in logical units. */
  setFree(free: Area) {
    this.scene.free = free;
  }

  get level(): Level {
    return this.meter.level;
  }

  /** What the player has chosen. Returns true when the quality has changed with it. */
  setImage(image: ImageChoice): boolean {
    const { level } = this;
    this.meter.image = image;
    return this.level !== level && this.changeSolid();
  }

  /** What the device can afford now. */
  get quality(): Quality {
    return QUALITIES[this.level];
  }

  /** Device pixels per CSS pixel that the canvas can have at this size. */
  pixelRatioFor(cssWidth: number, cssHeight: number, device: number): number {
    return pixelRatioFor(this.quality, cssWidth, cssHeight, device);
  }

  /** Creates every GL object, or none when it throws. Called again after a restored context. */
  setup() {
    const { gl } = this;
    this.shown = null;
    this.#lastDrawn = 0;
    this.#disc = this.link(DISC_VERTEX, DISC_FRAGMENT);
    try {
      this.setupSolid();
    } catch (error) {
      gl.deleteProgram(this.#disc.program);
      throw error;
    }
    // Those of a lost context are gone with it.
    this.buffers.clear();
    this.#moulds.clear();
    this.#atlases.clear();
    this.#cast = [];
    for (const batch of this.scene.batches) this.sentOf(batch);
  }

  /** The place of a batch on the graphics card, made when it is new. */
  protected sentOf(batch: Batch): Sent {
    const known = this.buffers.get(batch);
    if (known) return known;
    const { gl } = this;
    const vertexArray = gl.createVertexArray();
    gl.bindVertexArray(vertexArray);
    const { mesh, model } = batch;
    const { vertices, elements } = this.#mouldOf(mesh ?? model ?? null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    const attribute = (location: number, size: number, type: GLenum, stride: number, offset: number, divisor = 0) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, type, type === gl.BYTE || type === gl.UNSIGNED_BYTE, stride * 4, offset);
      gl.vertexAttribDivisor(location, divisor);
    };
    if (model) MODEL_LAYOUT.forEach(([location, size, type], i) => attribute(location, size, gl[type], MODEL_FLOATS, i && 8 + 4 * i + (i > 4 ? 4 : 0)));
    else for (const location of [0, 1]) attribute(location, 3, gl.FLOAT, VERTEX_FLOATS, location * 12);
    const instances = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    // A model has its colours in its vertices, and what its group says goes to another place.
    for (let i = 0; i < 6; i++) if (!model || i !== 4) attribute(model && i === 5 ? 10 : i + 2, 4, gl.FLOAT, INSTANCE_FLOATS, i * 16, 1);
    gl.bindVertexArray(null);
    const sent = { vertexArray, instances, data: new Float32Array(0), late: false };
    this.buffers.set(batch, sent);
    return sent;
  }

  /** Sends the triangles of a mesh once. A vertex array is open: an index buffer is bound inside one only, so that the 2D one stays as it is. */
  #mouldOf(mesh: Mesh | Model | null): Mould {
    const known = this.#moulds.get(mesh);
    const revision = mesh && 'revision' in mesh ? mesh.revision : undefined;
    if (known && known.revision === revision) return known;
    const { gl } = this;
    const { vertices, indices } = mesh ?? sharedGeometry();
    const mould = known ?? { vertices: gl.createBuffer(), elements: gl.createBuffer() };
    gl.bindBuffer(gl.ARRAY_BUFFER, mould.vertices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mould.elements);
    if (revision === undefined) {
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    } else {
      if ((mould.vertexBytes ?? -1) < vertices.byteLength) {
        mould.vertexBytes = vertices.buffer.byteLength;
        gl.bufferData(gl.ARRAY_BUFFER, mould.vertexBytes, gl.DYNAMIC_DRAW);
      }
      if ((mould.indexBytes ?? -1) < indices.byteLength) {
        mould.indexBytes = indices.buffer.byteLength;
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mould.indexBytes, gl.DYNAMIC_DRAW);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, indices);
    }
    mould.revision = revision;
    this.#moulds.set(mesh, mould);
    return mould;
  }

  /** The lights at the level of the device, else the simple rendering: when the level or a failure asks for it. Throws when the device refuses both. */
  protected setupSolid() {
    const { gl, quality } = this;
    this.failure = undefined;
    this.#backdrop = null;
    this.#skyTheme = null;
    this.maps = null;
    if (!quality.lit) {
      this.solid = this.link(PLAIN_VERTEX, PLAIN_FRAGMENT);
      return;
    }
    let solid: Program | null = null;
    let backdrop: Program | null = null;
    try {
      solid = this.link(LIT_VERTEX, litFragment(quality));
      backdrop = this.link(BACKDROP_VERTEX, BACKDROP_FRAGMENT);
      if (quality.taps > 0) this.maps = new Maps(gl);
      this.#createGrain();
      this.solid = solid;
      this.#backdrop = backdrop;
    } catch (error) {
      this.failure = error;
      if (solid) gl.deleteProgram(solid.program);
      if (backdrop) gl.deleteProgram(backdrop.program);
      // The simple rendering uses neither, and the 2D renderer counts on the texture unit 0.
      this.maps?.dispose();
      this.maps = null;
      if (this.#grain) gl.deleteTexture(this.#grain);
      this.#grain = null;
      gl.activeTexture(gl.TEXTURE0);
      this.solid = this.link(PLAIN_VERTEX, PLAIN_FRAGMENT);
    }
  }

  protected releaseSolid() {
    const { gl } = this;
    gl.deleteProgram(this.solid.program);
    if (this.#backdrop) gl.deleteProgram(this.#backdrop.program);
    this.maps?.dispose();
    gl.deleteTexture(this.#grain);
    this.#grain = null;
  }

  /** Frees the memory of the graphics card. */
  dispose() {
    const { gl } = this;
    for (const texture of this.#atlases.values()) gl.deleteTexture(texture);
    this.#atlases.clear();
    this.meter.end();
    this.#clock.forget();
    this.releaseSolid();
    gl.deleteProgram(this.#disc.program);
    for (const batch of [...this.buffers.keys()]) this.free(batch);
    for (const mould of this.#moulds.values()) this.#freeMould(mould);
  }

  protected free(batch: Batch) {
    const { gl, buffers } = this, moulds = this.#moulds;
    const { vertexArray, instances } = buffers.get(batch)!;
    gl.deleteVertexArray(vertexArray);
    gl.deleteBuffer(instances);
    buffers.delete(batch);
    const atlas = batch.model?.atlas;
    if (atlas && !this.scene.batches.some(other => other !== batch && other.model?.atlas === atlas)) {
      gl.deleteTexture(this.#atlases.get(atlas) ?? null);
      this.#atlases.delete(atlas);
    }
    const own = batch.mesh ?? batch.model;
    const mould = own && moulds.get(own);
    if (!mould) return;
    this.#freeMould(mould);
    moulds.delete(own);
  }

  #freeMould({ vertices, elements }: Mould) {
    this.gl.deleteBuffer(vertices);
    this.gl.deleteBuffer(elements);
  }

  /** Call it before the first frame of a round, the only one where the quality can go up. Returns true when it has changed. */
  newRound(): boolean {
    this.#lastDrawn = 0;
    return this.meter.begin() && this.changeSolid();
  }

  /** The shaders and the maps of the new level. Returns false for a device that cannot run the lights, whatever the level. */
  protected changeSolid(): boolean {
    if (this.failure !== undefined) return false;
    if (this.gl.isContextLost()) return true; // `setup` follows
    this.releaseSolid();
    this.setupSolid();
    this.shown = null;
    return true;
  }

  /** Call it at each frame of a round, with the time in milliseconds. Returns true when the quality has just gone down. */
  measure(now: number): boolean {
    this.#interval = this.#lastDrawn > 0 ? now - this.#lastDrawn : 0;
    const slower = this.#interval > 0 && this.meter.add(this.#interval, this.#clock.last);
    this.#clock.begin(now);
    this.#lastDrawn = 0;
    return slower && this.changeSolid();
  }

  /** Call it once the whole frame is sent, 2D shapes included. */
  finish() {
    if (this.failure === undefined) this.#clock.end(this.#interval);
  }

  /** Stays bound to its own texture unit. */
  #createGrain() {
    const { gl } = this;
    this.#grain = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + GRAIN_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.#grain);
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(NOISE_SIZE) + 1, gl.RGB8, NOISE_SIZE, NOISE_SIZE);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NOISE_SIZE, NOISE_SIZE, gl.RGB, gl.UNSIGNED_BYTE, (noise ??= buildNoise()));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Takes the next frame, without any drawing. Returns false when it is the same as the last one that was drawn. */
  record(draw: (renderer: Renderer3D) => void, theme: Theme, reducedMotion: boolean): boolean {
    const { scene } = this;
    scene.theme = theme;
    scene.reducedMotion = reducedMotion;
    scene.level = this.failure === undefined ? this.meter.level : 'plain';
    scene.reset();
    draw(scene);

    const { batches, look, camera } = scene;
    for (const batch of scene.dropped.splice(0)) {
      if (this.buffers.has(batch)) this.free(batch);
      this.solids = [];
      this.shown = null;
    }
    const eyesMoved = this.#eyesMoved(camera?.views ?? []);
    let changed = this.#airChanged(look, scene.theme) || eyesMoved;
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      const sent = this.sentOf(batch);
      if (keep(batch, sent)) sent.late = true;
      changed ||= sent.late;
      const revision = batch.model?.revision;
      if (batch.count && revision !== undefined && this.#moulds.get(batch.model!)?.revision !== revision) changed = true;
      const joints = batch.model?.joints;
      if (batch.count && joints && (sent.joints?.length !== joints.length || differs(sent.joints, joints))) {
        if (sent.joints?.length === joints.length) sent.joints.set(joints);
        else sent.joints = joints.slice();
        changed = true;
      }
    }
    const { shown } = this;
    return changed || !shown || shown.look !== look || shown.theme !== theme || shown.camera !== (camera !== null);
  }

  /** A game may write new numbers in the background and the fog of the same look: a sky that gets darker, a mist that comes. */
  #airChanged(look: SceneLook | undefined, theme: Theme): boolean {
    const { air } = this;
    // As new at each frame: the numbers of the same look may have changed.
    this.#skyTheme = null;
    const behind = this.#colorBehind(look, theme);
    const fog = look?.fog;
    const color = fog?.color ?? behind;
    const lamps = look?.lamps ?? NO_LAMPS;
    let changed = false;
    for (let i = 0; i < AIR_FLOATS; i++) {
      const lamp = i < 9 ? undefined : lamps[i < 16 ? 0 : 1];
      const part = (i - 9) % 7;
      const value = i < 3 ? behind[i] : i < 6 ? color[i - 3] : i === 6 ? fog?.near ?? 0 : i === 7 ? fog?.far ?? 0 : i === 8 ? look?.shadows ?? 0
        : !lamp ? 0 : part < 3 ? lamp.at[part] : part < 6 ? lamp.color[part - 3] : lamp.reach;
      if (air[i] === value) continue;
      air[i] = value;
      changed = true;
    }
    // The backdrop is made from the background. As above, `shown` is kept until a frame is drawn.
    if (changed) this.#lookFor = this.shown = null;
    return changed;
  }

  #eyesMoved(views: readonly EyeView[]): boolean {
    let moved = this.#eyes.length !== views.length * EYE_FLOATS;
    if (moved) this.#eyes = new Float32Array(views.length * EYE_FLOATS);
    const eyes = this.#eyes;
    let to = 0;
    const put = (value: number) => {
      if (eyes[to] !== Math.fround(value)) moved = true;
      eyes[to++] = value;
    };
    for (const { projection, view, area } of views) {
      for (let i = 0; i < 16; i++) put(projection[i]);
      for (let i = 0; i < 16; i++) put(view[i]);
      put(area.x);
      put(area.y);
      put(area.width);
      put(area.height);
    }
    // Kept until a frame is drawn: the caller may drop this one.
    if (moved) this.shown = null;
    return moved;
  }

  /** Clears the canvas and draws the frame of the last `record`. `width` and `height` are the size of the drawing buffer. */
  draw(width: number, height: number, now: number, place: Placement) {
    const { scene } = this;
    const { batches, camera, look, theme } = scene;
    let moved = false;
    for (let i = 0; i < batches.length; i++) {
      if (!this.send(batches[i], this.sentOf(batches[i])) || !isSolid(batches[i])) continue;
      moved = true;
      this.#stale ||= !!batches[i].fixed;
    }
    if (this.solids.length === 0 || moved) this.solids = batches.filter(isSolid);
    this.shown = { look, theme, camera: camera !== null };
    this.#lastDrawn = now;
    if (camera) {
      this.chooseMood(look, theme, look?.follows ? headingOf(camera.views[0]) : 0);
      // Before the canvas is cleared: a phone loses time when it leaves a picture half drawn.
      this.throwShadows(moved, look, camera);
      this.setLook(look, theme, width, height, place);
    }
    this.paint(width, height, place);
  }

  protected throwShadows(moved: boolean, look: SceneLook | undefined, camera: Camera) {
    const change = this.#chooseCasters(moved, look?.shadows ?? 0);
    if (this.maps && (look?.stage || findStage(this.#stage, this.#casters, camera))) {
      this.maps.update(look?.stage ?? this.#stage, this.lights.key, change, this.#layered, this.drawCasters);
    }
  }

  /** Under the backdrop it is never seen. The simple rendering has no backdrop: this colour is its whole sky. */
  #colorBehind(look: SceneLook | undefined, theme: Theme): Color {
    if (this.#backdrop) return look?.background ?? theme.background;
    if (this.#skyLook !== look || this.#skyTheme !== theme) {
      this.#skyLook = look;
      this.#skyTheme = theme;
      skyColorOf(look, theme, this.#sky);
    }
    return this.#sky;
  }

  /** The whole picture, once the maps and the uniforms are ready. */
  protected paint(width: number, height: number, place: Placement, { batches, camera, look, theme }: Recorded = this.scene) {
    const { gl } = this;
    const background = this.#colorBehind(look, theme);
    gl.clearColor(background[0], background[1], background[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!camera) return;

    if (this.#backdrop) {
      gl.viewport(0, 0, width, height);
      gl.disable(gl.BLEND);
      gl.useProgram(this.#backdrop.program);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    this.drawBatches(width, height, place, batches, camera.views);
  }

  protected drawBatches(width: number, height: number, place: Placement, batches: readonly Batch[], views: readonly EyeView[]) {
    const { gl } = this;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    for (let i = 0; i < views.length; i++) this.#drawView(views[i], width, height, place, batches);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
  }

  /** Sends the instances that have changed, and says whether they had. */
  protected send({ data, count }: Batch, buffer: Sent): boolean {
    if (!buffer.late) return false;
    const { gl } = this;
    const length = count * INSTANCE_FLOATS;
    buffer.late = false;
    if (length === 0) return true;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer.instances);
    // A new store each time: the card may still be reading the one of the last frame.
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, length);
    return true;
  }

  /** What throws shadows: the models alone, as soon as there is one. Says which of their shadows are to be drawn again. */
  #chooseCasters(moved: boolean, moment: number): number {
    const { solids } = this, cast = this.#cast;
    let count = 0;
    let fixed = 0;
    let change = this.#moment === moment ? NOTHING : MOVERS;
    for (let i = 0; i < solids.length; i++) {
      const batch = solids[i];
      if (!batch.model || batch.count === 0) continue;
      if (batch.fixed) fixed++;
      if (cast[count] !== batch) change = Math.max(change, batch.fixed || cast[count]?.fixed ? ALL : MOVERS);
      cast[count++] = batch;
    }
    for (let i = count; i < cast.length; i++) change = Math.max(change, cast[i].fixed ? ALL : MOVERS);
    this.#moment = moment;
    cast.length = count;
    if (count === 0) change = moved ? ALL : NOTHING;
    const layered = fixed > 0 && fixed < count;
    if (change && (this.#stale || layered !== this.#layered)) change = ALL;
    if (change === ALL) this.#stale = false;
    this.#layered = layered;
    return change;
  }

  get #casters() {
    return this.#cast.length > 0 ? this.#cast : this.solids;
  }

  /** The opaque instances that throw a shadow, with the current program. */
  protected readonly drawCasters = (part: Part) => {
    const casters = this.#casters;
    for (let i = 0; i < casters.length; i++) if (part === 'all' || (part === 'fixed') === !!casters[i].fixed) this.drawBatch(casters[i]);
  };

  protected drawBatch(batch: Batch, program?: Program) {
    if (batch.count === 0) return;
    const { gl } = this;
    const { atlas, joints } = batch.model ?? {};
    if (program?.at.modelAtlas && atlas) {
      gl.activeTexture(gl.TEXTURE0 + MODEL_ATLAS_UNIT);
      const cached = this.#atlases.get(atlas);
      const texture = cached ?? gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (!cached) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
        gl.generateMipmap(gl.TEXTURE_2D);
        this.#atlases.set(atlas, texture);
      }
      gl.activeTexture(gl.TEXTURE0);
    }
    if (joints && program?.at.joints) gl.uniformMatrix3x4fv(program.at.joints, false, joints);
    const { first, count } = trianglesOf(batch);
    gl.bindVertexArray(this.sentOf(batch).vertexArray);
    if (batch.model?.revision !== undefined) this.#mouldOf(batch.model);
    gl.drawElementsInstanced(gl.TRIANGLES, count, batch.model ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, first * 2, batch.count);
  }

  #drawView(eye: EyeView, width: number, height: number, place: Placement, batches: readonly Batch[]) {
    const { gl, scene } = this;
    const { area } = eye;
    const left = place.left + Math.round(area.x * place.scale);
    const right = place.left + Math.round((area.x + area.width) * place.scale);
    const top = place.top + Math.round(area.y * place.scale);
    const bottom = place.top + Math.round((area.y + area.height) * place.scale);
    // Where the area touches the side of the box, the scene goes on a little on the rest of the canvas, and melts away there.
    // Inside the box, for instance above the buttons of the game, it stops sharply. A whole scene goes on to the sides of the canvas.
    const whole = scene.look?.whole === true;
    const passage = whole ? width + height : Math.max(1, Math.round(PASSAGE * Math.min(right - left, bottom - top)));
    const x0 = area.x > 0 ? left : Math.max(0, left - passage);
    const x1 = area.x + area.width < scene.width ? right : Math.min(width, right + passage);
    const y0 = area.y > 0 ? top : Math.max(0, top - passage);
    const y1 = area.y + area.height < scene.height ? bottom : Math.min(height, bottom + passage);
    gl.viewport(x0, height - y1, x1 - x0, y1 - y0);
    widen(this.#wide, eye.projection, [x0, height - y1, x1, height - y0], [left, height - bottom, right, height - top]);
    const [x, y, z, w] = eyeOf(this.#eye, eye);
    for (const { program, at } of [this.#disc, this.solid]) {
      gl.useProgram(program);
      gl.uniformMatrix4fv(at.view, false, eye.view);
      gl.uniformMatrix4fv(at.projection, false, this.#wide);
      gl.uniform4f(at.eye, x, y, z, w);
      gl.uniform4f(at.box, whole ? 0 : left, whole ? 0 : height - bottom, whole ? width : right, whole ? height : height - top);
      gl.uniform1f(at.melt, 1 / passage);
    }
    gl.uniform1i(this.solid.at.modelAtlas ?? null, MODEL_ATLAS_UNIT);

    let disc = false;
    let blended = false;
    gl.disable(gl.BLEND);
    for (const batch of batches) {
      const { shape, translucent, count } = batch;
      if (count === 0) continue;
      if (translucent && !blended) {
        // Blended shapes are hidden by the opaque ones, but hide nothing themselves.
        blended = true;
        gl.enable(gl.BLEND);
        gl.depthMask(false);
      }
      const shadow = shape === 'shadow';
      if (shadow !== disc) {
        disc = shadow;
        gl.useProgram((disc ? this.#disc : this.solid).program);
        if (disc) {
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(-1, -2); // a shadow lies exactly on its surface
        } else gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      this.drawBatch(batch, disc ? undefined : this.solid);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.BLEND);
    gl.depthMask(true);
  }

  protected chooseMood(look: SceneLook | undefined, theme: Theme, heading: number) {
    const known = this.#lookFor?.look === look && this.#lookFor?.theme === theme;
    if (known && this.#heading === heading) return;
    if (!known) {
      this.#lookFor = { look, theme };
      this.#mood = moodOf(look);
      this.#behind = backdropOf(look, theme);
    }
    this.#heading = heading;
    const { key, rim, window } = this.#mood;
    const turn = ({ direction }: { direction: Vec3 }) => turned(unit(direction), heading);
    this.lights = { key: turn(key), rim: turn(rim), window: turn(window) };
  }

  /** Sets every uniform that stays the same for all the eyes of a frame. A program ignores those it does not have. */
  protected setLook(look: SceneLook | undefined, theme: Theme, width: number, height: number, place: Placement) {
    this.#setFog(this.#disc, look, theme);
    setLightPlace(this.gl, this.#disc.at, this.maps?.fit ?? NO_FIT);
    // Beside models, what moves has no other shadow than its disc.
    this.gl.uniform1f(this.#disc.at.mapped, this.maps && this.#cast.length === 0 ? 1 : 0);
    // Without the maps, the discs at least say where the light comes from.
    const [x, y, z] = this.lights.key;
    const drift = this.#backdrop && !this.maps ? -0.15 / Math.max(y, 0.4) : 0;
    this.gl.uniform2f(this.#disc.at.drift, x * drift, z * drift);
    this.#setFog(this.solid, look, theme);
    if (!this.#backdrop) {
      const { gl, solid: { at } } = this;
      const light = look?.mood ? this.lights.key : unit(look?.light ?? DEFAULT_LIGHT);
      gl.uniform3f(at.light, light[0], light[1], light[2]);
      gl.uniform1f(at.ambient, look?.ambient ?? DEFAULT_AMBIENT);
      const [r, g, b] = this.#colorBehind(look, theme);
      gl.uniform3f(at.behind, r, g, b);
      return;
    }
    this.#setMood();
    this.#setLamp(look);
    setLightPlace(this.gl, this.solid.at, this.maps?.fit ?? NO_FIT);
    if (this.maps) this.#setMaps(this.maps);
    this.#setScreen(this.solid, width, height);
    this.#setScreen(this.#backdrop, width, height);
    this.#setRoom(this.#backdrop, place);
  }

  /** The lit program is the current one. */
  #setLamp(look: SceneLook | undefined) {
    const { gl, solid: { at } } = this, heading = this.#heading, numbers = this.#lampNumbers;
    const lamps = look?.lamps ?? (look?.lamp ? [look.lamp] : NO_LAMPS);
    numbers.fill(0);
    for (let i = 0; i < Math.min(2, lamps.length); i++) {
      const { at: place, color, reach } = lamps[i];
      numbers.set(turned(place, heading), i * 4);
      numbers[i * 4 + 3] = 1 / reach;
      numbers.set(color, 8 + i * 3);
    }
    gl.uniform4fv(at.lamp, numbers, 0, 8);
    gl.uniform3fv(at.lampColor, numbers, 8, 6);
  }

  /** The window and the lights of the room. The program is the current one. */
  #setRoom({ at }: Program, { left, top, scale }: Placement) {
    const { gl } = this, { window, lights = [] } = this.#behind, halos = this.#halos, haloColors = this.#haloColors;
    gl.uniform3f(at.viewPlace, left, top, scale);
    gl.uniform4f(at.pane, window?.x ?? 0, window?.y ?? 0, window?.halfWidth ?? 0, window?.halfHeight ?? 1);
    for (const [name, [r, g, b]] of [['paneTop', window?.top ?? NONE], ['paneBottom', window?.bottom ?? NONE]] as const) gl.uniform3f(at[name], r, g, b);
    halos.fill(0);
    haloColors.fill(0);
    for (let i = 0; i < Math.min(lights.length, BACKDROP_LIGHTS); i++) {
      const { x, y, radius, color, soft } = lights[i];
      halos.set([x, y, 1 / radius, soft ? 1 : 0], i * 4);
      haloColors.set([...color, 0], i * 4);
    }
    gl.uniform4fv(at.halos, halos);
    gl.uniform4fv(at.haloColors, haloColors);
  }

  #setFog({ program, at }: Program, look: SceneLook | undefined, theme: Theme) {
    const { gl } = this;
    const fog = look?.fog;
    const plain = this.#colorBehind(look, theme);
    const color = fog?.color ?? plain;
    gl.useProgram(program);
    gl.uniform2f(at.fog, fog ? fog.near : 0, fog ? 1 / (fog.far - fog.near) : 0);
    // Without a colour of its own, the scene melts into the backdrop: alpha 0 says so to the lit shader.
    if (this.#backdrop) gl.uniform4f(at.fogColor, color[0], color[1], color[2], fog?.color ? 1 : 0);
    else gl.uniform3f(at.fogColor, color[0], color[1], color[2]);
  }

  /** The lit program is the current one. */
  #setMaps({ fit: { heightFrom, heightSide, low, range }, shadowTexel, heightTexel }: Maps) {
    const { gl, solid: { at } } = this, { key, shadow, occlusion: { radius, strength } } = this.#mood;
    /** Level of the height map where one point is as wide as this. */
    const level = (metres: number) => Math.min(6, Math.max(0, Math.log2(metres / heightTexel)));
    gl.uniform1i(at.shadowMap, Maps.SHADOW_UNIT);
    gl.uniform1i(at.heights, Maps.HEIGHT_UNIT);
    gl.uniform1f(at.shadowTexel, shadowTexel);
    gl.uniform1f(at.softness, Math.max(key.soft, 1.5 * shadowTexel));
    gl.uniform1f(at.shadowDepth, shadow);
    gl.uniform4f(at.heightBox, heightFrom[0], heightFrom[1], 1 / heightSide, low);
    gl.uniform1f(at.heightRange, range);
    gl.uniform4f(at.corner, radius, strength, level(radius * 0.6), level(radius * 1.1));
  }

  /** The lit program is the current one. */
  #setMood() {
    const { gl, lights, solid: { at } } = this, { key, pool, sky, bounce, rim, window, haze, shine } = this.#mood;
    const set = (name: string, [x, y, z]: Vec3) => gl.uniform3f(at[name], x, y, z);
    set('keyDir', lights.key);
    set('keyColor', key.color);
    set('sky', sky);
    set('bounce', bounce);
    set('rimDir', lights.rim);
    set('rimColor', rim.color);
    set('windowDir', lights.window);
    set('windowColor', window.color);
    gl.uniform2f(at.windowEdge, window.outer, window.inner);
    gl.uniform4fv(at.materials, this.#surfaces);
    gl.uniform1i(at.grain, GRAIN_UNIT);
    gl.uniform3f(at.pool, pool?.full ?? FAR_AWAY, pool ? 1 / (pool.end - pool.full) : 1, pool?.rest ?? 1);
    const [r, g, b] = haze?.color ?? NONE;
    gl.uniform4f(at.haze, r, g, b, haze?.density ?? 0);
    const [sunR, sunG, sunB] = haze?.sun ?? NONE;
    gl.uniform4f(at.hazeSun, sunR, sunG, sunB, haze?.start ?? 0);
    gl.uniform1f(at.hazeMost, haze?.most ?? 0);
    gl.uniform1f(at.shine, shine);
  }

  #setScreen({ program, at }: Program, width: number, height: number) {
    const { gl } = this, mood = this.#mood, { top, middle, bottom, horizon, glow, light } = this.#behind;
    gl.useProgram(program);
    gl.uniform2f(at.canvasSize, width, height);
    gl.uniform1f(at.exposure, mood.exposure);
    gl.uniform1f(at.saturation, mood.saturation);
    gl.uniform1f(at.vignette, mood.vignette);
    gl.uniform3f(at.backTop, top[0], top[1], top[2]);
    gl.uniform3f(at.backMiddle, middle[0], middle[1], middle[2]);
    gl.uniform3f(at.backBottom, bottom[0], bottom[1], bottom[2]);
    gl.uniform2f(at.backShape, horizon, light ? 1 : 0);
    gl.uniform4f(at.glow, glow?.x ?? 0, glow?.y ?? 0, glow ? 1 / glow.radius : 1, glow ? 1 : 0);
    const [r, g, b] = glow?.color ?? NONE;
    gl.uniform3f(at.glowColor, r, g, b);
  }

  /** A renderer can specialize the generated programs for its own materials. */
  protected extendShaders(vertex: string, fragment: string): [string, string] {
    return [vertex, fragment];
  }

  protected link(vertex: string, fragment: string): Program {
    [vertex, fragment] = this.extendShaders(...atlasShaders(vertex, fragment));
    const program = link(this.gl, vertex, fragment);
    const at: Record<string, WebGLUniformLocation | null> = {};
    for (const [, name] of (vertex + fragment).matchAll(/^uniform \w+ (\w+)(?:\[\d+\])?;/gm)) at[name] = this.gl.getUniformLocation(program, name);
    return { program, at };
  }
}
