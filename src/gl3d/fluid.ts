/**
 * The renderer of a game of fast action: 60 pictures per second first, then the most beautiful picture that keeps them. docs/3D_GAMES.md.
 *
 * - On the best device nothing changes. Under it, what never moves is drawn once in a still picture, with its depth. A frame lays this picture down,
 *   then draws only what moves: a few hundredths of the pixels.
 * - The canvas loses pixels step by step before the scene loses its lights.
 * - The device is judged in its first frames, and the step is kept for each game.
 */
import { checkFrame, createPicture, createStore, freeStore, resolve, type Store, UNIT } from './offscreen';
import { MOST_PIXELS, QUALITIES } from './quality';
import { type Placement, type Program, type Recorded, widen } from './renderer';
import { type Batch, Scene, type SceneInit } from './scene';
import { litFragment, LIT_VERTEX } from './shaders';
import { ALL, Maps } from './shadows';
import { SteppedRenderer } from './stepped';
import type { Camera, Mat4, Renderer3D, SceneLook } from './types';
import type { Theme } from '../gl/types';

type Draw = (renderer: Renderer3D) => void;

/** Room around the still picture, as a share of the canvas: a table that is pushed, or seen from a little further, shows it. */
const [ASIDE, ABOVE] = [0.025, 0.045];
/** A picture that must change is drawn again in as many bands, one for each frame, then it takes the place of the last one little by little. */
export const BANDS = 8;
export const FADE = 10;
/** Frames in the same place before the picture is drawn again there, as sharp as it can be. */
const SETTLED = 20;
/** Frames without a new picture before the memory that only serves to draw one is given back. */
const IDLE = 300;
/** A lamp that changes less than this share is not worth a new picture. */
const FAINT = 0.12;
/**
 * The depth of the still picture goes back a little, or what lies on the floor would go in and out of it when the picture has few pixels: as far as
 * the depth changes over `slope` pixels, and `most` at most. More than that, and the edge of a wall would let the ball through.
 */
export const BACK = { slope: 0.75, most: 0.0006 };

/** Takes apart what stays where it is. */
export class FluidScene extends Scene {
  /** The device may keep a still picture; the scene of this frame can have one. */
  allowed = false;
  keeps = false;
  /** What `under` was given in this frame. */
  readonly asked: { state: unknown; draw: Draw }[] = [];
  count = 0;
  readonly behind: Scene;

  constructor(init: SceneInit) {
    super(init);
    this.behind = Object.assign(new Scene(init), { keeps: true });
  }

  override begin(camera: Camera, look?: SceneLook) {
    super.begin(camera, look);
    this.count = 0;
    const [eye] = camera.views;
    const { area } = eye;
    this.keeps = this.allowed && look?.whole === true && look.stage !== undefined && !look.follows && camera.views.length === 1
      && area.x === 0 && area.y === 0 && area.width === this.width && area.height === this.height;
  }

  override under(state: unknown, draw: Draw) {
    if (!this.keeps) {
      draw(this);
      return;
    }
    Object.assign((this.asked[this.count++] ??= { state, draw }), { state, draw });
  }

  /** Draws in `behind` all that `under` was given. */
  compose() {
    const { behind, camera, look, width, height, free, theme, reducedMotion, level } = this;
    Object.assign(behind, { width, height, free, theme, reducedMotion, level });
    behind.begin(camera!, look);
    for (let i = 0; i < this.count; i++) this.asked[i].draw(behind);
  }
}

/**
 * How a picture made with the matrix `from` is moved to be the one of `to`: writes the scale and the shift of the place in the picture, both from 0 to
 * 1, for a place on the screen. False, and nothing written, when no move of a flat picture can do it: for a matrix with 0 in [15] as well, or without
 * any width or height. The tests are written so that what is not a number is refused.
 */
export function slide(out: Float32Array, from: Mat4, to: Mat4): boolean {
  const place: number[] = [];
  for (let axis = 0; axis < 2; axis++) {
    const scale = to[axis * 5] / from[axis * 5];
    const shift = (to[12 + axis] - scale * from[12 + axis]) / from[15];
    for (let i = axis; i < 16; i += 4) if (!(scale > 0 && Math.abs(to[i] - scale * from[i] - shift * from[i | 3]) <= 1e-4)) return false;
    place[axis] = 1 / scale;
    place[axis + 2] = (1 - shift / scale - 1 / scale) / 2;
  }
  for (let i = 0; i < 16; i++) if (i & 2 && !(Math.abs(from[i] - to[i]) <= 1e-5)) return false;
  out.set(place);
  return true;
}

export const LAY_VERTEX = `#version 300 es
uniform vec4 last; // of each picture: scale, then shift
uniform vec4 next;
out vec2 vLast;
out vec2 vNext;
void main() {
  vec2 at = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  vLast = at * last.xy + last.zw;
  vNext = at * next.xy + next.zw;
  gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
}`;

export const LAY_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vLast;
in vec2 vNext;
uniform sampler2D lastColor;
uniform sampler2D nextColor;
uniform sampler2D nextDepth;
uniform float share; // of the new picture
out vec4 result;
void main() {
  vec3 color = texture(nextColor, vNext).rgb;
  if (share < 1.0) color = mix(texture(lastColor, vLast).rgb, color, share);
  float depth = texture(nextDepth, vNext).r;
  gl_FragDepth = depth + min(${BACK.slope} * fwidth(depth), ${BACK.most});
  result = vec4(color, 1.0);
}`;

interface Sheet { color: WebGLTexture; depth: WebGLTexture; frame: WebGLFramebuffer; projection: Mat4; view: Mat4 }

/** Two still pictures: the one that is shown, and the one that is drawn or that it replaces. */
class Sheets {
  shown: Sheet;
  other: Sheet | null = null;
  private store: Store | null = null;
  private readonly gl: WebGL2RenderingContext;
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly top: number;

  /** Of a canvas of this size. Throws when the device refuses them, and then leaves nothing behind. */
  constructor(gl: WebGL2RenderingContext, readonly forWidth: number, readonly forHeight: number) {
    this.gl = gl;
    this.left = Math.ceil(forWidth * ASIDE);
    this.top = Math.ceil(forHeight * ABOVE);
    this.width = forWidth + 2 * this.left;
    this.height = forHeight + 2 * this.top;
    this.shown = this.sheet();
  }

  private sheet(): Sheet {
    const { gl, width, height } = this;
    const texture = (format: GLenum, filter: GLenum) => createPicture(gl, format, filter, width, height);
    const sheet = {
      color: texture(gl.RGBA8, gl.LINEAR), depth: texture(gl.DEPTH_COMPONENT24, gl.NEAREST), frame: gl.createFramebuffer(),
      projection: new Float32Array(16), view: new Float32Array(16),
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheet.color, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sheet.depth, 0);
    // Marked as empty, for `look`: a new depth can be 0 or 1.
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.clearDepth(1);
    checkFrame(gl, () => this.freeSheet(sheet));
    return sheet;
  }

  private freeSheet({ color, depth, frame }: Sheet) {
    const { gl } = this;
    gl.deleteTexture(color);
    gl.deleteTexture(depth);
    gl.deleteFramebuffer(frame);
  }

  /** Gives back what only serves to draw a picture. */
  rest() {
    if (this.store) freeStore(this.gl, this.store);
    this.store = null;
  }

  /**
   * Draws a band of the hidden picture, or all of the one that is shown. The bands wait in the store with all its samples, and are copied together
   * after the last one: a copy of a part made Chromium lose the parts that were copied before.
   */
  draw(first: boolean, from: number, to: number, paint: () => void) {
    const { gl, width, height } = this;
    const sheet = first ? this.shown : (this.other ??= this.sheet());
    // Several samples for each pixel, only while a picture is drawn.
    const { frame } = (this.store ??= createStore(gl, width, height));
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, from, width, to - from);
    try {
      paint();
    } finally {
      gl.disable(gl.SCISSOR_TEST);
    }
    if (to === height) {
      resolve(gl, frame, sheet.frame, width, height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return sheet;
  }

  turn() {
    [this.shown, this.other] = [this.other!, this.shown];
  }

  dispose() {
    this.rest();
    this.freeSheet(this.shown);
    if (this.other) this.freeSheet(this.other);
  }
}

/** All that a still picture was made from. */
interface Made extends Recorded {
  camera: Camera;
  look: SceneLook;
  fixed: Batch[];
  states: unknown[];
  air: Float64Array;
}

export class FluidRenderer extends SteppedRenderer {
  declare protected readonly scene: FluidScene;
  /** The device cannot keep a picture. */
  private refused = false;
  /** A picture drawn at once, then one drawn in bands, have been seen to hold something on this device. */
  private readonly proved = [false, false];
  /** A look at a picture that the graphics card has not answered yet. A round makes a few: the browser frees them. */
  private proof: { way: number; end: WebGLSync; pixels: WebGLBuffer } | null = null;
  override readonly coarse = true;
  private sheets: Sheets | null = null;
  private lay: Program | null = null;
  /** The shaders and the maps of the still picture, when those of the level are lighter. */
  private rich: { solid: Program; maps: Maps } | null = null;
  private made: Made | null = null;
  /** The next band to draw, or `BANDS`; how much of the new picture is seen, in frames. */
  private band = BANDS;
  private faded = FADE;
  private idle = 0;
  private settled = 0;
  private readonly movers: Batch[] = [];
  private readonly now: Mat4 = new Float32Array(16);
  private readonly before: Mat4 = new Float32Array(16);
  private readonly slides = [new Float32Array(4), new Float32Array(4)] as const;

  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    super(gl, init, new FluidScene(init));
  }

  /** Under the best level, less than one pixel of the canvas for one of the page can be enough: the texts are not on it. */
  override pixelRatioFor(cssWidth: number, cssHeight: number, device: number): number {
    if (this.level === 'high') return super.pixelRatioFor(cssWidth, cssHeight, device);
    return Math.min(device, this.meter.ratio * Math.min(this.quality.pixelRatio, Math.sqrt(MOST_PIXELS / Math.max(1, cssWidth * cssHeight))));
  }

  override setup() {
    // Those of a lost context are gone with it.
    this.sheets = this.lay = this.rich = this.made = this.proof = null;
    this.proved?.fill(false);
    super.setup();
  }

  protected override releaseSolid() {
    super.releaseSolid();
    this.drop();
    if (this.lay) this.gl.deleteProgram(this.lay.program);
    this.lay = null;
    if (this.rich) {
      this.rich.maps.dispose();
      this.gl.deleteProgram(this.rich.solid.program);
    }
    this.rich = null;
  }

  private drop() {
    this.forget();
    this.sheets?.dispose();
    this.sheets = this.made = null;
  }

  override record(draw: Draw, theme: Theme, reducedMotion: boolean): boolean {
    const { scene } = this;
    scene.allowed = !this.refused && this.level !== 'high';
    const changed = super.record(draw, theme, reducedMotion);
    // A picture that is on its way must arrive, even when nothing else moves.
    return changed || (scene.keeps && (this.band < BANDS || this.faded < FADE || this.proof !== null || this.otherStates()));
  }

  protected override paint(width: number, height: number, place: Placement) {
    const { gl, scene } = this;
    if (!scene.keeps) {
      if (this.sheets) this.drop();
      super.paint(width, height, place);
      return;
    }
    try {
      this.keep(width, height, place);
    } catch (error) {
      console.warn('No still picture on this device.', error);
      this.refused = true;
      this.shown = null;
      this.drop();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      super.paint(width, height, place);
      return;
    }
    this.layDown(width, height);
    const { movers } = this;
    movers.length = 0;
    for (const batch of scene.batches) if (!batch.fixed) movers.push(batch);
    this.drawBatches(width, height, place, movers, scene.camera!.views);
  }

  /** Has the still picture ready, as it is now or a few frames ago. */
  private keep(width: number, height: number, place: Placement) {
    const { before, now, scene, slides } = this;
    const [eye] = scene.camera!.views;
    const [right, bottom] = [place.left + Math.round(scene.width * place.scale), place.top + Math.round(scene.height * place.scale)];
    widen(now, eye.projection, [0, 0, width, height], [place.left, height - bottom, right, height - place.top]);
    this.settled = now.every((value, i) => value === before[i]) ? this.settled + 1 : 0;
    before.set(now);

    if (this.sheets?.forWidth !== width || this.sheets.forHeight !== height) {
      this.drop();
      this.sheets = new Sheets(this.gl, width, height);
      this.proved.fill(false);
    }
    const sheets = this.sheets!;
    this.hear(sheets);
    const follows = () => slide(slides[1], sheets.shown.projection, now) && eye.view.every((value, i) => Math.abs(value - sheets.shown.view[i]) < 1e-5);
    if (!this.made || !this.sameThings(this.made) || !follows()) {
      this.forget(); // it was for a picture that nobody will see
      this.make();
      this.drawStill(true, 0, sheets.height, place);
      this.band = BANDS;
      this.faded = FADE;
      if (!this.follow(sheets.shown)) throw new Error('still picture: camera');
      if (!this.proved[0]) this.look(0, sheets.shown, width, height);
    } else if (this.band < BANDS || (this.faded >= FADE && !this.proof && this.isStale(this.made))) {
      if (this.band >= BANDS) {
        this.make();
        this.band = 0;
      }
      const at = (band: number) => Math.round((band * sheets.height) / BANDS);
      this.drawStill(false, at(this.band), at(++this.band), place);
      if (this.band === BANDS) {
        if (this.proved[1]) this.turn(sheets);
        else this.look(1, sheets.other!, width, height);
        this.follow(sheets.shown);
      }
    } else if (++this.idle === IDLE) sheets.rest();
    if (this.faded < FADE) {
      this.faded++;
      // Seen from elsewhere, the last picture has nothing more to say.
      if (!slide(slides[0], sheets.other!.projection, now)) this.faded = FADE;
    }
  }

  /** Puts the picture where the eye is now. One that cannot go there keeps its last place for this frame, and the next one draws another. */
  private follow(sheet: Sheet) {
    return slide(this.slides[1], sheet.projection, this.now) || (this.made = null);
  }

  /** The new picture takes the place of the other one. */
  private turn(sheets: Sheets) {
    sheets.turn();
    this.faded = this.scene.reducedMotion ? FADE : 0;
  }

  /**
   * Asks for two pixels: one of the picture, and one of a violet canvas after the depth of the picture was laid on it. A device can refuse to copy either of
   * them, with an error or without a word: what was not copied is empty. The answer comes in a later frame, for the page must not wait for the
   * graphics card, whose work of many frames would stop the game. Asked once for each way of drawing the picture, and once for each new size: the
   * first picture is shown meanwhile, the first one in bands waits for its answer.
   */
  private look(way: number, sheet: Sheet, width: number, height: number) {
    const { gl } = this;
    if (!this.follow(sheet)) return;
    // Nothing else reads pixels, so it stays bound until it is gone. A new one is full of 0: what could not be read is empty as well.
    const pixels = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pixels);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, 8, gl.STREAM_READ);
    const read = (at: number) => gl.readPixels(width >> 1, height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, at);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.frame);
    read(0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // An empty depth is 0 everywhere, and nothing is behind that: the violet stays.
    gl.clearColor(1, 0, 1, 1);
    gl.clearDepth(0);
    this.layDown(width, height, sheet, gl.GREATER);
    gl.clearDepth(1);
    gl.disable(gl.DEPTH_TEST); // as a picture finds it
    read(4);
    const end = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (end) this.proof = { way, pixels, end };
    else gl.deleteBuffer(pixels); // the context has just been lost: all is made again when it is back
  }

  /** Whatever the answer is. */
  private forget() {
    if (!this.proof) return;
    this.gl.deleteSync(this.proof.end);
    this.gl.deleteBuffer(this.proof.pixels);
    this.proof = null;
  }

  /** The answer to `look`, once it is there. Throws when the picture is empty: the screen would be black. */
  private hear(sheets: Sheets) {
    const { gl, proof } = this;
    if (!proof || gl.clientWaitSync(proof.end, gl.SYNC_FLUSH_COMMANDS_BIT, 0) === gl.TIMEOUT_EXPIRED) return;
    const pixels = new Uint32Array(2);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
    this.forget();
    if (gl.isContextLost()) return;
    // The background of a scene is opaque, so never 0. Then the violet, whose bytes are the same from both ends.
    if (!pixels[0] || pixels[1] === 0xffff00ff) throw new Error('still picture: empty');
    this.proved[proof.way] = true;
    if (proof.way === 1) this.turn(sheets);
  }

  /** The scenery and the eye are those of the picture. */
  private sameThings({ fixed }: Made): boolean {
    let count = 0;
    for (const batch of this.scene.batches) if (batch.fixed && batch.count > 0 && fixed[count++] !== batch) return false;
    return count === fixed.length;
  }

  /** What `under` was given is not what the picture shows. */
  private otherStates(): boolean {
    const { asked, count } = this.scene;
    const states = this.made?.states;
    return count !== states?.length || states.some((state, i) => asked[i].state !== state);
  }

  /** The light, or something that stays, is no longer the one of the picture. */
  private isStale({ look, theme, air }: Made): boolean {
    const { scene, settled, slides: [, [width, height, x, y]], sheets } = this;
    if (scene.look!.mood !== look.mood || scene.theme !== theme || this.otherStates()) return true;
    for (let i = 0; i < air.length; i++) {
      const [was, is] = [air[i], this.air[i]];
      if (was === is || (i === 8 && this.rich)) continue; // the shadows of what moves are not in this picture
      if (i < 12 || (i - 9) % 7 < 3 || (i - 9) % 7 > 5 || Math.abs(is - was) > FAINT * Math.max(is, was)) return true;
    }
    // The table has come to rest somewhere else.
    if (settled < SETTLED) return false;
    const { forWidth, forHeight, left, top, width: wide, height: high } = sheets!;
    return Math.abs(width - forWidth / wide) + Math.abs(height - forHeight / high) + Math.abs(x - left / wide) + Math.abs(y - top / high) > 1e-3;
  }

  /** Takes all that the picture will show: it is drawn in several frames, and the round goes on. */
  private make() {
    const { scene } = this;
    scene.compose();
    const { behind, look, camera } = scene;
    for (const batch of behind.dropped.splice(0)) if (this.buffers.has(batch)) this.free(batch);
    const fixed = scene.batches.filter((batch) => batch.fixed && batch.count > 0);
    for (const batch of behind.batches) {
      if (batch.count === 0) continue;
      const sent = this.sentOf(batch);
      sent.late = true;
      this.send(batch, sent);
    }
    const lamps = look!.lamps?.map(({ at, color, reach }) => ({ at: [...at] as const, color: [...color] as const, reach }));
    this.idle = 0;
    this.made = {
      fixed, theme: scene.theme, look: { ...look!, lamps }, air: this.air.slice(), states: scene.asked.slice(0, scene.count).map(({ state }) => state),
      camera: { views: camera!.views.map(({ projection, view, area }) => ({ projection: projection.slice(), view: view.slice(), area })) },
      // Those of `behind` are in the order of a drawing already: opaque ones first.
      batches: [...fixed, ...behind.batches],
    };
    if (this.linked === 'low' && !this.rich && this.failure === undefined) {
      const solid = this.link(LIT_VERTEX, litFragment(QUALITIES.medium));
      this.rich = { solid, maps: new Maps(this.gl) };
    }
  }

  private drawStill(first: boolean, from: number, to: number, place: Placement) {
    const { solid, maps, rich, scene, sheets } = this;
    const made = this.made!;
    const { width, height, left, top, forWidth, forHeight } = sheets!;
    const wide = { left: place.left + left, top: place.top + top, scale: place.scale };
    try {
      if (rich) [this.solid, this.maps] = [rich.solid, rich.maps];
      this.chooseMood(made.look, made.theme, 0);
      // The shadows of the scenery alone: what moves has none at this level.
      if (rich && from === 0) rich.maps.update(made.look.stage!, this.lights.key, ALL, false, () => this.drawCasters('fixed'));
      this.setLook(made.look, made.theme, width, height, wide);
      const sheet = sheets!.draw(first, from, to, () => super.paint(width, height, wide, made));
      const [{ projection, view }] = made.camera.views;
      const [right, bottom] = [wide.left + Math.round(scene.width * place.scale), wide.top + Math.round(scene.height * place.scale)];
      widen(sheet.projection, projection, [0, 0, width, height], [wide.left, height - bottom, right, height - wide.top]);
      sheet.view.set(view);
    } finally {
      this.solid = solid;
      this.maps = maps;
    }
    this.chooseMood(scene.look, scene.theme, 0);
    this.setLook(scene.look, scene.theme, forWidth, forHeight, place);
  }

  /** The still picture and its depth, on the whole canvas. */
  private layDown(width: number, height: number, shown = this.sheets!.shown, test: GLenum = this.gl.ALWAYS) {
    const { gl, faded, slides } = this;
    const { other } = this.sheets!;
    this.lay ??= this.link(LAY_VERTEX, LAY_FRAGMENT);
    const { program, at } = this.lay;
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    [faded < FADE && other ? other.color : shown.color, shown.color, shown.depth].forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + UNIT + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i([at.lastColor, at.nextColor, at.nextDepth][i], UNIT + i);
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform4fv(at.last, slides[0]);
    gl.uniform4fv(at.next, slides[1]);
    gl.uniform1f(at.share, faded / FADE);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(test);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);
  }
}
