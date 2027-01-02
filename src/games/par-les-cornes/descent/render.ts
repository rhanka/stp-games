import { SteppedRenderer } from '../../../gl3d/stepped';
import { atlasShaders } from '../../../gl3d/wcr1/atlasShaders';
import { snowShaders } from './snowShader';
import type { Batch, SceneInit } from '../../../gl3d/scene';
import type { Quality } from '../../../gl3d/quality';
import { RunQuality } from './runQuality';

const LEAST_RATIO = 0.375;
const SLOW_FRAME_SPACING = 33; // ms between submissions on the lightest setting

/** The renderer of the run: the riders on their rig, the painted horizon, the marks and the soft discs, the snow. */
export class RunRenderer extends SteppedRenderer {
  #relief = new RunQuality();
  #pending: WebGLSync | null = null;

  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    super(gl, { ...init, level: init.level === 'low' ? 'low' : 'medium', name: 'par-les-cornes' }, undefined, [
      { level: 'medium', ratio: 1, cost: 1 },
      { level: 'medium', ratio: 0.84, cost: 0.72 },
      { level: 'low', ratio: 0.95, cost: 0.58 },
      { level: 'low', ratio: 0.8, cost: 0.43 },
      { level: 'low', ratio: LEAST_RATIO, cost: 0.13 },
    ]);
  }

  // Each rider has a soft disc that lies on the snow. Shadow maps that move with the eye would draw the whole mountain twice more.
  override get quality(): Quality {
    return { ...super.quality, taps: 0, reads: 0 };
  }

  override pixelRatioFor(width: number, height: number, device: number) {
    const ratio = this.#relief.limited && this.meter.image !== 'belle' ? LEAST_RATIO : this.meter.ratio;
    return super.pixelRatioFor(width, height, device) * ratio;
  }

  override newRound() {
    const resized = this.#relief.newRound();
    return super.newRound() || resized;
  }

  override setImage(image: SceneInit['image']) {
    const resized = image !== this.meter.image && this.#relief.newRound();
    return super.setImage(image) || resized;
  }

  interruptTiming() {
    this.resetFrameTiming();
    this.#relief.warmUp();
  }

  protected override sampleQuality(interval: number, work?: number) {
    if (this.meter.image === 'belle') return false;
    if (this.meter.ratio === LEAST_RATIO) {
      // Judge the work of the frame without counting the deliberate spare turn.
      return work !== undefined && interval < 500 && super.sampleQuality(work, work);
    }
    const action = this.#relief.add(interval, work);
    if (action === 'resize') return true;
    if (action !== 'measure' || !super.sampleQuality(interval, work)) return false;
    this.#relief.warmUp();
    return true;
  }

  #atFloor() {
    return this.meter.image !== 'belle' && (this.#relief.limited || this.meter.ratio === LEAST_RATIO);
  }

  /** Keep one frame in flight at the floor and yield a turn after it completes. */
  readyToDraw(now: number) {
    const { gl } = this;
    if (!this.#atFloor() || gl.isContextLost()) return true;
    if (this.#pending) {
      if (gl.isSync(this.#pending) && gl.clientWaitSync(this.#pending, gl.SYNC_FLUSH_COMMANDS_BIT, 0) === gl.TIMEOUT_EXPIRED) return false;
      this.#clearPending();
      return false;
    }
    return now - this.lastDrawn >= SLOW_FRAME_SPACING;
  }

  override finish() {
    super.finish();
    this.#clearPending();
    if (this.#atFloor()) this.#pending = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }

  override dispose() {
    this.#clearPending();
    super.dispose();
  }

  #clearPending() {
    if (this.#pending && this.gl.isSync(this.#pending)) this.gl.deleteSync(this.#pending);
    this.#pending = null;
  }

  protected override get depthTestBackdrop() { return true; }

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
    return super.link(vertex, fragment, (v, f) => this.runShaders(...atlasShaders(v, f)));
  }

  protected runShaders(vertex: string, fragment: string): [string, string] {
    // Replace the adjacent-joint skinning for cars with the studio rig’s two arbitrary joints.
    vertex = vertex.replace('joints[16];', 'joints[22];').replace(/if\s*\(vUV\.z\s*<\s*-0\.5\s*&&\s*j\s*>=\s*0\)\s*\{[^}]*\}/, `
  if (vUV.z == -4.0) {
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
    return snowShaders(vertex, fragment, this.level !== 'low');
  }
}
