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
