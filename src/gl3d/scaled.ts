/**
 * The renderer of a game whose camera goes forward, with texts and buttons over the scene: 60 pictures per second first. docs/3D_GAMES.md.
 *
 * The canvas always has all its pixels, so what is written stays sharp and nothing on it moves. On a slow device the scene alone is drawn on a smaller
 * picture. It always comes to the canvas as a picture with smooth edges: a canvas that smooths them once more would cost as much as the lights. Nothing can be kept from one frame to the next, as fluid.ts does: here everything moves.
 */
import type { Step } from './fluidMeter';
import { checkFrame, createPicture, createStore, freeStore, resolve, type Store, UNIT } from './offscreen';
import { MOST_PIXELS, pixelRatioFor, QUALITIES } from './quality';
import type { Placement, Program } from './renderer';
import type { SceneInit } from './scene';
import { SteppedRenderer } from './stepped';

/**
 * Pixels go before the lights, so that a device that gets slower in the middle of a round first loses what is seen the least. `ratio`: share of the
 * pixels that a canvas can have, on each side. The last level with lights is kept down to 25 pictures per second.
 */
export const SCALED_STEPS: readonly Step[] = [
  { level: 'high', ratio: 1, cost: 1 },
  { level: 'high', ratio: 0.72, cost: 0.65 },
  { level: 'medium', ratio: 0.72, cost: 0.6 },
  { level: 'low', ratio: 0.72, cost: 0.48 },
  { level: 'low', ratio: 0.6, cost: 0.38, most: 40 },
  { level: 'plain', ratio: 0.55, cost: 0.2 },
];

const LAY_VERTEX = `#version 300 es
out vec2 place;
void main() {
  place = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(place * 2.0 - 1.0, 0.0, 1.0);
}`;
const LAY_FRAGMENT = `#version 300 es
precision mediump float;
in highp vec2 place;
uniform sampler2D picture;
out vec4 result;
void main() {
  result = vec4(texture(picture, place).rgb, 1.0);
}`;

/** The small picture, and the samples it is made from. */
interface Small { width: number; height: number; store: Store; picture: WebGLTexture; frame: WebGLFramebuffer }

export class ScaledRenderer extends SteppedRenderer {
  static override readonly beside = true;
  /** Pixels of the scene for one of the canvas, on each side. */
  #share = 1;
  private small: Small | null = null;
  private lay: Program | null = null;
  /** The device cannot draw beside the canvas. */
  #refused = false;

  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    super(gl, init, undefined, SCALED_STEPS);
  }

  /** The canvas is that of the best level, whatever the step is. */
  override pixelRatioFor(cssWidth: number, cssHeight: number, device: number): number {
    this.scene.resolution = this.meter.ratio;
    const canvas = pixelRatioFor(QUALITIES.high, cssWidth, cssHeight, device);
    const affordable = Math.max(1, Math.sqrt(MOST_PIXELS / Math.max(1, cssWidth * cssHeight)));
    this.#share = Math.min(1, Math.min(this.quality.pixelRatio, this.meter.ratio * affordable) / canvas);
    return canvas;
  }

  /** Use the canvas's native pixels, up to the GPU's framebuffer limit. */
  protected nativePixels(cssWidth: number, cssHeight: number, device: number): number {
    const limit = this.gl.getParameter(this.gl.MAX_RENDERBUFFER_SIZE) as number;
    this.#share = 1;
    return Math.min(device, limit / Math.max(1, cssWidth, cssHeight));
  }

  override setup() {
    // Those of a lost context are gone with it.
    this.small = this.lay = null;
    super.setup();
  }

  protected override releaseSolid() {
    super.releaseSolid();
    this.#drop();
    if (this.lay) this.gl.deleteProgram(this.lay.program);
    this.lay = null;
  }

  #drop() {
    const { gl, small } = this;
    if (!small) return;
    freeStore(gl, small.store);
    gl.deleteFramebuffer(small.frame);
    gl.deleteTexture(small.picture);
    this.small = null;
  }

  override draw(width: number, height: number, now: number, place: Placement) {
    this.#prepare(Math.round(width * this.#share), Math.round(height * this.#share));
    const { small } = this;
    if (!small) return super.draw(width, height, now, place);
    const share = small.width / width;
    // On whole pixels, as on the canvas.
    super.draw(small.width, small.height, now, { left: Math.round(place.left * share), top: Math.round(place.top * share), scale: place.scale * share });
    this.#layDown(width, height, small);
  }

  /** Has the picture ready at this size, or none on a device that refuses it: the scene then goes straight to the canvas. */
  #prepare(width: number, height: number) {
    if (this.small?.width === width && this.small.height === height) return;
    this.#drop();
    if (this.#refused) return;
    const { gl } = this;
    try {
      this.lay ??= this.link(LAY_VERTEX, LAY_FRAGMENT);
      const store = createStore(gl, width, height);
      const picture = createPicture(gl, gl.RGBA8, gl.LINEAR, width, height);
      const frame = gl.createFramebuffer();
      this.small = { width, height, store, picture, frame };
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
      checkFrame(gl, () => this.#drop());
    } catch (error) {
      console.warn('The scene keeps all its pixels on this device.', error);
      this.#refused = true;
    }
  }

  /** The maps are ready, and nothing else is drawn before the end of the scene. */
  protected override paint(width: number, height: number, place: Placement) {
    if (this.small) this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.small.store.frame);
    super.paint(width, height, place);
  }

  #layDown(width: number, height: number, small: Small) {
    const { gl } = this;
    resolve(gl, small.store.frame, small.frame, small.width, small.height, gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const { program, at } = this.lay!;
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0 + UNIT);
    gl.bindTexture(gl.TEXTURE_2D, small.picture);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(at.picture, UNIT);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
  }
}
