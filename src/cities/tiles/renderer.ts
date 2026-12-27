import { SceneRenderer } from '../../gl3d/renderer';
import { LIT_VERTEX } from '../../gl3d/shaders';

/** Local coordinates and a per-front bay width give the base tile windows at every distance. */
const WINDOWS = `
float mask(float value, float low, float high, float aa) {
  return smoothstep(low - aa, low + aa, value) * (1.0 - smoothstep(high - aa, high + aa, value));
}
vec4 facadePaint(vec3 stone) {
  float bay = -vOwn.y;
  float u = dot(vLocal.xz, normalize(vec2(-vShape.z, vShape.x))) / bay;
  float y = vLocal.y - 4.3;
  vec2 aa = clamp(fwidth(vec2(u, y)), vec2(0.003), vec2(0.22, 0.75));
  float bayIndex = floor(u);
  float x = abs(fract(u) - 0.5);
  float floorIndex = floor(y / 3.14);
  float h = y < 0.0 ? vLocal.y : mod(y, 3.14);
  float lo = y < 0.0 ? 0.55 : 0.37;
  float hi = y < 0.0 ? 3.1 : 2.55;
  float width = min(0.28, 0.74 / bay);
  float recess = (1.0 - smoothstep(width - aa.x, width + aa.x, x)) * mask(h, lo, hi, aa.y);
  float surround = (1.0 - smoothstep(width + 0.036 - aa.x, width + 0.036 + aa.x, x))
    * mask(h, lo - 0.13, hi + 0.12, aa.y);
  float pane = (1.0 - smoothstep(width - 0.045 - aa.x, width - 0.045 + aa.x, x))
    * mask(h, lo + 0.11, hi - 0.14, aa.y);
  float frame = (1.0 - smoothstep(0.018 - aa.x, 0.018 + aa.x, x)) + mask(h, hi - 0.57, hi - 0.51, aa.y);
  float course = 1.0 - smoothstep(0.012, 0.012 + aa.y, abs(mod(vLocal.y + 0.29, 0.57) - 0.285));
  float band = mask(h, 0.08, 0.22, aa.y);
  vec3 wall = stone * (1.0 - 0.045 * course + 0.13 * band + 0.17 * surround);
  float lamp = vOwn.z * step(0.76, fract(sin(bayIndex * 8.14 + floorIndex * 33.3 + stone.r * 81.2) * 4238.7));
  vec3 glass = mix(vec3(0.023, 0.034, 0.049), vec3(0.37, 0.17, 0.068), lamp);
  vec3 inside = mix(stone * 0.43, glass * (0.73 + 0.38 * clamp((h - lo) / (hi - lo), 0.0, 1.0)), pane);
  inside = mix(inside, stone * 0.65, pane * clamp(frame, 0.0, 1.0));
  return vec4(mix(wall, inside, recess), lamp * pane * recess * (1.0 - clamp(frame, 0.0, 1.0)));
}
`;

export class TileRenderer extends SceneRenderer {
  protected override link(vertex: string, fragment: string) {
    if (vertex === LIT_VERTEX) {
      fragment = fragment
        .replace('void main() {\n  vec3 base = vColor.rgb;', WINDOWS + `
void main() {
  bool front = vOwn.y < 0.0;
  vec4 pattern = front ? facadePaint(vColor.rgb) : vec4(vColor.rgb, 0.0);
  vec3 base = pattern.rgb;`)
        .replace('rgb += vColor.rgb * vOwn.z;', 'rgb += front ? vec3(0.62, 0.28, 0.09) * pattern.a : vColor.rgb * vOwn.z;');
    }
    return super.link(vertex, fragment);
  }
}
