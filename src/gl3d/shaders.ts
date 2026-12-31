/**
 * GLSL ES 3.00 of the lit rendering. Light is linear until `dev`. Distances are in metres.
 * `shade` in moods.ts is the same formula in TypeScript: change both.
 */

import type { Quality } from './quality';

/** The place of a shape and its size: shared by every vertex shader of a scene. */
export const INSTANCE = `#version 300 es
precision highp float;
layout(location = 0) in vec3 pos;
layout(location = 1) in vec3 nor;
layout(location = 2) in vec4 row0; // placement: the rows of a 3 x 4 matrix
layout(location = 3) in vec4 row1;
layout(location = 4) in vec4 row2;
layout(location = 5) in vec4 size; // width, height, depth, corner radius
layout(location = 6) in vec4 color;
layout(location = 7) in vec4 own;      // material, seed of the grain, glow, kind of disc
// Only of a model, which has its colours in its vertices. Elsewhere they keep their default, (0, 0, 0, 1).
layout(location = 8) in vec4 within;   // place in the shape, before any group
layout(location = 9) in vec4 facet;    // normal of the shape
layout(location = 10) in vec4 group;   // own of the group where the model is
vec3 pla(vec3 p) {
  vec4 pt = vec4(p, 1.0);
  return vec3(dot(row0, pt), dot(row1, pt), dot(row2, pt));
}
// The normal of a rounded box does not depend on its size, because its corners are never stretched.
vec3 sN() { return size.w > 0.0 ? nor : nor / size.xyz; }
vec3 sP() { return pos * (size.xyz - 2.0 * size.w) + nor * size.w; }
float glw() { return own.z + group.z; }
// Matrix of cofactors: right for any scale of the groups.
vec3 trn(vec3 n) {
  return vec3(dot(cross(row1.xyz, row2.xyz), n), dot(cross(row2.xyz, row0.xyz), n), dot(cross(row0.xyz, row1.xyz), n));
}
`;

/** Where the maps of shadows.ts lie. */
const LIGHT_PLACE = `
uniform mat3 lightAxes;     // rows: right, up, towards the light
uniform vec3 shadowFrom;    // smallest right and up, largest height towards the light
uniform vec3 shadowScale;   // 1 / size of the box
`;
const HEIGHT_PLACE = `
uniform vec4 heightBox;     // smallest x and z, 1 / side, lowest height
uniform float heightRange;  // metres between 0 and 1
`;
/** 1 inside a map, 0 near its sides, where the shadows fade out. */
const INSIDE = `
float ins(vec2 at) {
  vec2 off = abs(at - 0.5);
  return 1.0 - smoothstep(0.43, 0.49, max(off.x, off.y));
}
`;

/** Beyond the box of the game, on a canvas that is larger, the scene melts away: a game models what its own box shows. */
const MELT = `
uniform vec4 box;           // left, bottom, right and top of the box of the game, in pixels
uniform float melt;         // 1 / width of the passage, in pixels
float mlt() {
  vec2 off = max(box.xy - gl_FragCoord.xy, gl_FragCoord.xy - box.zw);
  return smoothstep(0.0, 1.0, max(off.x, off.y) * melt);
}
`;

/**
 * What the light sees. A thing between the light and the box is brought to its side: it still casts its shadow. A thing that gives
 * light itself, such as the shade of a lamp, casts none.
 */
export const SHADOW_VERTEX = `${INSTANCE}${LIGHT_PLACE}
void main() {
  vec3 at = lightAxes * pla(sP());
  vec3 seen = vec3(at.xy - shadowFrom.xy, max(shadowFrom.z - at.z, 0.0)) * shadowScale;
  gl_Position = glw() > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(seen * 2.0 - 1.0, 1.0);
}`;

export const SHADOW_FRAGMENT = `#version 300 es
precision highp float;
void main() {}`;

/** The heights seen from above: the blend keeps the largest one. */
export const HEIGHT_VERTEX = `${INSTANCE}${HEIGHT_PLACE}
out float vHt;
void main() {
  vec3 at = pla(sP());
  vHt = (at.y - heightBox.w) / heightRange;
  gl_Position = vec4((at.xz - heightBox.xy) * heightBox.z * 2.0 - 1.0, 0.0, 1.0);
}`;

export const HEIGHT_FRAGMENT = `#version 300 es
precision highp float;
in float vHt;
out vec4 res;
void main() {
  res = vec4(clamp(vHt, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

export const LIT_VERTEX = `${INSTANCE}
uniform mat4 view;
uniform mat4 projection;
uniform float shine;
uniform vec4 materials[48];  // two for each material: gloss, sharpness, metal, sheen; leaf, kind of grain, amount, scale
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;            // place in the shape, before its group turns it: the grain sticks to the thing
out vec3 vSh;            // normal in the shape: chooses the side that carries the grain
flat out vec4 vSurface;
flat out vec4 vGrain;
out float vDp;           // metres along the axis of the camera
flat out vec4 vColor;       // linear
flat out vec3 vOwn;         // what the tone curve takes away from this colour, seed of the grain, glow
vec3 lin(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
void main() {
  bool mdl = within.w < 0.5;
  vLocal = mdl ? within.xyz : sP();
  vSh = mdl ? facet.xyz : sN();
  vWorld = pla(sP());
  vNormal = trn(sN());
  int mat = 2 * int(own.x + 0.5);
  vSurface = materials[mat];
  vGrain = materials[mat + 1];
  vec4 eP = view * vec4(vWorld, 1.0);
  vDp = -eP.z;
  vColor = vec4(lin(color.rgb), color.a);
  float lw = min(vColor.r, min(vColor.g, vColor.b));
  vOwn = vec3(shine * (lw < 0.04 ? 0.4 * sqrt(lw) - lw : 0.04), own.y, glw());
  gl_Position = projection * eP;
}`;

/** From linear light to the screen, and what lies behind the scene. */
const SCREEN = `
uniform vec2 canvasSize;    // pixels
uniform float exposure;
uniform float saturation;
uniform float vignette;
uniform vec3 backTop;
uniform vec3 backMiddle;
uniform vec3 backBottom;
uniform vec2 backShape;     // height of the middle colour, then 1 when the colours are light and 0 when they are of the screen
uniform vec4 glow;          // x, y, 1 / radius, strength
uniform vec3 glowColor;

/** Tone curve "Khronos PBR Neutral", then sRGB. */
vec3 dev(vec3 c) {
  vec2 q = gl_FragCoord.xy / canvasSize * 2.0 - 1.0;
  c *= exposure * (1.0 - vignette * clamp((dot(q * q, vec2(0.6, 0.75)) - 0.25) / 1.1, 0.0, 1.0));
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, saturation), vec3(0.0));
  float lw = min(c.r, min(c.g, c.b));
  c -= lw < 0.08 ? lw - 6.25 * lw * lw : 0.04;
  float pk = max(c.r, max(c.g, c.b));
  if (pk > 0.76) {
    float tp = 1.0 - 0.0576 / (pk - 0.52);
    c = mix(c * tp / pk, vec3(tp), 1.0 - 1.0 / (0.15 * (pk - tp) + 1.0));
  }
  c = max(c, vec3(0.0));
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

vec3 wal() {
  vec2 q = vec2(gl_FragCoord.x, canvasSize.y - gl_FragCoord.y) / canvasSize;
  vec3 c = mix(backTop, backMiddle, smoothstep(0.0, backShape.x, q.y));
  c = mix(c, backBottom, smoothstep(backShape.x, 1.0, q.y));
  if (glow.w > 0.0) {
    vec2 d = (q - glow.xy) * vec2(canvasSize.x / canvasSize.y, 1.0) * glow.z;
    c += glowColor * glow.w * exp(-2.0 * dot(d, d));
  }
  return c;
}
vec3 shw(vec3 c) { return backShape.y > 0.5 ? dev(c) : c; }

// Less than one step of noise, against bands in soft gradients. The two steps make waves about 2 pixels long, too fine to be seen: over blocks of 8 pixels the error is smaller than with chance, in a gradient as in a soft shadow.
float grt() {
  return (fract(dot(gl_FragCoord.xy, sqrt(vec2(2.0, 3.0)))) - 0.5) / 255.0;
}
`;

export const litFragment = ({ taps, reads, fine, window }: Pick<Quality, 'taps' | 'reads' | 'fine' | 'window'>) => `#version 300 es
#define TAPS ${taps}
#define READS ${reads}
#define FINE_GRAIN ${fine ? 1 : 0}
#define WINDOW ${window ? 1 : 0}
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
in vec3 vWorld;
in vec3 vNormal;
in float vDp;
in vec3 vLocal;
in vec3 vSh;
flat in vec4 vSurface;
flat in vec4 vGrain;
flat in vec4 vColor;
flat in vec3 vOwn;
uniform vec4 eye;           // homogeneous: xyz / w is the eye, and w = 0 when the lines of the view are parallel
uniform vec3 keyDir;
uniform vec3 keyColor;
uniform vec3 sky;
uniform vec3 bounce;
uniform vec3 rimDir;
uniform vec3 rimColor;
uniform vec3 windowDir;     // what glossy things reflect
uniform vec3 windowColor;
uniform vec2 windowEdge;    // cosines of its outer and inner edge
uniform vec4 lamp[2];       // small lamps in the scene: their place, then 1 / metres of their reach
uniform vec3 lampColor[2];
uniform vec3 pool;          // of a lamp: radius of the full light, 1 / metres to its end, share left there
uniform vec4 haze;          // colour, then density per metre
uniform vec4 hazeSun;       // colour added towards the sun, then the distance where the haze starts
uniform float hazeMost;
uniform vec2 fog;           // start, 1 / length: the scene melts into what lies behind it
uniform vec4 fogColor;      // alpha 0: the colour of the backdrop at the same place
uniform sampler2DShadow shadowMap;
uniform float shadowTexel;  // metres
uniform float softness;     // radius of the edge of a shadow, metres
uniform float shadowDepth;  // share of the main light that a shadow takes away
uniform sampler2D heights;
uniform sampler2D grain;    // repeats: broad spots, fine ones, large blotches
uniform vec4 corner;        // of the dark corners: radius in metres, strength, level of the near look, level of the far look
out vec4 res;
${LIGHT_PLACE}${HEIGHT_PLACE}${INSIDE}${MELT}${SCREEN}
#if TAPS > 0
#if TAPS == 8
const vec2 DISC[8] = vec2[8](vec2(-0.94, -0.40), vec2(0.35, -0.93), vec2(0.90, 0.38), vec2(-0.34, 0.93),
                             vec2(0.0, 0.0), vec2(-0.45, 0.28), vec2(0.42, -0.26), vec2(0.20, 0.50));
#else
const vec2 DISC[4] = vec2[4](vec2(-0.6, -0.6), vec2(0.6, -0.6), vec2(0.6, 0.6), vec2(-0.6, 0.6));
#endif

/** Share of the main light that arrives here. */
float shA(vec3 n, float facing) {
  vec3 p = lightAxes * (vWorld + n * shadowTexel * 1.5);
  // Each comparison follows the slope of the surface: without it, a low sun draws stripes on the ground.
  vec2 slp = -(lightAxes * n).xy / max(facing, 0.35);
  float lt = 0.0;
  for (int i = 0; i < TAPS; i++) {
    vec2 o = DISC[i] * softness;
    vec3 at = vec3(p.xy + o - shadowFrom.xy, shadowFrom.z - p.z - dot(slp, o) - shadowTexel * 0.6) * shadowScale;
    // Ground that goes on under the box of the light has nothing in the map over it: it is lit.
    lt += textureLod(shadowMap, vec3(at.xy, min(at.z, 1.0)), 0.0);
  }
  return 1.0 - shadowDepth * (1.0 - lt / float(TAPS)) * ins((p.xy - shadowFrom.xy) * shadowScale.xy);
}
#endif

/** How much a thing hides that stands so many metres higher nearby. A bridge high over the ground hides nothing. */
float hid(float above, float rad) {
  return clamp(above / rad, 0.0, 1.0) * (1.0 - smoothstep(2.5, 4.5, above));
}

/** Share of the light around that arrives here: less in corners, gaps and at the foot of things. */
float opn(vec3 n) {
  float und = 1.0 + 0.5 * min(n.y, 0.0);
#if READS > 0
  vec2 ner = (vWorld.xz + n.xz * corner.x * 0.45 - heightBox.xy) * heightBox.z;
  // Half a step of the map less: a flat ground must not hide itself.
  float bel = heightBox.w - vWorld.y - heightRange * 0.002;
  float hdn = hid(textureLod(heights, ner, corner.z).r * heightRange + bel, corner.x * 0.9);
#if READS == 2
  vec2 fr = (vWorld.xz + n.xz * corner.x * 0.9 - heightBox.xy) * heightBox.z;
  hdn = hdn * 0.62 + hid(textureLod(heights, fr, corner.w).r * heightRange + bel, corner.x * 1.2) * 0.5;
#endif
  und *= 1.0 - corner.y * min(hdn, 1.0) * ins(ner);
#endif
  return und;
}

const int WD = 1;
const int TN = 2;
const int FT = 3;
const int BL = 4;
const int ST = 5;
const int FN = 6;
const int GR = 7;
const int WA = 8;

/** Tone of the grain here, around 0. The gloss and the normal follow it on some materials. */
float grA(int knd, float s, inout vec3 n, inout float gls) {
  vec3 sd = abs(vSh);
  vec2 at = sd.y >= max(sd.x, sd.z) ? vLocal.xz : sd.z >= sd.x ? vLocal.xy : vLocal.zy;
  float h = vOwn.y * 0.6180339;
#if FINE_GRAIN == 0
  return (texture(grain, (knd == WD || knd == TN ? at.xy * vec2(0.2, 1.2) : at) * s + h).r - 0.5) * 1.3;
#else
  if (knd == WD) {
    float wav = texture(grain, vec2(at.x * 0.11 * s + h, at.y * 0.35 * s + h * 1.7)).b;
    float brd = texture(grain, vec2(at.x * 0.10 * s + h * 3.1, at.y * 1.15 * s + wav * 0.35 + h)).r;
    float fin = texture(grain, vec2(at.x * 0.45 * s + h, at.y * 7.5 * s)).g;
    gls *= 0.85 + 0.3 * brd;
    return (brd - 0.5) * 1.35 + (fin - 0.5) * 0.42;
  }
  if (knd == TN) { // rings around the axis of the lathe
    float brd = texture(grain, vec2(vLocal.y * 0.16 * s + h, (vLocal.x * 0.9 + vLocal.z * 0.55) * 1.3 * s + h * 2.3)).r;
    float fin = texture(grain, vec2(vLocal.y * 0.6 * s + h, (vLocal.x + vLocal.z * 0.7) * 7.0 * s)).g;
    return (brd - 0.5) * 1.3 + (fin - 0.5) * 0.35;
  }
  if (knd == FT) {
    return (texture(grain, vWorld.xz * 2.1 * s).g - 0.5) * 0.9 + (texture(grain, vWorld.xz * 5.3 * s).g - 0.5) * 0.7
         + (texture(grain, vWorld.xz * 0.12).b - 0.5) * 0.7;
  }
  if (knd == BL) return (texture(grain, at * 0.9 * s + h).r - 0.5) * 1.4 + (texture(grain, at * 2.4 * s + h).g - 0.5) * 0.6;
  if (knd == ST) return (texture(grain, at * 0.5 * s + h).r - 0.5) * 1.1 + (texture(grain, at * 1.9 * s + h).g - 0.5) * 0.7;
  if (knd == FN) return texture(grain, at * 3.0 * s + h).g - 0.5;
  if (knd == GR) {
    return (texture(grain, vWorld.xz * vec2(0.045, 0.06) * s).b - 0.5) * 1.5 + (texture(grain, vWorld.xz * vec2(0.35, 0.5) * s).r - 0.5) * 0.7
         + (texture(grain, vWorld.xz * vec2(2.6, 1.6) * s).g - 0.5) * 0.45;
  }
  if (knd == WA) { // ripples, also in the normal
    float a = texture(grain, vWorld.xz * vec2(0.16, 1.1)).r;
    float b = texture(grain, vWorld.xz * vec2(0.30, 1.9) + vec2(0.6, 0.3)).r;
    n = normalize(n + vec3((b - 0.5) * 0.16, 0.0, (a - 0.5) * 0.34));
    return (a - 0.5) * 1.2;
  }
  // Straw.
  return (texture(grain, vec2(at.x * 1.1 + h, at.y * 6.5)).g - 0.5) * 1.1 + (texture(grain, vec2(at.x * 0.9 + h, at.y * 4.0)).r - 0.5) * 0.8;
#endif
}

void main() {
  vec3 base = vColor.rgb;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(eye.xyz - vWorld * eye.w);
  float gls = vSurface.x;
  float mtl = vSurface.z;
  float lf = vGrain.x;
  int knd = int(vGrain.y + 0.5);
  if (knd > 0) { // dark veins are also warmer, or yellower on leaves: one tone, three exponents
    float ton = max(1.0 + 2.0 * vGrain.z * grA(knd, vGrain.w, n, gls), 0.05);
    vec3 bnd = knd <= TN ? vec3(0.85, 1.1, 1.35) : knd == GR || knd == BL ? vec3(1.35, 0.95, 0.8) : vec3(1.0);
    base *= pow(vec3(ton), bnd);
  }
  float facing = dot(n, keyDir);
  // Never below 0: a power of a negative number is undefined.
  float edg = clamp(1.0 - dot(n, v), 0.0, 1.0);
#if TAPS > 0
  float lit = facing > 0.0 ? shA(n, facing) : 0.0;
#else
  float lit = 1.0;
#endif
  float ar = opn(n);
  vec3 key = keyColor * mix(1.0, pool.z, smoothstep(0.0, 1.0, (length(vWorld.xz) - pool.x) * pool.y));
  vec3 arnd = mix(bounce, sky, n.y * 0.5 + 0.5) * ar;

  vec3 rgb = (base + vOwn.x) * (1.0 - mtl) * (key * max(mix(facing, 1.0, lf * 0.35), 0.0) * lit + arnd);
  for (int i = 0; i < 2; i++) {
    if (lampColor[i].r <= 0.0) continue;
    vec3 way = lamp[i].xyz - vWorld;
    float ner = 1.0 + dot(way, way) * lamp[i].w * lamp[i].w;
    rgb += base * (1.0 - mtl) * lampColor[i] * max(dot(n, normalize(way)), 0.0) * ar / (ner * ner);
  }
  // Through leaves, then on the edges of cloth and fur.
  rgb += base * vec3(1.25, 1.1, 0.45) * key * lf * max(0.35 - 0.75 * dot(v, keyDir), 0.0) * (0.35 + 0.65 * lit) * 0.5;
  rgb += (base + 0.06) * vSurface.w * edg * edg * edg * ar * (sky + key * lit * 0.5);
  rgb += (base * 0.7 + 0.12) * rimColor * max(dot(n, rimDir), 0.0) * (0.25 + 0.75 * edg * edg) * ar;
  if (gls > 0.0) {
    vec3 r = reflect(-v, n);
    vec3 f0 = mix(vec3(0.045), base, mtl);
    float spot = facing > 0.0 ? pow(max(dot(n, normalize(keyDir + v)), 0.0), vSurface.y) * (vSurface.y + 8.0) * 0.04 * lit * gls : 0.0;
    // A coat reflects the room; below that, only the light and the window are seen, so that a colour stays what it is.
    vec3 room = mix(bounce * 0.8, sky * 1.3, clamp(r.y * 0.8 + 0.35, 0.0, 1.0)) * smoothstep(0.3, 0.5, gls);
#if WINDOW == 1
    room += windowColor * smoothstep(windowEdge.x, windowEdge.y, dot(r, windowDir));
#endif
    vec3 mirror = mix(f0, max(vec3(gls), f0), pow(edg, 5.0) * 0.9);
    rgb += f0 * key * spot + mirror * room * (0.35 + 0.65 * ar) * (0.35 + 0.65 * gls) * (1.0 + 0.35 * mtl);
  }
  rgb += vColor.rgb * vOwn.z;

  if (haze.w > 0.0 && eye.w > 0.0) {
    float awy = distance(eye.xyz / eye.w, vWorld);
    vec3 mst = haze.rgb + hazeSun.rgb * pow(max(-dot(v, keyDir), 0.0), 6.0);
    rgb = mix(rgb, mst, min(1.0 - exp(-max(awy - hazeSun.w, 0.0) * haze.w), hazeMost));
  }
  vec3 shn = dev(rgb);
  float vel = clamp((vDp - fog.x) * fog.y, 0.0, 1.0);
  float gon = mlt();
  if (vel > 0.0 && fogColor.a > 0.0) shn = mix(shn, fogColor.rgb, vel);
  else gon = max(gon, vel);
  if (gon > 0.0) shn = mix(shn, shw(wal()), gon);
  res = vec4((shn + grt()) * vColor.a, vColor.a);
}`;

/** One triangle larger than the canvas, without any buffer. */
export const BACKDROP_VERTEX = `#version 300 es
void main() {
  vec2 cnr = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(cnr, 1.0, 1.0);
}`;

/** Of a room, at most. */
export const BACKDROP_LIGHTS = 6;

export const BACKDROP_FRAGMENT = `#version 300 es
precision highp float;
out vec4 res;
${SCREEN}
uniform vec3 viewPlace;     // left and top of the box of the game in pixels, then pixels for one of its units
uniform vec4 pane;          // of the window: its middle, then half of its size, in units of the view
uniform vec3 paneTop;
uniform vec3 paneBottom;
uniform vec4 halos[${BACKDROP_LIGHTS}];     // x, y, 1 / radius, then 1 for a halo and 0 for a disc
uniform vec4 haloColors[${BACKDROP_LIGHTS}];
void main() {
  vec3 c = wal();
  vec2 at = (vec2(gl_FragCoord.x, canvasSize.y - gl_FragCoord.y) - viewPlace.xy) / viewPlace.z;
  if (pane.z > 0.0) {
    vec2 off = abs(at - pane.xy) / pane.zw;
    vec2 edg = 1.0 - smoothstep(vec2(0.88), vec2(1.12), off);
    vec2 brs = smoothstep(vec2(0.01), vec2(0.075), off * vec2(1.0, pane.w / pane.z));
    vec3 sky = mix(paneTop, paneBottom, smoothstep(-1.0, 1.0, (at.y - pane.y) / pane.w));
    c = mix(c, sky, edg.x * edg.y * (0.1 + 0.9 * brs.x * brs.y));
  }
  for (int i = 0; i < ${BACKDROP_LIGHTS}; i++) {
    float d = distance(at, halos[i].xy) * halos[i].z;
    c += haloColors[i].rgb * mix(1.0 - smoothstep(0.86, 1.0, d), exp(-2.0 * d * d), halos[i].w);
  }
  res = vec4(shw(c) + grt(), 1.0);
}`;

// The rendering without the lights: for a device that cannot run the shaders above ----------------------------------

const PLAIN = `${INSTANCE}
uniform mat4 view;
uniform mat4 projection;
uniform vec2 fog; // start, 1 / length
float fgA(vec4 eP) { return clamp((-eP.z - fog.x) * fog.y, 0.0, 1.0); }
`;

export const PLAIN_VERTEX = `${PLAIN}
out vec3 vNormal;
out float vFog;
flat out vec4 vColor;
void main() {
  vec4 eP = view * vec4(pla(sP()), 1.0);
  vNormal = trn(sN());
  vFog = fgA(eP);
  vColor = color;
  gl_Position = projection * eP;
}`;

// Soft light: it wraps around the shapes, a horizontal surface keeps the exact colour of the theme, and the faces turned
// away go to a slightly cool shade, never to black.
export const PLAIN_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal;
in float vFog;
flat in vec4 vColor;
uniform vec3 light;
uniform float ambient;
uniform vec3 fogColor;
uniform vec3 behind;
out vec4 res;
${MELT}
void main() {
  float lt = min((dot(normalize(vNormal), light) + 1.0) / (light.y + 1.0), 1.0);
  vec3 shd = ambient * vec3(0.93, 0.98, 1.1);
  vec3 rgb = mix(vColor.rgb * mix(shd, vec3(1.0), lt), fogColor, vFog);
  rgb = mix(rgb, behind, mlt());
  res = vec4(rgb * vColor.a, vColor.a);
}`;

/** A soft disc under a shape, or a halo: flat (1) or turned to the eye (2). */
export const DISC_VERTEX = `${PLAIN}${LIGHT_PLACE}${INSIDE}
uniform float mapped;       // 1 when the scene has real shadows: the discs are then left out where they are
uniform vec2 drift;         // moves a disc away from the light, as a share of its size
out vec2 vPl;
flat out vec2 vHa;
flat out vec4 vColor;
flat out float vLight;
flat out vec2 vMotion;
void main() {
  vLight = own.w;
  vMotion = own.yz;
  bool spray = own.w > 4.5;
  bool billboard = (own.w > 1.5 && own.w < 3.5) || spray;
  vec3 awy = own.w > 0.5 ? vec3(0.0) : vec3(drift.x, 0.0, drift.y) * min(size.x, size.z);
  vec4 eP = view * vec4(pla(billboard ? vec3(0.0) : pos * size.xyz) + awy, 1.0);
  if (billboard) {
    vec2 local = vec2(pos.x, -pos.z) * size.xz;
    if (spray) {
      vec4 step = view * vec4(row0.z, row1.z, row2.z, 0.0);
      vec2 direction = step.xy - eP.xy * step.z / min(eP.z, -0.001);
      vec2 axis = normalize(direction + vec2(0.0, 0.0001));
      local = vec2(axis.y, -axis.x) * local.x + axis * local.y;
    }
    eP.xy += local;
    // The same picture, in front of what it is around: towards the eye, wherever the projection puts it.
    if (!spray) eP.xyz += size.x * normalize(vec3(0.0, 0.0, projection[3][3]) + projection[2][3] * eP.xyz);
  }
  vPl = pos.xz * size.xz;
  vHa = size.xz * 0.5;
  vec2 at = ((lightAxes * pla(vec3(0.0))).xy - shadowFrom.xy) * shadowScale.xy;
  vColor = vec4(color.rgb, color.a * (1.0 - fgA(eP)) * (own.w > 0.5 ? 1.0 : 1.0 - mapped * ins(at)));
  gl_Position = projection * eP;
}`;

export const DISC_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vPl;
flat in vec2 vHa;
flat in vec4 vColor;
flat in float vLight;
flat in vec2 vMotion;
out vec4 res;
${MELT}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
             mix(hash(cell + vec2(0.0, 1.0)), hash(cell + 1.0), f.x), f.y);
}
void main() {
  vec2 p = vPl / vHa;
  float fade = vColor.a * (1.0 - mlt());
  float time = vMotion.y;
  if (vLight > 4.5) {
    vec2 q = vec2(p.x * (1.22 + p.y * 0.37), p.y);
    float shell = 1.0 - smoothstep(0.67, 1.0, length(q));
    float glint = exp(-18.0 * abs(p.x + 0.23)) * (1.0 - smoothstep(0.15, 0.86, abs(p.y + 0.22)));
    float alpha = fade * shell * (0.35 + 0.53 * glint);
    res = vec4(mix(vColor.rgb, vec3(1.0), glint) * alpha, alpha);
    return;
  }
  if (vLight > 3.5) {
    float angle = atan(p.y, p.x + 0.00001);
    float edge = 0.82 + 0.060 * sin(angle * 5.0 + time * 8.0)
      + 0.045 * sin(angle * 9.0 - time * 11.0) + 0.033 * cos(angle * 14.0 + time * 5.0);
    float d = length(p) / edge;
    float aa = max(0.012, fwidth(d));
    float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
    float rim = smoothstep(0.91 - aa, 0.99, d);
    float bands = 0.5 + 0.5 * sin(p.y * 39.0 + p.x * 3.0 + time * 14.0 + noise(p * 6.0 + vMotion.x) * 4.4);
    float sky = pow(bands, 16.0) * smoothstep(0.46, 0.85, noise(p * vec2(4.2, 6.0) + time));
    float alpha = fade * inside * (0.30 + rim * 0.23 + sky * 0.61);
    vec3 paint = mix(vColor.rgb, vec3(0.88, 0.97, 1.0), clamp(rim * 0.62 + sky, 0.0, 1.0));
    res = vec4(paint * alpha, alpha);
    return;
  }
  if (vLight > 2.5) {
    float spin = vMotion.x + time * 1.9;
    float c = cos(spin), s = sin(spin);
    vec2 q = mat2(c, -s, s, c) * p;
    vec2 off = vec2(vMotion.x * 2.7, -time * 0.9);
    float billow = noise(q * 3.4 + off);
    float curls = noise(q * 7.3 + off * 1.8);
    float envelope = 1.0 - smoothstep(0.12, 0.99, length(p));
    float density = smoothstep(0.14 + time * 0.31, 0.70, billow * 0.76 + curls * 0.24);
    float alpha = fade * envelope * density;
    float up = 1.0 - smoothstep(-0.74, 0.79, p.y);
    vec3 paint = vColor.rgb * (0.65 + 0.31 * up + 0.04 * curls);
    res = vec4(paint * alpha, alpha);
    return;
  }
  float rad = min(vHa.x, vHa.y);
  float d = length(max(abs(vPl) - vHa + rad, vec2(0.0))) / rad;
  float sft = vLight > 0.5 ? pow(max(1.0 - d, 0.0), 2.0) : 1.0 - smoothstep(0.3, 1.0, d);
  float alp = fade * sft;
  res = vec4(vColor.rgb * alp, vLight > 0.5 ? alp * 0.4 : alp);
}`;
