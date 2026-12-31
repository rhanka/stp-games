import { LIT_VERTEX, PLAIN_VERTEX } from '../shaders';

export const MAX_MODEL_JOINTS = 15;

const main = /void main\(\)\s*\{/;

/** Adds colour textures and optional rigid joints to the scene programs. */
export function atlasShaders(vertex: string, fragment: string): [string, string] {
  if (vertex !== PLAIN_VERTEX && vertex !== LIT_VERTEX) return [vertex, fragment];
  const plain = vertex === PLAIN_VERTEX;
  vertex = vertex.replace(main, `
out vec3 vUV;
uniform mat3x4 joints[${MAX_MODEL_JOINTS}];
void main() {
  vUV = within.xyw;
  int j = int(within.z)-1;
  vec3 p = sP(), n = sN();
  if (vUV.z < -0.5 && j >= 0) {
    mat3x4 pose = joints[j];
    float weight = fract(within.z);
    if (weight > 0.0) pose += (joints[j + 1] - pose)*weight;
    p = vec4(p, 1.0)*pose;
    n = vec4(n, 0.0)*pose;
  }
`).replace('pla(sP())', 'pla(p)').replace('trn(sN())', 'trn(n)');
  fragment = fragment.replace(main, `
in vec3 vUV;
uniform sampler2D modelAtlas;
void main() {
  vec3 texel = vUV.z < -0.5 && vUV.z > -1.5 ? texture(modelAtlas, vUV.xy).rgb : vec3(1.0);
`);
  if (plain) return [vertex, fragment.replace('vColor.rgb', 'vColor.rgb*sqrt(texel)')];
  vertex = vertex.replace(/vGrain\s*=.*?;/, 'vGrain = vUV.z < -0.5 ? vec4(0.0) : materials[mat + 1];');
  fragment = fragment.replaceAll('vColor.rgb', '(vColor.rgb*texel)')
    .replace(/vec3 arnd[^;]+;/, '$&if(vUV.z<-.5)arnd*=.74+.32*max(facing,0.);');
  return [vertex, fragment];
}
