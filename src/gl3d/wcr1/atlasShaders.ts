import { LIT_VERTEX, PLAIN_VERTEX } from '../shaders';

export const MAX_MODEL_JOINTS = 16;

const main = /void main\(\)\s*\{/;
const programs = new Map([[PLAIN_VERTEX, true], [LIT_VERTEX, false]]);

/** Adds colour textures and optional rigid joints to the scene programs. */
export function atlasShaders(vertex: string, fragment: string): [string, string] {
  const plain = programs.get(vertex);
  if (plain === undefined) return [vertex, fragment];
  vertex = vertex.replace(main, `
out vec3 vUV;
uniform mat3x4 joints[${MAX_MODEL_JOINTS}];
void main() {
  vUV = within.xyw;
  int j = int(within.z)-1;
  vec3 p = sP(), n = sN();
  if (vUV.z < -0.5 && j >= 0) {
    float f = fract(within.z);
    mat3x4 m = joints[j];
    m += (joints[j + int(f > 0.)] - m)*f;
    p = vec4(p, 1.0)*m;
    n = vec4(n, 0.0)*m;
  }
`).replace('pla(sP())', 'pla(p)').replace('trn(sN())', 'trn(n)');
  fragment = fragment.replace(main, `
in vec3 vUV;
uniform sampler2D modelAtlas;
void main() {
  float page = round(vUV.z);
  vec3 texel = page == -1. || page == -3. ? texture(modelAtlas, vUV.xy).rgb : vec3(1.0);
  if (page == -3.) texel = vec3(max(texel.r, max(texel.g, texel.b)));
`).replaceAll('vColor.rgb', plain ? 'vColor.rgb*sqrt(texel)' : '(vColor.rgb*texel)');
  if (!plain) {
    vertex = vertex.replace(/vGrain\s*=.*?;/, 'vGrain=vUV.z<-.5?vec4(0.):materials[mat+1];');
    fragment = fragment.replace(/vec3 arnd[^;]+;/, '$&if(vUV.z<-.5)arnd*=.74+.32*max(facing,0.);');
  }
  return [vertex, fragment];
}
