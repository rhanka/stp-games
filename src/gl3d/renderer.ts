import { link } from '../gl/program';
import type { Theme } from '../gl/types';
import { VERTEX_FLOATS } from './geometry';
import { invert, multiply } from './matrix';
import { backdropOf, type Behind, type Mood, moodOf, unit } from './moods';
import { INSTANCE_FLOATS, Scene, type SceneInit, sharedGeometry } from './scene';
import {
  BACKDROP_FRAGMENT, BACKDROP_VERTEX, DISC_FRAGMENT, DISC_VERTEX, LIT_FRAGMENT, LIT_VERTEX, PLAIN_FRAGMENT, PLAIN_VERTEX,
} from './shaders';
import type { EyeView, Renderer3D, SceneLook, Vec3 } from './types';

const DEFAULT_LIGHT: Vec3 = [-0.45, 0.8, 0.4];
const DEFAULT_AMBIENT = 0.55;
const NONE: Vec3 = [0, 0, 0];
const INSTANCE_LAYOUT = [4, 4, 4, 4, 4];

/** No limit in a uniform. */
const FAR_AWAY = 1e6;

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
const between = new Float64Array(16);
const inverse = new Float64Array(16);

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
  /** In the order of `scene.batches`. */
  private buffers: { vertexArray: WebGLVertexArrayObject; instances: WebGLBuffer }[] = [];

  /** The context needs a depth buffer. */
  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    this.gl = gl;
    this.scene = new Scene(init);
    this.setup();
  }

  /** Changes the logical size of the areas of the cameras. */
  setView(view: { width: number; height: number }) {
    this.scene.width = view.width;
    this.scene.height = view.height;
  }

  /** Creates every GL object, or none when it throws. Called again after a restored context. */
  setup() {
    const { gl } = this;
    this.failure = undefined;
    this.disc = this.link(DISC_VERTEX, DISC_FRAGMENT);
    try {
      this.setupLights();
    } catch (error) {
      this.failure = error;
      this.backdrop = null;
      try {
        this.solid = this.link(PLAIN_VERTEX, PLAIN_FRAGMENT);
      } catch (plainError) {
        gl.deleteProgram(this.disc.program);
        throw plainError;
      }
    }
    const { vertices, indices } = sharedGeometry();
    const meshes = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, meshes);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    // An index buffer is bound inside a vertex array only, so that the 2D one stays as it is.
    const elements = gl.createBuffer();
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
      return { vertexArray, instances };
    });
    gl.bindVertexArray(null);
  }

  /** Creates what the lights need, or nothing when it throws. */
  private setupLights() {
    this.solid = this.link(LIT_VERTEX, LIT_FRAGMENT);
    try {
      this.backdrop = this.link(BACKDROP_VERTEX, BACKDROP_FRAGMENT);
    } catch (error) {
      this.gl.deleteProgram(this.solid.program);
      throw error;
    }
  }

  /** Clears the canvas and draws what `draw` asks for. `width` and `height` are the size of the drawing buffer. */
  frame(draw: (renderer: Renderer3D) => void, theme: Theme, reducedMotion: boolean, width: number, height: number) {
    const { gl, scene, buffers } = this;
    scene.theme = theme;
    scene.reducedMotion = reducedMotion;
    scene.reset();
    draw(scene);

    const { batches, camera, look } = scene;
    const background = look?.background ?? theme.background;
    gl.clearColor(background[0], background[1], background[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!camera) return;
    this.setLook(look, theme, width, height);

    for (let i = 0; i < batches.length; i++) {
      const { data, count } = batches[i];
      if (count === 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i].instances);
      // A new store each time: the card may still be reading the one of the last frame.
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, count * INSTANCE_FLOATS);
    }

    if (this.backdrop) {
      gl.viewport(0, 0, width, height);
      gl.disable(gl.BLEND);
      gl.useProgram(this.backdrop.program);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    for (let i = 0; i < camera.views.length; i++) this.drawView(camera.views[i], width, height);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
  }

  private drawView(eye: EyeView, width: number, height: number) {
    const { gl, scene, buffers } = this;
    const { area } = eye;
    const left = Math.round((area.x / scene.width) * width);
    const right = Math.round(((area.x + area.width) / scene.width) * width);
    const top = Math.round((area.y / scene.height) * height);
    const bottom = Math.round(((area.y + area.height) / scene.height) * height);
    gl.viewport(left, height - bottom, right - left, bottom - top);
    this.setEye(this.disc, eye);
    this.setEye(this.solid, eye);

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

  private setEye({ program, at }: Program, eye: EyeView) {
    const { gl } = this;
    gl.useProgram(program);
    gl.uniformMatrix4fv(at.view, false, eye.view);
    gl.uniformMatrix4fv(at.projection, false, eye.projection);
    const [x, y, z, w] = eyeOf(this.eye, eye);
    gl.uniform4f(at.eye, x, y, z, w);
  }

  /** Sets every uniform that stays the same for all the eyes of a frame. A program ignores those it does not have. */
  private setLook(look: SceneLook | undefined, theme: Theme, width: number, height: number) {
    if (this.lookFor?.look !== look || this.lookFor?.theme !== theme) {
      this.lookFor = { look, theme };
      this.mood = moodOf(look);
      this.behind = backdropOf(look, theme);
    }
    this.setFog(this.disc, look, theme);
    this.setFog(this.solid, look, theme);
    if (!this.backdrop) {
      const { gl, solid: { at } } = this;
      const light = unit(look?.light ?? DEFAULT_LIGHT);
      gl.uniform3f(at.light, light[0], light[1], light[2]);
      gl.uniform1f(at.ambient, look?.ambient ?? DEFAULT_AMBIENT);
      return;
    }
    this.setMood();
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

  /** The lit program is the current one. */
  private setMood() {
    const { gl, mood: { key, pool, sky, bounce, rim, haze, shine }, solid: { at } } = this;
    const set = (name: string, [x, y, z]: Vec3) => gl.uniform3f(at[name], x, y, z);
    set('keyDir', unit(key.direction));
    set('keyColor', key.color);
    set('sky', sky);
    set('bounce', bounce);
    set('rimDir', unit(rim.direction));
    set('rimColor', rim.color);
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
    for (const [, name] of (vertex + fragment).matchAll(/^uniform (?:\w+ )?\w+ (\w+);/gm)) at[name] = this.gl.getUniformLocation(program, name);
    return { program, at };
  }
}
