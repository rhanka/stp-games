import { SteppedRenderer } from '../../../gl3d/stepped';
import { LIT_VERTEX, PLAIN_VERTEX, PLAIN_FRAGMENT } from '../../../gl3d/shaders';
import type { Placement, Recorded } from '../../../gl3d/renderer';
import { atlasShaders } from '../../../gl3d/wcr1/atlasShaders';
import { snowShaders } from './snowShader';
import type { Batch, SceneInit } from '../../../gl3d/scene';
import { MOST_PIXELS, type Quality } from '../../../gl3d/quality';
import { RunMeter } from './runQuality';
import { RIDER_PAGE } from './rig';
import { gpuReadout } from './gpu';

/** The renderer of the run: the riders on their rig, the painted horizon, the marks and the soft discs, the snow. */
export class RunRenderer extends SteppedRenderer {
  declare protected readonly meter: RunMeter;
  readonly #opaque: Batch[] = [];
  readonly #blended: Batch[] = [];
  readonly #readout?: ReturnType<typeof gpuReadout>;
  #drew = false;
  #retried = false;

  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    const own = { ...init, level: init.level === 'low' ? 'low' : 'medium' } as const;
    // Three full-size pictures can already be queued before the first timing sample.
    // Use the backend only as a starting hint for the race, never for the chooser.
    const info = init.name && gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    const software = /swiftshader|llvmpipe|softpipe|software rasterizer|basic render driver/i.test(name);
    super(gl, own, undefined, undefined, new RunMeter(own, software));
    if (init.name && new URLSearchParams(globalThis.location?.search).get('debug') === 'gpu') this.#readout = gpuReadout(gl, name);
  }

  override finish() {
    super.finish();
    this.#drew = true;
    this.#readout?.frame(this.lastDrawn, this.failure === undefined ? this.level : 'plain');
  }

  override newRound() {
    // The first newRound follows construction. A rejected link gets one more
    // chance after playing a round, never a compile loop in the middle of it.
    const retry = this.#drew && this.failure !== undefined && !this.#retried;
    this.#drew = false;
    const changed = super.newRound();
    if (!retry || this.gl.isContextLost()) return changed;
    this.#retried = true;
    this.releaseSolid();
    this.setupSolid();
    this.shown = null;
    return true;
  }

  override dispose() {
    this.#readout?.dispose();
    super.dispose();
  }

  // Each rider has a soft disc that lies on the snow. Shadow maps that move with the eye would draw the whole mountain twice more.
  override get quality(): Quality {
    return { ...super.quality, taps: 0, reads: 0 };
  }

  override setImage(image: SceneInit['image']) {
    const changed = image !== this.meter.image;
    if (changed) this.interruptTiming();
    const resized = changed && this.meter.resetRelief();
    return super.setImage(image) || resized;
  }

  interruptTiming() {
    this.lastDrawn = 0;
    this.measure(performance.now());
    this.meter.rewarm();
  }

  /** Leave a spare turn at the floor, even when the clock cannot measure the work. */
  readyToDraw(now: number) {
    this.meter.refresh(now);
    const elapsed = now - this.lastDrawn;
    return !this.meter.atFloor || this.lastDrawn === 0 || !(elapsed >= 0 && elapsed < this.meter.spacing);
  }

  protected override paint(width: number, height: number, place: Placement, shot: Recorded = this.scene) {
    const { camera, batches } = shot;
    if (this.failure !== undefined || camera?.views.length !== 1) return super.paint(width, height, place, shot);
    super.paint(width, height, place, { ...shot, camera: null });
    // A still batch keeps its original position, even when its strip of snow is recycled.
    // Draw the riders first and the panorama last so depth can reject covered pixels.
    const opaque = this.#opaque, blended = this.#blended;
    opaque.length = blended.length = 0;
    let horizon: Batch | undefined;
    for (const batch of batches) {
      if (!batch.count) continue;
      if (batch.translucent) blended.push(batch);
      else if (batch.model?.atlas) horizon = batch;
      else if (batch.model?.joints) opaque.push(batch);
    }
    for (const batch of batches) {
      if (batch.count && !batch.translucent && !batch.model?.joints && !batch.model?.atlas) opaque.push(batch);
    }
    if (horizon) opaque.push(horizon);
    this.drawBatches(width, height, place, opaque, camera.views);
    // The sky triangle fills depth 1 after the opaque shapes and before the powder and tracks blend over it.
    const { gl } = this;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    this.drawBackdrop(width, height);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    if (blended.length) this.drawBatches(width, height, place, blended, camera.views);
    else gl.enable(gl.BLEND);
  }

  protected override free(batch: Batch) {
    // The horizon owns its picture. Another race on the same renderer brings a new one.
    const atlas = batch.model?.atlas;
    if (atlas) {
      this.gl.deleteTexture(this.atlasCache.get(atlas) ?? null);
      this.atlasCache.delete(atlas);
    }
    super.free(batch);
  }

  protected override link(vertex: string, fragment: string) {
    return super.link(vertex, fragment, (v, f) => {
      // Use the compact model interface only for low detail. A real fallback
      // must keep the unlit program and its own uniforms.
      const low = v === LIT_VERTEX && this.level === 'low';
      return this.runShaders(...(low ? atlasShaders(PLAIN_VERTEX, PLAIN_FRAGMENT) : atlasShaders(v, f)), low);
    });
  }

  protected runShaders(vertex: string, fragment: string, low: boolean): [string, string] {
    // Replace the adjacent-joint skinning for cars with the studio rig’s two arbitrary joints.
    vertex = vertex.replace('joints[16];', 'joints[22];').replace(/if\s*\(vUV\.z\s*<\s*-0\.5\s*&&\s*j\s*>=\s*0\)\s*\{[^}]*\}/, `
  if (vUV.z == float(${RIDER_PAGE})) {
    mat3x4 m = joints[int(within.z)];
    m += (joints[int(within.x)] - m) * within.y;
    p = vec4(p, 1.0) * m;
    n = vec4(n, 0.0) * m;
  }`);
    fragment = fragment.replace(/float page\s*=\s*round\(vUV\.z\);/, `$&
  if (page == -5.0) {
    vec4 photo = texture(modelAtlas, vUV.xy);
    if (photo.a < 0.48) discard;
    vec3 srgb = mix(photo.rgb * 12.92, 1.055 * pow(max(photo.rgb, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.00313, photo.rgb));
    res = vec4(srgb, 1.0);
    return;
  }
  if (page == 3.0) {
    vec3 d = vUV.xxx + vec3(0.0, .31, -.54);
    vec3 bands = exp(-vec3(9.0, 35.0, 39.0) * d * d);
    float mask = (1.0 - smoothstep(.73, 1.0, abs(vUV.x))) * vUV.y;
    float alpha = mask * dot(vec3(.30, .19, .49), bands);
    res = vec4(mix(vec3(.37,.50,.67), vec3(.98,.99,1.0), bands.z) * alpha, alpha);
    return;
  }
  if (page == 4.0) {
    float alpha = .48 * (1.0 - smoothstep(.28, 1.0, length(vUV.xy)));
    res = vec4(vec3(.21,.34,.53) * alpha, alpha);
    return;
  }`);
    if (vertex.includes('out vec3 vUV;')) {
      vertex = vertex.replace('flat out vec4 vColor;', 'out vec4 vColor;');
      fragment = fragment.replace('flat in vec4 vColor;', 'in vec4 vColor;');
    }
    return snowShaders(vertex, fragment, low);
  }
}

/** Keep the canvas antialiased. A context can move between medium and low within one run. */
export class RaceRenderer extends RunRenderer {
  override pixelRatioFor(width: number, height: number, device: number) {
    const ratio = super.pixelRatioFor(width, height, device);
    const short = Math.max(1, Math.min(width, height));
    if (this.meter.image === 'belle') return Math.max(480 / short, ratio);
    const full = Math.min(ratio, Math.sqrt(MOST_PIXELS / Math.max(1, width * height)));
    // A single rider has its own budget. Only the full race uses the stored hint and the temporary steps.
    const normal = Math.max(full * this.meter.ratio, Math.min(full, 720 / short));
    const desired = this.meter.atFloor ? Math.min(full, this.meter.lines / short) : normal;
    return Math.max(480 / short, desired);
  }
}
