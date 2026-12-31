import { SteppedRenderer } from '../../../gl3d/stepped';
import { atlasShaders } from '../../../gl3d/wcr1/atlasShaders';
import { snowShaders } from './snowShader';
import type { Batch, Model, SceneInit } from '../../../gl3d/scene';
import type { Renderer3D } from '../../../gl3d/types';
import type { Quality } from '../../../gl3d/quality';

const empty = () => {};

/** A mesh already baked into the engine's vertex format. Its identity keeps the batch in place. */
export function drawModel(r: Renderer3D, name: string, model: Model, translucent?: boolean) {
  r.still(name, () => model, empty, model, translucent);
}

export class DescentRenderer extends SteppedRenderer {
  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    super(gl, { ...init, level: init.level === 'low' ? 'low' : 'medium', name: 'poudre-d-escampette/combe' }, undefined, [
      { level: 'medium', ratio: 1, cost: 1 },
      { level: 'medium', ratio: 0.84, cost: 0.72 },
      { level: 'low', ratio: 0.95, cost: 0.58 },
      { level: 'low', ratio: 0.8, cost: 0.43 },
      { level: 'low', ratio: 0.60, cost: 0.25 },
    ]);
  }

  // The descent uses conforming contact shadows. Moving the shared shadow maps with the camera costs two terrain passes.
  override get quality(): Quality {
    return { ...super.quality, taps: 0, reads: 0 };
  }

  override pixelRatioFor(width: number, height: number, device: number) {
    return super.pixelRatioFor(width, height, device) * this.meter.ratio;
  }

  protected override free(batch: Batch) {
    // Each panorama layer owns its atlas. A replay replaces it on the same renderer.
    const atlas = batch.model?.atlas;
    if (atlas) {
      this.gl.deleteTexture(this.atlasCache.get(atlas) ?? null);
      this.atlasCache.delete(atlas);
    }
    super.free(batch);
  }

  protected override link(vertex: string, fragment: string) {
    return super.link(vertex, fragment, (v, f) => this.descentShaders(...atlasShaders(v, f)));
  }

  protected descentShaders(vertex: string, fragment: string): [string, string] {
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
