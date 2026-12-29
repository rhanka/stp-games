import type { ImageChoice, Level } from '../gl3d/quality';
import type { SceneRenderer } from '../gl3d/renderer';
import type { Area, Renderer3D } from '../gl3d/types';
import { GlyphAtlas, rasterSize } from './atlas';
import { link } from './program';
import type { CircleOptions, Color, RectOptions, Renderer, TextOptions, Theme } from './types';

// Every shape but the polygon is a rounded box evaluated as a signed distance, so one program and
// one vertex layout draw everything in call order.
const VERTEX = `#version 300 es
layout(location = 0) in vec2 position;
layout(location = 1) in vec2 local;
layout(location = 2) in vec4 box;    // half width, half height, corner radius, stroke width
layout(location = 3) in vec4 color;
layout(location = 4) in float kind;
uniform vec4 view; // left and top of the canvas in logical units, then its width and height
out vec2 vLocal;
flat out vec4 vBox;
flat out vec4 vColor;
flat out float vKind;
void main() {
  vLocal = local;
  vBox = box;
  vColor = color;
  vKind = kind;
  gl_Position = vec4((position.x - view.x) / view.z * 2.0 - 1.0, 1.0 - (position.y - view.y) / view.w * 2.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vLocal;
flat in vec4 vBox;
flat in vec4 vColor;
flat in float vKind;
uniform sampler2D atlas;
uniform float scale; // device pixels per logical unit
out vec4 result;
void main() {
  float coverage = 1.0;
  if (vKind > 2.5) {
    float near = max(0.0, 1.0 - length(vLocal) / vBox.x);
    float light = 1.0 - exp(-vColor.a * near * (0.5 + 0.75 * near));
    result = vec4(vColor.rgb * light, light);
    return;
  }
  if (vKind > 1.5) {
    coverage = textureLod(atlas, vLocal, 0.0).a;
  } else if (vKind > 0.5) {
    vec2 q = abs(vLocal) - vBox.xy + vBox.z;
    float d = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - vBox.z;
    coverage = clamp(0.5 - d * scale, 0.0, 1.0);
    if (vBox.w > 0.0) coverage *= clamp(0.5 + (d + vBox.w) * scale, 0.0, 1.0);
  }
  float alpha = vColor.a * coverage;
  result = vec4(vColor.rgb * alpha, alpha);
}`;

const POLYGON = 0;
const BOX = 1;
const GLYPH = 2;
const HALO = 3;

const LAYOUT = [2, 2, 4, 4, 1];
const FLOATS = LAYOUT.reduce((sum, size) => sum + size, 0);
const MAX_VERTICES = 6 * 2048;
/** A rectangle that is not higher is a line. */
const LINE = 2;
/** Width in pixels of a line that is nothing but its smooth edge. */
const HAIR = 0.02;

export interface GLRendererInit {
  view: { width: number; height: number };
  theme: Theme;
  reducedMotion: boolean;
  /** The 3D renderer that `frame` needs to draw a scene, given by the game: it is not in the page. It adds the depth buffer. */
  scene?: typeof SceneRenderer;
  /** The `level` that the last view of the same round had. */
  level?: Level;
  /** What the player has chosen for the pictures of a scene, then the name of the game: some renderers keep what they learn for each one. */
  image?: ImageChoice;
  options?: Readonly<Record<string, string>>;
  name?: string;
  /** Called when the context is lost: nothing is drawn until `onRestore`. */
  onLost(): void;
  /**
   * Called when a new frame is needed after a restored context. With an error, the scene could not be built again:
   * the renderer goes on without it, in 2D only.
   */
  onRestore(sceneError?: unknown): void;
  /** Called once when the device cannot run the lights of the scene: it is drawn with the simple rendering. */
  onSimple?(reason: unknown): void;
}

/** Frames of a scene that the graphics card may have in front of it. Two are usual on a good device: this only holds back a slow one. */
const MOST_WAITING = 3;

/** Where the box of a game lies on a larger canvas, in CSS px from its top left corner. Its height follows from its width. */
export interface BoxOnCanvas { readonly x: number; readonly y: number; readonly width: number }

export class GLRenderer implements Renderer {
  width: number;
  height: number;
  theme: Theme;
  reducedMotion: boolean;

  private readonly canvas: HTMLCanvasElement; // also read by the frame counter
  /** The canvas does not smooth the edges: the scene comes with its own, and only `poly` has none. */
  readonly #rough: boolean;
  private readonly gl: WebGL2RenderingContext; // also replaced by the frame timing test
  readonly #onLost: () => void;
  readonly #onRestore: (sceneError?: unknown) => void;
  #onSimple: ((reason: unknown) => void) | undefined;
  readonly #vertices = new Float32Array(MAX_VERTICES * FLOATS);
  #count = 0;
  scale = 1;
  pixels = 1;
  wide = false;
  /** Pixels of the canvas at the left of the box of the game and above it. */
  left = 0;
  top = 0;
  /** What the last `resize` was given. */
  #fitted: [cssWidth: number, cssHeight: number, pixelRatio: number, box?: BoxOnCanvas] | null = null;
  /** Nothing but 2D is shown, beside a scene that can have too few pixels for texts: the canvas has them all. */
  #flat = false;
  /** A recorded scene that waits for the first 2D shapes: when both are those of the last frame, nothing is drawn. */
  #waiting = false;
  /** The 2D shapes of the last frame with a scene, when they fitted in one batch. Null: the next frame must be drawn. */
  #lastShapes: Float32Array | null = null;
  #spare = new Float32Array(0);
  /** Frames of a scene that are sent and perhaps not finished, the oldest first. */
  readonly #sent: WebGLSync[] = [];
  #alpha = 1;
  #atlas!: GlyphAtlas;
  private scene: SceneRenderer | null = null; // also read by the frame counter
  #program!: WebGLProgram;
  #vertexArray!: WebGLVertexArrayObject;
  #buffer!: WebGLBuffer;
  #uniforms!: { view: WebGLUniformLocation | null; scale: WebGLUniformLocation | null };

  /** Throws when WebGL2 is not available or the scene cannot be built, and then leaves nothing on the context. */
  constructor(canvas: HTMLCanvasElement, init: GLRendererInit) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: !init.scene?.beside, depth: init.scene !== undefined });
    if (!gl) throw new Error('WebGL2 is not available');
    this.canvas = canvas;
    this.#rough = init.scene?.beside === true;
    this.gl = gl;
    this.width = init.view.width;
    this.height = init.view.height;
    this.theme = init.theme;
    this.reducedMotion = init.reducedMotion;
    this.#onLost = init.onLost;
    this.#onRestore = init.onRestore;
    this.#onSimple = init.onSimple;
    try {
      this.#setup();
      if (init.scene) this.scene = new init.scene(gl, init);
      this.#tellSimple();
    } catch (error) {
      this.#release();
      throw error;
    }
    canvas.addEventListener('webglcontextlost', this.#handleLost);
    canvas.addEventListener('webglcontextrestored', this.#handleRestored);
  }

  /** Changes the logical size, so that one context can draw several games. Call `resize` next. */
  setView(view: { width: number; height: number }) {
    this.width = view.width;
    this.height = view.height;
    this.scale = this.canvas.width / view.width;
    this.left = this.top = 0;
    this.#lastShapes = null;
    this.scene?.setView(view);
  }

  /**
   * Fits the drawing buffer to a CSS size. A scene has fewer pixels on a slow device. The game fills the canvas, or only a `box` of it:
   * the scene, and what is behind it, then go on around the box.
   */
  resize(cssWidth: number, cssHeight: number, pixelRatio: number, box?: BoxOnCanvas) {
    this.#fitted = [cssWidth, cssHeight, pixelRatio, box];
    const ratio = (!this.#flat && this.scene?.pixelRatioFor(cssWidth, cssHeight, pixelRatio)) || pixelRatio;
    const width = Math.max(1, Math.round(cssWidth * ratio));
    const height = Math.max(1, Math.round(cssHeight * ratio));
    const dots = width / cssWidth;
    const scale = box ? (box.width * dots) / this.width : width / this.width;
    this.pixels = scale / dots;
    // On whole pixels, for sharp texts.
    const left = box ? Math.round(box.x * dots) : 0;
    const top = box ? Math.round(box.y * dots) : 0;
    const same = this.canvas.width === width && this.canvas.height === height;
    if (same && this.scale === scale && this.left === left && this.top === top) return;
    if (!same) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.scale = scale;
    this.left = left;
    this.top = top;
    this.#lastShapes = null;
    if (!this.gl.isContextLost()) this.#atlas.clear();
  }

  /** What the controls of the page leave to a scene, in logical units. */
  setFree(free: Area) {
    this.wide = !!free.clear && free.width > free.height;
    this.#lastShapes = null;
    this.scene?.setFree(free);
  }

  /**
   * Draws one frame: `drawScene` first, when the renderer was created with a scene, then `draw` over it. With a scene, a frame
   * equal to the last one is not drawn again: the browser keeps it on the screen.
   * Does nothing and returns false while the context is lost.
   */
  frame(draw: (renderer: Renderer) => void, drawScene?: (renderer: Renderer3D) => void): boolean {
    const { scene } = this;
    const gl = this.gl;
    if (gl.isContextLost()) return false;
    const solid = scene !== null && drawScene !== undefined;
    if (scene?.coarse && this.#flat === solid) {
      this.#flat = !solid;
      if (this.#fitted) this.resize(...this.#fitted);
    }
    if (this.#atlas.setFamilies(this.theme)) this.#lastShapes = null;
    this.#count = 0;
    this.#alpha = 1;
    if (!solid) {
      this.#lastShapes = null;
      this.#start2D();
      this.clear();
      draw(this);
      this.#flush();
      return true;
    }
    const now = performance.now();
    let changed = scene.record(drawScene, this.theme, this.reducedMotion);
    // Judged after `record`, where the game says whether something is on its way: the frame that sends it off already keeps its level.
    if (scene.measure(now)) {
      this.#followQuality();
      changed = scene.record(drawScene, this.theme, this.reducedMotion);
    }
    this.#waiting = true;
    draw(this);
    // Still waiting: every shape is in `vertices`.
    const whole = this.#waiting;
    const length = this.#count * FLOATS;
    if (whole && !changed && this.#sameShapes(length)) {
      this.#waiting = false;
      this.#count = 0;
      return true;
    }
    if (whole) {
      if (this.#spare.length < length) this.#spare = new Float32Array(length * 2);
      this.#spare.set(this.#vertices.subarray(0, length));
      this.#lastShapes = this.#spare.subarray(0, length);
    } else {
      this.#lastShapes = null;
    }
    this.#drawWaiting();
    this.#flush();
    scene.finish();
    const end = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (end) this.#sent.push(end);
    // Frames asked outside the loop, such as those of a change of size: the later marks say enough.
    if (this.#sent.length > MOST_WAITING) gl.deleteSync(this.#sent.shift()!);
    return true;
  }

  /**
   * False while the graphics card is `MOST_WAITING` frames late. One more would only make the picture later than the game, up to seconds, and
   * all that waits for the card with it: the end of the round, the next one. The loop of a round then leaves this frame out.
   */
  ready(): boolean {
    const gl = this.gl;
    const sent = this.#sent;
    while (sent.length > 0 && gl.clientWaitSync(sent[0], gl.SYNC_FLUSH_COMMANDS_BIT, 0) !== gl.TIMEOUT_EXPIRED) gl.deleteSync(sent.shift()!);
    return sent.length < MOST_WAITING;
  }

  /** Call it before the first frame of a round: a scene can only get a better quality there. */
  newRound() {
    if (this.scene?.newRound()) this.#followQuality();
  }

  /** The pictures that the player has chosen. */
  setImage(image: ImageChoice) {
    if (this.scene?.setImage(image)) this.#followQuality();
  }

  /** The quality of the scene, or undefined without one. */
  get level(): Level | undefined {
    return this.scene?.level;
  }

  #followQuality() {
    this.#tellSimple();
    if (this.#fitted) this.resize(...this.#fitted);
  }

  #sameShapes(length: number): boolean {
    const lastShapes = this.#lastShapes;
    const vertices = this.#vertices;
    if (lastShapes?.length !== length) return false;
    for (let i = 0; i < length; i++) if (lastShapes[i] !== vertices[i]) return false;
    return true;
  }

  /** Draws the recorded scene, if any, before the first 2D shapes. */
  #drawWaiting() {
    if (!this.#waiting) return;
    this.#waiting = false;
    this.scene!.draw(this.canvas.width, this.canvas.height, performance.now(), this);
    this.#start2D();
  }

  #start2D() {
    const gl = this.gl;
    if (this.scene) this.#bind();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const { scale, left, top, canvas } = this;
    if (this.#fitted?.[3]) gl.uniform4f(this.#uniforms.view, -left / scale, -top / scale, canvas.width / scale, canvas.height / scale);
    else gl.uniform4f(this.#uniforms.view, 0, 0, this.width, this.height);
    gl.uniform1f(this.#uniforms.scale, this.scale);
  }

  /** Frees the memory of the graphics card, and releases the context at once: browsers keep only a few alive. */
  dispose() {
    for (const end of this.#sent.splice(0)) this.gl.deleteSync(end);
    this.scene?.dispose();
    this.#release();
    this.canvas.removeEventListener('webglcontextlost', this.#handleLost);
    this.canvas.removeEventListener('webglcontextrestored', this.#handleRestored);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  opacity(value: number) {
    this.#alpha = value;
  }

  clear(color: Color = this.theme.background) {
    if (this.#alpha < 1) {
      // Over the whole canvas, which can be larger than the box of the game.
      const { scale, left, top, canvas } = this;
      const [halfWidth, halfHeight] = [canvas.width / scale / 2, canvas.height / scale / 2];
      this.#box(halfWidth - left / scale, halfHeight - top / scale, halfWidth, halfHeight, 0, 0, 0, color);
      return;
    }
    this.#drawWaiting();
    this.#count = 0; // everything drawn before is hidden
    this.gl.clearColor(color[0], color[1], color[2], 1);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  rect(x: number, y: number, width: number, height: number, color: Color, options: RectOptions = {}) {
    const plain = !options.radius && !options.stroke && !options.rotation;
    const above = y <= 0 ? -this.top / this.scale : y;
    const below = y + height >= this.height ? (this.canvas.height - this.top) / this.scale : y + height;
    if (this.#fitted?.[3] && plain && x <= 0 && x + width >= this.width && (above < y || below > y + height || height <= LINE)) {
      // The ground under the buttons of a game, or the line above it, goes on to the sides of a larger canvas.
      const { scale, canvas } = this;
      this.#box((canvas.width / 2 - this.left) / scale, (above + below) / 2, canvas.width / scale / 2, (below - above) / 2, 0, 0, 0, color);
      return;
    }
    this.#box(x + width / 2, y + height / 2, width / 2, height / 2, options.radius ?? 0, options.stroke ?? 0, options.rotation ?? 0, color);
  }

  circle(cx: number, cy: number, radius: number, color: Color, options: CircleOptions = {}) {
    this.#box(cx, cy, radius, radius, radius, options.stroke ?? 0, 0, color, options.halo ? HALO : BOX);
  }

  line(x1: number, y1: number, x2: number, y2: number, width: number, color: Color) {
    const half = width / 2;
    const length = Math.hypot(x2 - x1, y2 - y1);
    this.#box((x1 + x2) / 2, (y1 + y2) / 2, length / 2 + half, half, half, 0, Math.atan2(y2 - y1, x2 - x1), color);
  }

  poly(points: readonly number[], color: Color) {
    for (let i = 4; i + 1 < points.length; i += 2) {
      this.#reserve(3);
      this.#vertex(points[0], points[1], 0, 0, 0, 0, 0, 0, color, POLYGON);
      this.#vertex(points[i - 2], points[i - 1], 0, 0, 0, 0, 0, 0, color, POLYGON);
      this.#vertex(points[i], points[i + 1], 0, 0, 0, 0, 0, 0, color, POLYGON);
    }
    const { length } = points;
    if (this.#rough) for (let i = 0; i < length; i += 2) this.line(points[i], points[i + 1], points[(i + 2) % length], points[(i + 3) % length], HAIR / this.scale, color);
  }

  text(value: string, x: number, y: number, size: number, color: Color, options: TextOptions = {}) {
    if (!value || size <= 0) return;
    const { scale } = this;
    const atlas = this.#atlas;
    const weight = options.weight ?? 'normal';
    const chars = atlas.layout(value, weight);
    const width = chars.reduce((sum, char) => sum + char.advance, 0) * size;
    const align = options.align ?? 'center';
    let pen = align === 'left' ? x : align === 'right' ? x - width : x - width / 2;
    const metrics = atlas.vertical(weight);
    const baseline = options.baseline ?? 'middle';
    const base = y + size * (baseline === 'top' ? metrics.ascent : baseline === 'bottom' ? -metrics.descent : metrics.cap / 2);

    const raster = rasterSize(size * scale);
    const unit = size / raster; // logical units per raster pixel
    const snap = (position: number) => Math.round(position * scale) / scale;
    for (const { char, advance } of chars) {
      let glyph = atlas.glyph(char, raster, weight);
      if (glyph === 'full') {
        this.#flush();
        atlas.clear();
        glyph = atlas.glyph(char, raster, weight);
      }
      if (glyph && glyph !== 'full') {
        const left = snap(pen) + glyph.left * unit;
        const top = snap(base) + glyph.top * unit;
        const right = left + glyph.width * unit;
        const bottom = top + glyph.height * unit;
        this.#reserve(6);
        const corner = (px: number, py: number, u: number, v: number) => this.#vertex(px, py, u, v, 0, 0, 0, 0, color, GLYPH);
        corner(left, top, glyph.u0, glyph.v0);
        corner(right, top, glyph.u1, glyph.v0);
        corner(right, bottom, glyph.u1, glyph.v1);
        corner(left, top, glyph.u0, glyph.v0);
        corner(right, bottom, glyph.u1, glyph.v1);
        corner(left, bottom, glyph.u0, glyph.v1);
      }
      pen += advance * size;
    }
  }

  measureText(value: string, size: number, options: Pick<TextOptions, 'weight'> = {}): number {
    return this.#atlas.layout(value, options.weight ?? 'normal').reduce((sum, char) => sum + char.advance, 0) * size;
  }

  #box(cx: number, cy: number, halfWidth: number, halfHeight: number, radius: number, stroke: number, rotation: number, color: Color, kind = BOX) {
    if (halfWidth <= 0 || halfHeight <= 0) return;
    const pad = 1 / this.scale; // room for the smooth edge
    const w = halfWidth + pad;
    const h = halfHeight + pad;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const corner = Math.min(radius, halfWidth, halfHeight);
    this.#reserve(6);
    const at = (lx: number, ly: number) =>
      this.#vertex(cx + lx * cos - ly * sin, cy + lx * sin + ly * cos, lx, ly, halfWidth, halfHeight, corner, stroke, color, kind);
    at(-w, -h);
    at(w, -h);
    at(w, h);
    at(-w, -h);
    at(w, h);
    at(-w, h);
  }

  #vertex(x: number, y: number, u: number, v: number, w: number, h: number, radius: number, stroke: number, color: Color, kind: number) {
    const data = this.#vertices;
    let i = this.#count++ * FLOATS;
    data[i++] = x;
    data[i++] = y;
    data[i++] = u;
    data[i++] = v;
    data[i++] = w;
    data[i++] = h;
    data[i++] = radius;
    data[i++] = stroke;
    data[i++] = color[0];
    data[i++] = color[1];
    data[i++] = color[2];
    data[i++] = color[3] * this.#alpha;
    data[i] = kind;
  }

  #reserve(vertices: number) {
    if (this.#count + vertices > MAX_VERTICES) this.#flush();
  }

  #flush() {
    if (this.#count === 0) return;
    this.#drawWaiting();
    const gl = this.gl;
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.#vertices, 0, this.#count * FLOATS);
    gl.drawArrays(gl.TRIANGLES, 0, this.#count);
    this.#count = 0;
  }

  #release() {
    const gl = this.gl;
    gl.deleteProgram(this.#program);
    gl.deleteVertexArray(this.#vertexArray);
    gl.deleteBuffer(this.#buffer);
    this.#atlas?.dispose();
  }

  /** Without a scene, these bindings never change. */
  #bind() {
    const gl = this.gl;
    gl.useProgram(this.#program);
    gl.bindVertexArray(this.#vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
  }

  /** Creates every GL object. */
  #setup() {
    const gl = this.gl;
    const program = link(gl, VERTEX, FRAGMENT);
    this.#program = program;
    this.#vertexArray = gl.createVertexArray();
    this.#buffer = gl.createBuffer();
    this.#bind();
    this.#uniforms = { view: gl.getUniformLocation(program, 'view'), scale: gl.getUniformLocation(program, 'scale') };
    gl.bufferData(gl.ARRAY_BUFFER, this.#vertices.byteLength, gl.DYNAMIC_DRAW);
    let offset = 0;
    LAYOUT.forEach((size, location) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
      offset += size;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.#atlas?.dispose(); // that of a lost context
    this.#atlas = new GlyphAtlas(gl, this.theme);
  }

  #tellSimple() {
    if (this.scene?.failure === undefined) return;
    this.#onSimple?.(this.scene.failure);
    this.#onSimple = undefined;
  }

  readonly #handleLost = (event: Event) => {
    event.preventDefault(); // asks the browser to restore the context
    this.#onLost();
  };

  readonly #handleRestored = () => {
    this.#lastShapes = null;
    this.#sent.length = 0; // of the lost context: they may never end
    this.#setup();
    try {
      this.scene?.setup();
    } catch (error) {
      this.scene = null;
      this.#bind();
      this.#onRestore(error);
      return;
    }
    this.#tellSimple();
    this.#onRestore();
  };
}
