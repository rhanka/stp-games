import { link } from '../gl/program';
import type { Theme } from '../gl/types';
import { VERTEX_FLOATS } from './geometry';
import { buildNoise, NOISE_SIZE, surfaceTable } from './materials';
import { invert, multiply } from './matrix';
import { backdropOf, type Behind, type Mood, moodOf, unit } from './moods';
import { type Quality, QUALITIES, QualityMeter } from './quality';
import { type Batch, INSTANCE_FLOATS, Scene, type SceneInit, sharedGeometry } from './scene';
import { createFit, emptyBox, findStage, Maps } from './shadows';
import {
  BACKDROP_FRAGMENT, BACKDROP_VERTEX, DISC_FRAGMENT, DISC_VERTEX, LIT_VERTEX, litFragment, PLAIN_FRAGMENT, PLAIN_VERTEX,
} from './shaders';
import type { Area, EyeView, Mat4, Renderer3D, SceneLook, Vec3 } from './types';

const DEFAULT_LIGHT: Vec3 = [-0.45, 0.8, 0.4];
const DEFAULT_AMBIENT = 0.55;
const NONE: Vec3 = [0, 0, 0];
const NO_FIT = createFit();
const INSTANCE_LAYOUT = [4, 4, 4, 4, 4, 4];
const GRAIN_UNIT = 3;

/** Two matrices and an area. */
const EYE_FLOATS = 36;
let noise: Uint8Array | null = null;
/** No limit in a uniform. */
const FAR_AWAY = 1e6;

/** Copies the instances of a batch when they differ from the last ones, and says whether they did. */
function keep({ data, count }: Batch, buffer: Sent): boolean {
  const length = count * INSTANCE_FLOATS;
  if (buffer.data.length !== length) {
    buffer.data = data.slice(0, length);
    return true;
  }
  let same = 0;
  while (same < length && buffer.data[same] === data[same]) same++;
  if (same === length) return false;
  buffer.data.set(data.subarray(0, length));
  return true;
}

interface Program {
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
interface Sent {
  vertexArray: WebGLVertexArrayObject;
  instances: WebGLBuffer;
  data: Float32Array;
  late: boolean;
}

/** Where the box of the game lies on the canvas, in pixels. The rest of the canvas is around it. */
export interface Placement {
  readonly left: number;
  readonly top: number;
  /** Pixels per logical unit. */
  readonly scale: number;
}

/** The passage from the scene to what is behind it, outside the box: a share of the smaller side of the box. */
const PASSAGE = 0.12;

/** Draws a `Scene` on the context of the 2D renderer, which then restores its own program and buffers. */
export class SceneRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly scene: Scene;
  /** Why the lights cannot be shown on this device: the scene is then drawn with the simple rendering. */
  failure: unknown;
  private solid!: Program;
  private disc!: Program;
  /** Null with the simple rendering. */
  private backdrop: Program | null = null;
  private mood!: Mood;
  private behind!: Behind;
  /** What `mood` and `behind` were made from. */
  private lookFor: { look: SceneLook | undefined; theme: Theme } | null = null;
  private readonly eye = new Float64Array(4);
  private readonly wide: Mat4 = new Float32Array(16);
  private maps: Maps | null = null;
  private readonly surfaces = surfaceTable();
  private readonly stage = emptyBox();
  private readonly solids: Batch[];
  /** In the order of `scene.batches`. */
  private buffers: Sent[] = [];
  private meshes: WebGLBuffer | null = null;
  private elements: WebGLBuffer | null = null;
  private grain: WebGLTexture | null = null;
  private readonly meter = new QualityMeter();
  /** Time of the last frame that was drawn, or 0 when the one before was not. */
  private lastDrawn = 0;
  /** Matrices and areas of the last frame, then its look and its theme. */
  private eyes = new Float32Array(0);
  private shown: { look: SceneLook | undefined; theme: Theme; camera: boolean } | null = null;

  /** The context needs a depth buffer. */
  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    this.gl = gl;
    this.scene = new Scene(init);
    this.solids = this.scene.batches.filter(({ shape, translucent }) => !translucent && shape !== 'shadow');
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

  /** What the device can afford now. */
  get quality(): Quality {
    return QUALITIES[this.meter.level];
  }

  /** Creates every GL object, or none when it throws. Called again after a restored context. */
  setup() {
    const { gl } = this;
    this.shown = null;
    this.lastDrawn = 0;
    this.disc = this.link(DISC_VERTEX, DISC_FRAGMENT);
    try {
      this.setupSolid();
    } catch (error) {
      gl.deleteProgram(this.disc.program);
      throw error;
    }
    const { vertices, indices } = sharedGeometry();
    const meshes = (this.meshes = gl.createBuffer());
    gl.bindBuffer(gl.ARRAY_BUFFER, meshes);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    // An index buffer is bound inside a vertex array only, so that the 2D one stays as it is.
    const elements = (this.elements = gl.createBuffer());
    this.buffers = this.scene.batches.map((_, i) => {
      const vertexArray = gl.createVertexArray();
      gl.bindVertexArray(vertexArray);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
      if (i === 0) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshes);
      for (const location of [0, 1]) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 3, gl.FLOAT, false, VERTEX_FLOATS * 4, location * 12);
      }
      const instances = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      let offset = 0;
      INSTANCE_LAYOUT.forEach((size, index) => {
        gl.enableVertexAttribArray(index + 2);
        gl.vertexAttribPointer(index + 2, size, gl.FLOAT, false, INSTANCE_FLOATS * 4, offset * 4);
        gl.vertexAttribDivisor(index + 2, 1);
        offset += size;
      });
      return { vertexArray, instances, data: new Float32Array(0), late: false };
    });
    gl.bindVertexArray(null);
  }

  /** The lights at the level of the device, else the simple rendering. Throws when the device refuses both. */
  private setupSolid() {
    const { gl, quality } = this;
    this.failure = undefined;
    this.backdrop = null;
    this.maps = null;
    let solid: Program | null = null;
    let backdrop: Program | null = null;
    try {
      solid = this.link(LIT_VERTEX, litFragment(quality));
      backdrop = this.link(BACKDROP_VERTEX, BACKDROP_FRAGMENT);
      if (quality.taps > 0) this.maps = new Maps(gl);
      this.createGrain();
      this.solid = solid;
      this.backdrop = backdrop;
    } catch (error) {
      this.failure = error;
      if (solid) gl.deleteProgram(solid.program);
      if (backdrop) gl.deleteProgram(backdrop.program);
      this.solid = this.link(PLAIN_VERTEX, PLAIN_FRAGMENT);
    }
  }

  private releaseSolid() {
    const { gl } = this;
    gl.deleteProgram(this.solid.program);
    if (this.backdrop) gl.deleteProgram(this.backdrop.program);
    this.maps?.dispose();
    gl.deleteTexture(this.grain);
    this.grain = null;
  }

  /** Frees the memory of the graphics card. */
  dispose() {
    const { gl } = this;
    this.meter.end();
    this.releaseSolid();
    gl.deleteProgram(this.disc.program);
    for (const { vertexArray, instances } of this.buffers) {
      gl.deleteVertexArray(vertexArray);
      gl.deleteBuffer(instances);
    }
    gl.deleteBuffer(this.meshes);
    gl.deleteBuffer(this.elements);
  }

  /** Call it at each frame of a round, with the time in milliseconds. Returns true when the quality has just gone down. */
  measure(now: number): boolean {
    const slower = this.lastDrawn > 0 && this.meter.add(now - this.lastDrawn);
    this.lastDrawn = 0;
    if (!slower || this.failure !== undefined) return false;
    this.releaseSolid();
    this.setupSolid();
    this.shown = null;
    return true;
  }

  /** Stays bound to its own texture unit. */
  private createGrain() {
    const { gl } = this;
    this.grain = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + GRAIN_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.grain);
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(NOISE_SIZE) + 1, gl.RGB8, NOISE_SIZE, NOISE_SIZE);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NOISE_SIZE, NOISE_SIZE, gl.RGB, gl.UNSIGNED_BYTE, (noise ??= buildNoise()));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Takes the next frame, without any drawing. Returns false when it is the same as the last one that was drawn. */
  record(draw: (renderer: Renderer3D) => void, theme: Theme, reducedMotion: boolean): boolean {
    const { scene, buffers } = this;
    scene.theme = theme;
    scene.reducedMotion = reducedMotion;
    scene.reset();
    draw(scene);

    const { batches, look, camera } = scene;
    let changed = this.eyesMoved(camera?.views ?? []);
    for (let i = 0; i < batches.length; i++) {
      if (keep(batches[i], buffers[i])) buffers[i].late = true;
      changed ||= buffers[i].late;
    }
    const { shown } = this;
    return changed || !shown || shown.look !== look || shown.theme !== theme || shown.camera !== (camera !== null);
  }

  private eyesMoved(views: readonly EyeView[]): boolean {
    let moved = this.eyes.length !== views.length * EYE_FLOATS;
    if (moved) this.eyes = new Float32Array(views.length * EYE_FLOATS);
    const { eyes } = this;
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
    const { gl, scene, buffers } = this;
    const { batches, camera, look, theme } = scene;
    let moved = false;
    for (let i = 0; i < batches.length; i++) if (this.send(batches[i], buffers[i]) && this.solids.includes(batches[i])) moved = true;
    this.shown = { look, theme, camera: camera !== null };
    this.lastDrawn = now;
    if (camera) {
      this.chooseMood(look, theme);
      // Before the canvas is cleared: a phone loses time when it leaves a picture half drawn.
      if (this.maps && (look?.stage || findStage(this.stage, this.solids, camera))) {
        this.maps.update(look?.stage ?? this.stage, this.mood.key.direction, moved, this.drawSolids);
      }
      this.setLook(look, theme, width, height);
    }

    const background = look?.background ?? theme.background;
    gl.clearColor(background[0], background[1], background[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!camera) return;

    if (this.backdrop) {
      gl.viewport(0, 0, width, height);
      gl.disable(gl.BLEND);
      gl.useProgram(this.backdrop.program);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    for (let i = 0; i < camera.views.length; i++) this.drawView(camera.views[i], width, height, place);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
  }

  /** Sends the instances that have changed, and says whether they had. */
  private send({ data, count }: Batch, buffer: Sent): boolean {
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

  /** Every opaque instance, with the current program. */
  private readonly drawSolids = () => {
    const { gl, scene: { batches }, buffers } = this;
    const { ranges } = sharedGeometry();
    for (let i = 0; i < batches.length; i++) {
      const { shape, count } = batches[i];
      if (count === 0 || !this.solids.includes(batches[i])) continue;
      gl.bindVertexArray(buffers[i].vertexArray);
      gl.drawElementsInstanced(gl.TRIANGLES, ranges[shape].count, gl.UNSIGNED_SHORT, ranges[shape].first * 2, count);
    }
  };

  private drawView(eye: EyeView, width: number, height: number, place: Placement) {
    const { gl, scene, buffers } = this;
    const { area } = eye;
    const left = place.left + Math.round(area.x * place.scale);
    const right = place.left + Math.round((area.x + area.width) * place.scale);
    const top = place.top + Math.round(area.y * place.scale);
    const bottom = place.top + Math.round((area.y + area.height) * place.scale);
    // Where the area touches the side of the box, the scene goes on a little on the rest of the canvas, and melts away there.
    // Inside the box, for instance above the buttons of the game, it stops sharply.
    const passage = Math.max(1, Math.round(PASSAGE * Math.min(right - left, bottom - top)));
    const x0 = area.x > 0 ? left : Math.max(0, left - passage);
    const x1 = area.x + area.width < scene.width ? right : Math.min(width, right + passage);
    const y0 = area.y > 0 ? top : Math.max(0, top - passage);
    const y1 = area.y + area.height < scene.height ? bottom : Math.min(height, bottom + passage);
    gl.viewport(x0, height - y1, x1 - x0, y1 - y0);
    widen(this.wide, eye.projection, [x0, height - y1, x1, height - y0], [left, height - bottom, right, height - top]);
    for (const program of [this.disc, this.solid]) {
      this.setEye(program, eye, this.wide);
      gl.uniform4f(program.at.box, left, height - bottom, right, height - top);
      gl.uniform1f(program.at.melt, 1 / passage);
    }

    const { ranges } = sharedGeometry();
    let current: 'solid' | 'shadow' | 'glass' = 'solid';
    gl.disable(gl.BLEND);
    for (let i = 0; i < scene.batches.length; i++) {
      const { shape, translucent, count } = scene.batches[i];
      if (count === 0) continue;
      const kind = shape === 'shadow' ? 'shadow' : translucent ? 'glass' : 'solid';
      if (kind !== current) {
        // Blended shapes are hidden by the opaque ones, but hide nothing themselves.
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        if (kind === 'shadow') {
          gl.useProgram(this.disc.program);
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(-1, -2); // a shadow lies exactly on its surface
        } else {
          gl.useProgram(this.solid.program);
          gl.disable(gl.POLYGON_OFFSET_FILL);
        }
        current = kind;
      }
      gl.bindVertexArray(buffers[i].vertexArray);
      gl.drawElementsInstanced(gl.TRIANGLES, ranges[shape].count, gl.UNSIGNED_SHORT, ranges[shape].first * 2, count);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.BLEND);
    gl.depthMask(true);
  }

  private setEye({ program, at }: Program, eye: EyeView, projection: Mat4) {
    const { gl } = this;
    gl.useProgram(program);
    gl.uniformMatrix4fv(at.view, false, eye.view);
    gl.uniformMatrix4fv(at.projection, false, projection);
    const [x, y, z, w] = eyeOf(this.eye, eye);
    gl.uniform4f(at.eye, x, y, z, w);
  }

  private chooseMood(look: SceneLook | undefined, theme: Theme) {
    if (this.lookFor?.look === look && this.lookFor?.theme === theme) return;
    this.lookFor = { look, theme };
    this.mood = moodOf(look);
    this.behind = backdropOf(look, theme);
  }

  /** Sets every uniform that stays the same for all the eyes of a frame. A program ignores those it does not have. */
  private setLook(look: SceneLook | undefined, theme: Theme, width: number, height: number) {
    this.setFog(this.disc, look, theme);
    this.setShadowPlace(this.disc);
    this.gl.uniform1f(this.disc.at.mapped, this.maps ? 1 : 0);
    // Without the maps, the discs at least say where the light comes from.
    const [x, y, z] = unit(this.mood.key.direction);
    const drift = this.backdrop && !this.maps ? -0.15 / Math.max(y, 0.4) : 0;
    this.gl.uniform2f(this.disc.at.drift, x * drift, z * drift);
    this.setFog(this.solid, look, theme);
    if (!this.backdrop) {
      const { gl, solid: { at } } = this;
      const light = unit(look?.light ?? DEFAULT_LIGHT);
      gl.uniform3f(at.light, light[0], light[1], light[2]);
      gl.uniform1f(at.ambient, look?.ambient ?? DEFAULT_AMBIENT);
      const [r, g, b] = look?.background ?? theme.background;
      gl.uniform3f(at.behind, r, g, b);
      return;
    }
    this.setMood();
    this.setShadowPlace(this.solid);
    if (this.maps) this.setMaps(this.maps);
    this.setScreen(this.solid, width, height);
    this.setScreen(this.backdrop, width, height);
  }

  private setFog({ program, at }: Program, look: SceneLook | undefined, theme: Theme) {
    const { gl } = this;
    const fog = look?.fog;
    const plain = look?.background ?? theme.background;
    const color = fog?.color ?? plain;
    gl.useProgram(program);
    gl.uniform2f(at.fog, fog ? fog.near : 0, fog ? 1 / (fog.far - fog.near) : 0);
    // Without a colour of its own, the scene melts into the backdrop: alpha 0 says so to the lit shader.
    if (this.backdrop) gl.uniform4f(at.fogColor, color[0], color[1], color[2], fog?.color ? 1 : 0);
    else gl.uniform3f(at.fogColor, color[0], color[1], color[2]);
  }

  private setShadowPlace({ at }: Program) {
    const { gl } = this;
    const { axes, shadowFrom, shadowScale } = this.maps?.fit ?? NO_FIT;
    gl.uniformMatrix3fv(at.lightAxes, false, axes);
    gl.uniform3f(at.shadowFrom, shadowFrom[0], shadowFrom[1], shadowFrom[2]);
    gl.uniform3f(at.shadowScale, shadowScale[0], shadowScale[1], shadowScale[2]);
  }

  /** The lit program is the current one. */
  private setMaps({ fit: { heightFrom, heightSide, low, range }, shadowTexel, heightTexel }: Maps) {
    const { gl, mood: { key, shadow, occlusion: { radius, strength } }, solid: { at } } = this;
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
  private setMood() {
    const { gl, mood: { key, pool, sky, bounce, rim, window, haze, shine }, solid: { at } } = this;
    const set = (name: string, [x, y, z]: Vec3) => gl.uniform3f(at[name], x, y, z);
    set('keyDir', unit(key.direction));
    set('keyColor', key.color);
    set('sky', sky);
    set('bounce', bounce);
    set('rimDir', unit(rim.direction));
    set('rimColor', rim.color);
    set('windowDir', unit(window.direction));
    set('windowColor', window.color);
    gl.uniform2f(at.windowEdge, window.outer, window.inner);
    gl.uniform4fv(at.materials, this.surfaces);
    gl.uniform1i(at.grain, GRAIN_UNIT);
    gl.uniform3f(at.pool, pool?.full ?? FAR_AWAY, pool ? 1 / (pool.end - pool.full) : 1, pool?.rest ?? 1);
    const [r, g, b] = haze?.color ?? NONE;
    gl.uniform4f(at.haze, r, g, b, haze?.density ?? 0);
    const [sunR, sunG, sunB] = haze?.sun ?? NONE;
    gl.uniform4f(at.hazeSun, sunR, sunG, sunB, haze?.start ?? 0);
    gl.uniform1f(at.hazeMost, haze?.most ?? 0);
    gl.uniform1f(at.shine, shine);
  }

  private setScreen({ program, at }: Program, width: number, height: number) {
    const { gl, mood, behind: { top, middle, bottom, horizon, glow, light } } = this;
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

  private link(vertex: string, fragment: string): Program {
    const program = link(this.gl, vertex, fragment);
    const at: Record<string, WebGLUniformLocation | null> = {};
    for (const [, name] of (vertex + fragment).matchAll(/^uniform \w+ (\w+)(?:\[\d+\])?;/gm)) at[name] = this.gl.getUniformLocation(program, name);
    return { program, at };
  }
}
