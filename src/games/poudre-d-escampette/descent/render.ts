import { SteppedRenderer } from '../../../gl3d/stepped';
import { snowShaders } from './snowShader';
import type { SceneInit } from '../../../gl3d/scene';
import { type Quality, pixelRatioFor } from '../../../gl3d/quality';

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
    return pixelRatioFor(this.quality, width, height, device) * this.meter.ratio;
  }

  protected override extendShaders(vertex: string, fragment: string): [string, string] {
    // Each studio vertex uses two arbitrary joints. The car format keeps its adjacent-joint encoding.
    vertex = vertex.replace('joints[16];', 'joints[22];').replace(/if\s*\(vUV\.z\s*<\s*-0\.5\s*&&\s*j\s*>=\s*0\)/, `
  if (vUV.z == -4.0) {
    mat3x4 m = joints[int(within.z)];
    m += (joints[int(within.x)] - m) * within.y;
    p = vec4(p, 1.0) * m;
    n = vec4(n, 0.0) * m;
  } else if (vUV.z < -0.5 && vUV.z > -3.5 && j >= 0)`);
    fragment = fragment.replace(/float page\s*=\s*round\(vUV\.z\);/, `float page = round(vUV.z);
  if (page == -5.0) {
    vec4 photo = texture(modelAtlas, vUV.xy);
    if (photo.a < 0.48) discard;
    vec3 srgb = mix(photo.rgb * 12.92, 1.055 * pow(max(photo.rgb, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.00313, photo.rgb));
    res = vec4(srgb, 1.0);
    return;
  }
  if (page == 3.0) {
    float d = vUV.x;
    float groove = exp(-9.0*d*d);
    float dark = exp(-35.0*(d+.31)*(d+.31));
    float light = exp(-39.0*(d-.54)*(d-.54));
    float mask = (1.0 - smoothstep(.73, 1.0, abs(d))) * vUV.y;
    float alpha = mask * (.30 * groove + .19 * dark + .49 * light);
    res = vec4(mix(vec3(.37,.50,.67), vec3(.98,.99,1.0), light) * alpha, alpha);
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
