import { LIT_VERTEX, PLAIN_VERTEX } from '../shaders';

const main = /void main\(\)\s*\{/;

/** Adds colour textures and optional rigid joints to the scene programs. */
export function atlasShaders(vertex: string, fragment: string): [string, string] {
  const plain = vertex === PLAIN_VERTEX;
  if (!plain && vertex !== LIT_VERTEX) return [vertex, fragment];
  vertex = vertex.replace(main, `
out vec3 vUV;
uniform vec4 joints[15];
vec3 joint(vec3 p, int j, float w) {
  vec4 v = vec4(p, w);
  return vec3(dot(joints[j], v), dot(joints[j+1], v), dot(joints[j+2], v));
}
void main() {
  vUV = within.xyw;
  int j = (int(within.z)-1)*3;
  vec3 p = sP(), n = sN();
  if (vUV.z < -0.5 && j >= 0) {
    p = joint(p, j, 1.0);
    n = joint(n, j, 0.0);
  }
`).replace('pla(sP())', 'pla(p)').replace('trn(sN())', 'trn(n)');
  fragment = fragment.replace(main, `
in vec3 vUV;
uniform sampler2D modelAtlas;
void main() {
  vec3 texel = vUV.z < -0.5 ? texture(modelAtlas, vUV.xy).rgb : vec3(1.0);
`);
  if (plain) return [vertex, fragment.replace(/vColor\.rgb\s*\*\s*mix/, 'vColor.rgb*sqrt(texel)*mix')];
  vertex = vertex.replace(/vGrain\s*=.*?;/, 'vGrain = vUV.z < -0.5 ? vec4(0.0) : materials[mat + 1];');
  fragment = fragment.replace(/vec3 base\s*=.*?;/, `
  vec3 base = vColor.rgb * texel;
`).replace(/vec3 arnd\s*=.*?;/, `$&
  if (vUV.z < -0.5) arnd *= mix(0.70, 1.06, smoothstep(-0.25, 0.75, facing));
`).replace(/rgb\s*\+=\s*vColor\.rgb\s*\*\s*vOwn\.z;/, 'rgb += vOwn.z * (vUV.z < -0.5 ? base : vColor.rgb);');
  return [vertex, fragment];
}
