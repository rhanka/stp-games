import { SceneRenderer } from '../../gl3d/renderer';
import type { Quality } from '../../gl3d/quality';
import { INSTANCE_FLOATS, Scene, type Batch } from '../../gl3d/scene';
import { LIT_VERTEX } from '../../gl3d/shaders';
import type { Color } from '../../gl/types';
import { LANDMARK_SEED } from './opera';
import { BALCONY_SEED, FACADE_STYLE_STEP, GROUND_BASE, GROUND_VARIATION, MODELED_BALCONY_SEED, STOREFRONT_SEED, STOREY_BASE, STOREY_VARIATION } from './buildings';
import { SHOP_PAINT, SHOP_SIGN_SEED } from './shopSigns';
import { STREET_FIXTURE_REACH, STREET_FIXTURE_SEED } from './model';
import { ASPHALT_SEED, GUTTER_SEED } from './streets';

// Used in both the fullscreen backdrop and the surfaces that dissolve into it.
const CLOUDS = `
  if (backTop.g > 0.26) {
    vec2 cloud = vec2((q.x - 0.5) * canvasSize.x / canvasSize.y, q.y);
    float veil = 0.0;
    for (int i = 0; i < 5; i++) {
      float shift = float(i);
      vec2 at = (cloud - vec2(-0.66 + shift * 0.31, 0.18 + 0.055 * sin(shift * 4.1))) *
        vec2(5.7 + shift * 0.48, 27.0 + 7.0 * sin(shift * 7.5));
      float edge = 0.22 * sin(at.x * 5.0 + at.y * 3.5) + 0.11 * sin(at.x * 12.1 - at.y * 5.0);
      veil = max(veil, 1.0 - smoothstep(0.18, 1.35, dot(at, at) + edge));
    }
    c = mix(c, vec3(0.90, 0.92, 0.91), veil * 0.38);
  }
`;

/** Local coordinates and a per-front bay width give the base tile windows at every distance. */
const WINDOWS = `
in float vBayPhase;
${SHOP_PAINT}
float mask(float value, float low, float high, float aa) {
  return smoothstep(low - aa, low + aa, value) * (1.0 - smoothstep(high - aa, high + aa, value));
}
vec3 groundPaint(vec3 paint) {
  vec2 p = vWorld.xz;
  if (vOwn.y == ${ASPHALT_SEED}.0) {
    float patches = texture(grain, p * 0.061).b - 0.5;
    float fine = texture(grain, p * 0.69).g - 0.5;
    return paint * (1.0 + 0.15 * patches + 0.12 * fine);
  }
  bool gutter = vOwn.y == ${GUTTER_SEED}.0;
  vec2 blocks = p / (gutter ? vec2(0.20, 0.23) : vec2(0.72, 0.53));
  vec2 aa = max(fwidth(blocks), vec2(0.003));
  blocks.x += mod(floor(blocks.y), 2.0) * 0.5;
  vec2 gap = 0.5 - abs(fract(blocks) - 0.5);
  vec2 seam = 1.0 - smoothstep(vec2(0.012), vec2(0.023) + aa, gap);
  float detail = 1.0 - smoothstep(0.08, 0.48, max(aa.x, aa.y));
  float tone = fract(sin(dot(floor(blocks), vec2(21.7, 13.8))) * 138.81) - 0.5;
  return paint * (1.0 + detail * (tone * 0.15 - max(seam.x, seam.y) * (gutter ? 0.45 : 0.21)));
}
vec3 zincPaint(vec3 zinc) {
  float bay = -vOwn.y - 512.0;
  float u = dot(vLocal.xz, normalize(vec2(-vSh.z, vSh.x))) / bay;
  float x = abs(fract(u) - 0.5);
  float y = vLocal.y;
  vec2 aa = max(vec2(0.002), fwidth(vec2(u, y)));
  float standingSeam = 1.0 - smoothstep(0.009, 0.009 + aa.x, abs(fract(u * 4.0) - 0.5));
  float pediment = 1.99 - x * bay * 0.44;
  float trim = (1.0 - smoothstep(0.72 / bay - aa.x, 0.72 / bay + aa.x, x)) * mask(y, 0.34, pediment, aa.y);
  float pane = (1.0 - smoothstep(0.46 / bay - aa.x, 0.46 / bay + aa.x, x)) * mask(y, 0.53, 1.77, aa.y);
  return mix(mix(zinc * (1.0 - 0.15 * standingSeam), zinc * 2.05, trim), zinc * 0.28, pane);
}
vec4 facadePaint(vec3 stone) {
  float seed = mod(-vOwn.y, ${MODELED_BALCONY_SEED}.0);
  bool modeledBalconies = -vOwn.y >= ${MODELED_BALCONY_SEED}.0;
  bool shop = seed >= ${STOREFRONT_SEED}.0;
  float style = floor(mod(seed, ${STOREFRONT_SEED}.0) / ${FACADE_STYLE_STEP}.0);
  float bay = mod(seed, ${FACADE_STYLE_STEP}.0);
  float u = vBayPhase;
  float top = vWorld.y - vLocal.y;
  float ground = min(top, ${GROUND_BASE} + style * ${GROUND_VARIATION});
  float upper = top - ground;
  float floors = floor(upper / (${STOREY_BASE} + style * ${STOREY_VARIATION}) + 0.5);
  float storey = max(0.1, upper / max(1.0, floors));
  float y = vWorld.y - ground;
  vec2 aa = clamp(fwidth(vec2(u, vWorld.y)), vec2(0.003), vec2(0.22, 0.75));
  float bayIndex = floor(u);
  float x = abs(fract(u) - 0.5);
  float floorIndex = y < 0.0 ? -1.0 : floor(y / storey);
  float h = y < 0.0 ? vWorld.y : mod(y, storey);
  bool display = shop && y < 0.0;
  float lo = y < 0.0 ? (display ? 0.28 : 0.61) : storey * 0.16;
  float hi = y < 0.0 ? ground - (display ? 0.63 : 0.71) : storey * (0.78 + style * 0.025);
  float width = display ? 0.43 : min(0.24 + style * 0.025, 0.83 / bay);
  if (!display && (style == 0.0 || (style == 2.0 && floorIndex == 0.0))) {
    hi -= 0.29 * (1.0 - sqrt(max(0.0, 1.0 - (x / width) * (x / width))));
  }
  float openings = (y < 0.0 || floors > 0.0) ? 1.0 : 0.0;
  float recess = openings * (1.0 - smoothstep(width - aa.x, width + aa.x, x)) * mask(h, lo, hi, aa.y);
  float surround = openings * (1.0 - smoothstep(width + 0.068 - aa.x, width + 0.068 + aa.x, x))
    * mask(h, lo - 0.19, hi + 0.16, aa.y);
  float pane = (1.0 - smoothstep(width - 0.046 - aa.x, width - 0.046 + aa.x, x))
    * mask(h, lo + 0.11, hi - 0.14, aa.y);
  float frameX = display ? abs(x - 0.145) : x;
  float frame = (1.0 - smoothstep(0.019 - aa.x, 0.019 + aa.x, frameX)) + mask(h, hi - 0.57, hi - 0.51, aa.y);
  float course = 1.0 - smoothstep(0.012, 0.012 + aa.y, abs(mod(vWorld.y + 0.29, 0.57) - 0.285));
  float band = mask(h, 0.08, 0.22, aa.y);
  float cornice = max(mask(vWorld.y, ground - 0.16, ground + 0.07, aa.y), mask(vWorld.y, top - 0.39, top, aa.y));
  float plinth = mask(vWorld.y, -0.2, 0.31, aa.y);
  vec3 wall = stone * (1.0 - 0.062 * course + 0.12 * band + 0.22 * surround + 0.17 * cornice - 0.24 * plinth);
  float variety = fract(sin(bayIndex * 8.14 + floorIndex * 33.3 + stone.r * 81.2) * 4238.7);
  float lamp = vOwn.z * step(display ? 0.18 : 0.77, variety);
  vec3 dayGlass = mix(vec3(0.023, 0.034, 0.049), vec3(0.084, 0.108, 0.103), style / 5.0 + (display ? 0.35 : 0.0));
  float curtainEdge = (fract(u) - 0.5) * (variety > 0.5 ? -1.0 : 1.0);
  float curtain = mask(curtainEdge, 0.022 + 0.078 * variety, width, aa.x);
  float curtainFold = 0.65 + 0.15 * cos(u * 126.0) * (1.0 - smoothstep(0.007, 0.05, aa.x));
  if (!display && variety > 0.32 && vOwn.z < 0.1) dayGlass = mix(dayGlass, stone * curtainFold, curtain);
  vec3 glass = mix(dayGlass, vec3(0.37, 0.17, 0.068), lamp);
  vec3 inside = mix(stone * 0.43, glass * (0.73 + 0.38 * clamp((h - lo) / (hi - lo), 0.0, 1.0)), pane);
  inside = mix(inside, stone * 0.65, pane * clamp(frame, 0.0, 1.0));
  vec3 face = mix(wall, inside, recess);
  bool balconyRow = floors >= 1.0 && (floorIndex == min(1.0, floors - 1.0) ||
    floors >= 4.0 && floorIndex == min(4.0, floors - 1.0));
  if (balconyRow && !modeledBalconies) {
    float foot = storey * 0.15;
    float shadow = mask(h, foot - 0.21, foot - 0.028, aa.y);
    float rails = max(mask(h, foot, foot + 0.12, aa.y), mask(h, foot + 0.76, foot + 0.87, aa.y));
    float uprights = mask(h, foot + 0.1, foot + 0.78, aa.y) *
      (1.0 - smoothstep(0.075, 0.075 + aa.x * 4.0, abs(fract(u * 4.0) - 0.5)));
    face = mix(face * (1.0 - 0.45 * shadow), stone * 0.21, max(rails * 0.95, uprights * 0.72));
    lamp *= 1.0 - rails;
  }
  return vec4(face, lamp * pane * recess * (1.0 - clamp(frame, 0.0, 1.0)));
}
`;

export class TileScene extends Scene {
  kartOpacity = 1;

  protected override write(batch: Batch, x: number, y: number, z: number, width: number, height: number, depth: number,
    radius: number, color: Color) {
    const before = batch.count;
    super.write(batch, x, y, z, width, height, depth, radius, color);
    if (this.kartOpacity >= 1 || batch.count === before) return;
    const end = batch.count * INSTANCE_FLOATS;
    if (batch.shape === 'shadow') batch.data[end - 5] *= 0.55 + 0.45 * this.kartOpacity;
    else batch.data[end - 1] = 1 - this.kartOpacity;
  }
}

export class TileRenderer extends SceneRenderer {
  override get quality(): Quality {
    // The pilot has one colour pass. Keep the shared renderer's shadow-map
    // redraws out of the street budget as the camera crosses tile boundaries.
    return { ...super.quality, taps: 0 as const, reads: 0 as const, window: this.level === 'high' };
  }

  refreshQuality() {
    this.changeSolid();
  }

  protected override link(vertex: string, fragment: string) {
    fragment = fragment.replace('  if (glow.w > 0.0) {', CLOUDS + '  if (glow.w > 0.0) {');
    if (vertex === LIT_VERTEX) {
      vertex = vertex.replace('out vec3 vWorld;', 'out float vBayPhase;\nflat out float vKartVeil;\nout vec3 vWorld;')
        .replace('bool mdl = within.w < 0.5;', 'bool mdl = within.w < 0.5;\n  vBayPhase = own.w;\n  vKartVeil = mdl ? group.w : 0.0;');
      fragment = fragment
        .replace('void main() {\n  vec3 base = vColor.rgb;', WINDOWS + `
flat in float vKartVeil;
void main() {
  float sampleRank = fract(dot(floor(gl_FragCoord.xy), vec2(0.754877666, 0.569840296)));
  // Screen-door coverage keeps back faces from layering and karts in the opaque
  // depth pass. The retained samples carry the whole model at every fade level.
  if (sampleRank < vKartVeil) discard;
  if (vOwn.y == ${STREET_FIXTURE_SEED}.0 &&
    sampleRank < smoothstep(68.0, ${STREET_FIXTURE_REACH}.0, length(eye.xyz - vWorld))) discard;
  bool roof = vOwn.y < -512.0;
  bool balcony = vOwn.y == -${BALCONY_SEED}.0;
  bool shopSign = vOwn.y <= -${SHOP_SIGN_SEED}.0 && !roof;
  if (balcony) {
    float y = vLocal.y;
    float x = fract(vBayPhase);
    vec2 aa = clamp(fwidth(vec2(vBayPhase, y)), vec2(0.006), vec2(0.15));
    float stem = 1.0 - smoothstep(0.069, 0.069 + aa.x, min(x, 1.0 - x));
    float scroll = abs(length(vec2((x - 0.5) * 1.42, (y - 0.42) * 2.2)) - 0.32);
    float iron = max(stem, 1.0 - smoothstep(0.06, 0.06 + aa.x, scroll));
    iron = max(iron, max(mask(y, 0.01, 0.06, aa.y), mask(y, 0.76, 0.81, aa.y)));
    if (sampleRank >= iron) discard;
  }
  bool front = vOwn.y < 0.0 && !roof && !balcony && !shopSign;
  vec4 pattern = front ? facadePaint(vColor.rgb) : vec4(vColor.rgb, 0.0);
  vec3 base = roof ? zincPaint(pattern.rgb) : pattern.rgb;
  if (vOwn.y >= ${ASPHALT_SEED}.0 && vOwn.y <= ${GUTTER_SEED}.0) base = groundPaint(base);
  float ink = shopSign ? signInk(int(-vOwn.y) - ${SHOP_SIGN_SEED}, vBayPhase, vLocal.y) : 0.0;
  base = mix(base, vec3(0.96, 0.85, 0.63), ink);
  base = mix(base, vec3(0.43, 0.68, 0.76), vKartVeil * 0.38);`)
        .replace('rgb += vColor.rgb * vOwn.z;', 'rgb += front ? vec3(0.62, 0.28, 0.09) * pattern.a : (shopSign ? base : vColor.rgb) * vOwn.z;')
        .replace('float vel = clamp((vDp - fog.x) * fog.y, 0.0, 1.0);', `
  float landmark = vOwn.y == ${LANDMARK_SEED}.0 ? 85.0 : 0.0;
  float fogRate = fog.y / (1.0 + landmark * fog.y);
  float vel = clamp((length(eye.xyz - vWorld) - fog.x) * fogRate, 0.0, 1.0);
  if (landmark > 0.0) vel = pow(vel, 4.0);`);
    }
    return super.link(vertex, fragment);
  }
}
