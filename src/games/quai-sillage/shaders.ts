import { materialIndex } from "../../gl3d/materials";
import { LIT_VERTEX, PLAIN_VERTEX } from "../../gl3d/shaders";

const main = /void main\(\)\s*\{/;
const screenedModel = `
flat in float vModelMix;
bool showModel() {
  if (vModelMix == 0.0) return true;
  float dither = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  return vModelMix > 0.0 ? dither >= vModelMix : dither < 1.0 + vModelMix;
}
void main() {
  if (!showModel()) discard;
`;

/** Add imported car materials and transitions to the race programs. */
export function raceShaders(vertex: string, fragment: string): [string, string] {
  const plain = vertex === PLAIN_VERTEX;
  if (!plain && vertex !== LIT_VERTEX) return [vertex, fragment];
  // For race models, the instance seed is a signed blend threshold from -1 to 1.
  // Braking adds 3 to that seed and affects only the vertices marked as brake lamps.
  vertex = vertex.replace(main, `
flat out float vModelMix;
${plain ? "out vec2 vModelUv; flat out float vMapped; flat out float vBrake;" : ""}
void main() {
  float effect = within.w < 0.5 ? group.y : 0.0;
  float brakeOn = step(2.0, effect);
  vModelMix = effect - 3.0 * brakeOn;
  float brake = 1.35 * brakeOn * facet.w;
`).replace("gl_Position", `${plain ? "vBrake = brake;" : "vOwn.z += brake;"} gl_Position`);
  fragment = fragment.replace(main, screenedModel);
  if (plain) {
    vertex = vertex.replace(/vColor\s*=.*?;/, `
  vColor = color;
  vModelUv = within.xy;
  vMapped = within.w < -0.5 ? 1.0 : 0.0;`);
    fragment = fragment.replace(main, `
in vec2 vModelUv;
flat in float vMapped;
flat in float vBrake;
uniform sampler2D modelAtlas;
void main() {
  vec4 texel = vMapped > 0.5 ? texture(modelAtlas, vModelUv) : vec4(1.0);
`).replace("vColor.rgb", "(vColor.rgb * texel.rgb * (1.0 + 0.35 * (vBrake + 1.0 - texel.a)))");
  } else {
    vertex = vertex.replace(/vGrain\s*=.*?;/, `$&
  if (within.w < -0.5) vGrain.y = -1.0;`);
    fragment = fragment.replace("uniform vec4 eye;", `uniform sampler2D modelAtlas;
uniform vec4 eye;`).replace(/vec3 base\s*=.*?;/, `
  vec4 texel = vGrain.y < 0.0 ? texture(modelAtlas, vLocal.xy) : vec4(1.0);
  vec3 base = vColor.rgb * mix(texel.rgb / 12.92, pow((texel.rgb + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), texel.rgb));
`).replace(/rgb\s*\+=\s*vColor\.rgb\s*\*\s*vOwn\.z;/, `
  rgb += (vGrain.y < 0.0 ? base : vColor.rgb) * vOwn.z + base * 3.0 * (1.0 - texel.a);`);
  }
  return [vertex, fragment];
}

/** Instance tags for the dock floor and the light reflected just under each car. */
export const wetFloor = -4;
export const reflectedCar = -5;

const garageLight = `
flat in int vFinish;
flat in vec2 vAxis;
uniform sampler2D modelAtlas;

float panel(vec2 p, vec2 halfSize, float blur) {
  vec2 edge = 1.0 - smoothstep(halfSize - blur, halfSize + blur, abs(p));
  return edge.x * edge.y;
}

// The bay has long overhead strips and a city facade behind it. The same directional
// lights are visible in the clear coat, the glass and the wet ground.
vec3 dockReflection(vec3 ray, vec3 from, float blur) {
  vec3 light = mix(vec3(0.051, 0.065, 0.092), vec3(0.30, 0.43, 0.65),
    smoothstep(-0.10, 0.65, ray.y));
  vec2 roof = from.xz + ray.xz * ((3.65 - from.y) / max(0.08, ray.y));
  float strip = panel(vec2(fract(roof.x / 4.8 + 0.5) - 0.5, roof.y + 0.92),
    vec2(0.35, 0.26), blur) * smoothstep(0.04, 0.25, ray.y);
  float warm = panel(vec2(fract(roof.x / 5.7 + 0.5) - 0.5, roof.y - 2.35),
    vec2(0.33, 0.15), blur) * smoothstep(0.08, 0.28, ray.y);
  vec2 facade = from.xy + ray.xy * ((from.z + 11.45) / max(0.12, -ray.z));
  vec2 pane = fract(facade / vec2(1.11, 0.64) + vec2(0.17, 0.25)) - 0.5;
  float windows = panel(pane, vec2(0.16, 0.12), blur)
    * smoothstep(0.0, 0.48, facade.y) * (1.0 - smoothstep(2.75, 3.55, facade.y))
    * smoothstep(0.12, 0.46, -ray.z);
  // The open end of the garage fills in the paint and glazes the windshield.
  float door = panel(vec2(ray.x + 0.33, ray.y - 0.37), vec2(0.44, 0.25), 0.08 + blur)
    * smoothstep(0.18, 0.54, ray.z);
  float lintel = panel(vec2(ray.x - 0.15, ray.y - 0.63), vec2(0.60, 0.045), 0.024 + blur)
    * smoothstep(0.13, 0.46, ray.z);
  vec2 sideWindows = vec2(fract(ray.z * 3.2 + 0.23) - 0.5, ray.y - 0.23 - 0.08 * ray.z);
  float side = panel(sideWindows, vec2(0.28, 0.13), 0.055 + blur)
    * smoothstep(0.33, 0.68, abs(ray.x));
  return light + side * vec3(1.20, 1.70, 2.25) + door * vec3(0.50, 0.79, 1.25) + lintel * vec3(1.8, 2.5, 3.6) + strip * vec3(2.1, 3.0, 4.1) + warm * vec3(2.25, 0.86, 0.33)
    + windows * mix(vec3(1.65, 0.89, 0.43), vec3(1.18, 1.85, 2.75),
      step(0.35, fract(floor(facade.x / 1.11) * 0.43 + floor(facade.y / 0.64) * 0.61)));
}

vec4 coat() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(eye.xyz - vWorld * eye.w);
  float edge = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  float fresnel = edge * edge * edge * edge * edge;
  vec3 ray = reflect(-v, n);
  float spread = length(fwidth(ray));
  bool glass = vFinish == ${materialIndex("glass")};
  bool metal = vFinish == ${materialIndex("steel")};
  bool paint = vFinish == ${materialIndex("enamel")};
  bool rubber = vFinish == ${materialIndex("rubber")};
  vec4 texel = vGrain.y < 0.0 ? texture(modelAtlas, vLocal.xy) : vec4(1.0);
  vec3 pigment = vColor.rgb * texel.rgb;
  float key = max(dot(n, keyDir), 0.0);
  float fill = max(dot(n, rimDir), 0.0);
  float diffuse = 0.24 + 0.21 * max(n.y, 0.0) + 0.44 * key + 0.24 * fill;
  vec3 rgb = pigment * diffuse;
  if (rubber) {
    rgb = pigment * (0.58 + 0.48 * key) + vec3(0.018, 0.023, 0.031) * (0.25 + 0.75 * edge);
  } else if (glass || metal || paint) {
    vec3 environment = dockReflection(ray, vWorld, 0.035 + min(0.12, spread * 0.58));
    if (glass) {
      rgb = pigment * 0.115 + environment * (0.065 + 0.42 * fresnel);
    } else if (metal) {
      rgb = pigment * (0.88 + 0.26 * key) + environment * (0.19 + 0.22 * fresnel);
    } else {
      // A dielectric lacquer retains the pigment at normal incidence and
      // becomes a mirror towards the silhouette (Schlick Fresnel).
      rgb = pigment * diffuse * 0.71 + environment * (0.086 + 0.59 * fresnel);
    }
  } else {
    rgb += vec3(0.007, 0.009, 0.012) * (0.35 + 0.65 * edge);
  }
  rgb += pigment * (vOwn.z * 3.5 + 2.4 * (1.0 - texel.a));
  return vec4(dev(rgb), 1.0);
}

vec4 wetAsphalt() {
  vec3 v = normalize(eye.xyz - vWorld * eye.w);
  if (vNormal.y < 0.0) return vec4(dev(vColor.rgb), 1.0);
  float grainA = texture(grain, vWorld.xz * vec2(1.9, 2.7)).r;
  float grainB = texture(grain, vWorld.xz * vec2(0.19, 0.48)).g;
  vec2 ray = -v.xz + vec2(grainA, grainB) * 0.025;
  vec2 wall = vWorld.xy + vec2(ray.x, v.y) * ((vWorld.z + 11.45) / max(0.18, -ray.y));
  vec2 cells = fract(wall / vec2(1.11, 0.64) + vec2(0.17, 0.25)) - 0.5;
  float pane = panel(cells, vec2(0.13, 0.10), 0.24) * (1.0 - smoothstep(2.5, 3.5, wall.y));
  vec2 roof = vWorld.xz + ray * (3.65 / max(0.08, v.y));
  float strip = panel(vec2(fract(roof.x / 4.8 + 0.5) - 0.5, roof.y + 0.92), vec2(0.34, 0.09), 0.24);
  vec3 light = vec3(0.18, 0.29, 0.46) * (0.05 + strip * 0.55 + pane * 0.30);
  // This range is dim enough for a square-root approximation of the display transfer.
  return vec4(sqrt(vColor.rgb * (0.45 + 0.34 * grainA) + light * (0.24 + 0.25 * grainB)), 1.0);
}

float softShape(vec2 p, vec2 radius, float soft) {
  vec2 point = p / radius;
  return 1.0 - smoothstep(1.0 - soft, 1.0 + soft, dot(point, point));
}

// Trace the floor ray at the height of the sills and the cabin. Two soft silhouettes
// and the lamp pairs give a reflection that follows the turntable without a render target.
vec4 puddle() {
  vec3 v = normalize(eye.xyz - vWorld * eye.w);
  vec2 slope = vec2(dot(v.xz, vAxis), dot(v.xz, vec2(-vAxis.y, vAxis.x))) / max(0.12, v.y);
  vec2 p = vLocal.xz;
  float fade = smoothstep(0.0, 0.65, min(2.65 - abs(p.x), 5.0 - abs(p.y)));
  if (fade <= 0.0) return vec4(0.0);
  float ripple = texture(grain, vWorld.xz * vec2(0.93, 2.8)).g;
  vec2 sill = p - slope * 0.43 + vec2(ripple - 0.5, 0.0) * 0.22;
  vec2 roof = p - slope * 0.94;
  vec2 tyre = abs(p - slope * 0.16) - vec2(0.85, 1.36);
  float wheels = softShape(tyre, vec2(0.29, 0.40), 0.47);
  float body = softShape(sill, vec2(0.92, 2.13), 0.25);
  float cabin = softShape(roof, vec2(0.72, 1.17), 0.35);
  float shadow = softShape(p, vec2(1.13, 2.24), 0.40);
  vec2 lamp = p - slope * 0.49;
  float front = softShape(vec2(abs(lamp.x) - 0.69, lamp.y + 1.87), vec2(0.27, 0.37), 0.72);
  float rear = softShape(vec2(abs(lamp.x) - 0.72, lamp.y - 1.94), vec2(0.28, 0.40), 0.72);
  vec3 mirror = sqrt(vColor.rgb) * body * 0.19 + vec3(0.032, 0.044, 0.061) * cabin
    + vec3(0.14, 0.23, 0.31) * front + vec3(0.22, 0.026, 0.021) * rear;
  fade *= vColor.a;
  return vec4(mirror * fade * (0.65 + 0.55 * ripple), fade * (0.52 * shadow + 0.24 * body + 0.14 * cabin + 0.26 * wheels));
}
`;

/** These additions only link for the garage renderer. */
export function garageShaders(vertex: string, fragment: string): [string, string] {
  if (vertex !== LIT_VERTEX) return [vertex, fragment];
  vertex = vertex.replace(main, `
flat out int vFinish;
flat out vec2 vAxis;
void main() {
  vFinish = within.w < 0.5 ? int(own.x + 0.5) : min(-1, int(own.y));
  vAxis = own.y == ${reflectedCar}.0 ? normalize(vec2(row0.x, row2.x)) : vec2(1.0, 0.0);
`).replace(/gl_Position\s*=\s*projection\s*\*\s*eP;/, `
  if (within.w < -0.5) vGrain.y = -1.0;
  gl_Position = projection * eP;
  // The lightweight mesh can place window and paint overlays within quantisation
  // distance of another panel. Keep their depth ordering stable in this camera.
  if (within.w < 0.5 && vFinish == ${materialIndex("glass")}) gl_Position.z -= 0.00048 * gl_Position.w;
  if (within.w < 0.5 && vFinish == ${materialIndex("enamel")}) gl_Position.z -= 0.00020 * gl_Position.w;
`);
  fragment = fragment.replace(main, `${garageLight}
void main() {
  if (vFinish == ${wetFloor}) { res = wetAsphalt(); return; }
  if (vFinish == ${reflectedCar}) { res = puddle(); return; }
  if (vFinish >= 0) { res = coat(); return; }
`);
  return [vertex, fragment];
}
