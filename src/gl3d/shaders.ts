/**
 * GLSL ES 3.00 of the lit rendering. Light is linear until `develop`. Distances are in metres.
 * `shade` in moods.ts is the same formula in TypeScript: change both.
 */

import type { Quality } from './quality';

/** The place of a shape and its size: shared by every vertex shader of a scene. */
export const INSTANCE = `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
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
vec3 place(vec3 local) {
  vec4 point = vec4(local, 1.0);
  return vec3(dot(row0, point), dot(row1, point), dot(row2, point));
}
// The normal of a rounded box does not depend on its size, because its corners are never stretched.
vec3 shapeNormal() { return size.w > 0.0 ? normal : normal / size.xyz; }
vec3 shapePoint() { return position * (size.xyz - 2.0 * size.w) + normal * size.w; }
float glowing() { return own.z + group.z; }
// Matrix of cofactors: right for any scale of the groups.
vec3 turn(vec3 n) {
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
float inside(vec2 at) {
  vec2 off = abs(at - 0.5);
  return 1.0 - smoothstep(0.43, 0.49, max(off.x, off.y));
}
`;

/** Beyond the box of the game, on a canvas that is larger, the scene melts away: a game models what its own box shows. */
const MELT = `
uniform vec4 box;           // left, bottom, right and top of the box of the game, in pixels
uniform float melt;         // 1 / width of the passage, in pixels
float meltAt() {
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
  vec3 at = lightAxes * place(shapePoint());
  vec3 seen = vec3(at.xy - shadowFrom.xy, max(shadowFrom.z - at.z, 0.0)) * shadowScale;
  gl_Position = glowing() > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(seen * 2.0 - 1.0, 1.0);
}`;

export const SHADOW_FRAGMENT = `#version 300 es
precision highp float;
void main() {}`;

/** The heights seen from above: the blend keeps the largest one. */
export const HEIGHT_VERTEX = `${INSTANCE}${HEIGHT_PLACE}
out float vHeight;
void main() {
  vec3 at = place(shapePoint());
  vHeight = (at.y - heightBox.w) / heightRange;
  gl_Position = vec4((at.xz - heightBox.xy) * heightBox.z * 2.0 - 1.0, 0.0, 1.0);
}`;

export const HEIGHT_FRAGMENT = `#version 300 es
precision highp float;
in float vHeight;
out vec4 result;
void main() {
  result = vec4(clamp(vHeight, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

export const LIT_VERTEX = `${INSTANCE}
uniform mat4 view;
uniform mat4 projection;
uniform float shine;
uniform vec4 materials[48];  // two for each material: gloss, sharpness, metal, sheen; leaf, kind of grain, amount, scale
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;            // place in the shape, before its group turns it: the grain sticks to the thing
out vec3 vShape;            // normal in the shape: chooses the side that carries the grain
flat out vec4 vSurface;
flat out vec4 vGrain;
out float vDepth;           // metres along the axis of the camera
flat out vec4 vColor;       // linear
flat out vec3 vOwn;         // what the tone curve takes away from this colour, seed of the grain, glow
vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
void main() {
  bool model = within.w < 0.5;
  vLocal = model ? within.xyz : shapePoint();
  vShape = model ? facet.xyz : shapeNormal();
  vWorld = place(shapePoint());
  vNormal = turn(shapeNormal());
  int material = 2 * int(own.x + 0.5);
  vSurface = materials[material];
  vGrain = materials[material + 1];
  if (within.w < -0.5) vGrain.y = -1.0;
  vec4 eyePoint = view * vec4(vWorld, 1.0);
  vDepth = -eyePoint.z;
  vColor = vec4(toLinear(color.rgb), color.a);
  float low = min(vColor.r, min(vColor.g, vColor.b));
  vOwn = vec3(shine * (low < 0.04 ? 0.4 * sqrt(low) - low : 0.04), own.y, glowing());
  gl_Position = projection * eyePoint;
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
vec3 develop(vec3 c) {
  vec2 q = gl_FragCoord.xy / canvasSize * 2.0 - 1.0;
  c *= exposure * (1.0 - vignette * clamp((dot(q * q, vec2(0.6, 0.75)) - 0.25) / 1.1, 0.0, 1.0));
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, saturation), vec3(0.0));
  float low = min(c.r, min(c.g, c.b));
  c -= low < 0.08 ? low - 6.25 * low * low : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak > 0.76) {
    float top = 1.0 - 0.0576 / (peak - 0.52);
    c = mix(c * top / peak, vec3(top), 1.0 - 1.0 / (0.15 * (peak - top) + 1.0));
  }
  c = max(c, vec3(0.0));
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

vec3 wallAt() {
  vec2 q = vec2(gl_FragCoord.x, canvasSize.y - gl_FragCoord.y) / canvasSize;
  vec3 c = mix(backTop, backMiddle, smoothstep(0.0, backShape.x, q.y));
  c = mix(c, backBottom, smoothstep(backShape.x, 1.0, q.y));
  if (glow.w > 0.0) {
    vec2 d = (q - glow.xy) * vec2(canvasSize.x / canvasSize.y, 1.0) * glow.z;
    c += glowColor * glow.w * exp(-2.0 * dot(d, d));
  }
  return c;
}
vec3 shownWall(vec3 c) { return backShape.y > 0.5 ? develop(c) : c; }

// Less than one step of noise, against bands in soft gradients. The two steps make waves about 2 pixels long, too fine to be seen: over blocks of 8 pixels the error is smaller than with chance, in a gradient as in a soft shadow.
float grit() {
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
in float vDepth;
in vec3 vLocal;
in vec3 vShape;
flat in vec4 vSurface;
flat in vec4 vGrain;
flat in vec4 vColor;
flat in vec3 vOwn;
uniform sampler2D modelAtlas;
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
out vec4 result;
${LIGHT_PLACE}${HEIGHT_PLACE}${INSIDE}${MELT}${SCREEN}
#if TAPS > 0
#if TAPS == 8
const vec2 DISC[8] = vec2[8](vec2(-0.94, -0.40), vec2(0.35, -0.93), vec2(0.90, 0.38), vec2(-0.34, 0.93),
                             vec2(0.0, 0.0), vec2(-0.45, 0.28), vec2(0.42, -0.26), vec2(0.20, 0.50));
#else
const vec2 DISC[4] = vec2[4](vec2(-0.6, -0.6), vec2(0.6, -0.6), vec2(0.6, 0.6), vec2(-0.6, 0.6));
#endif

/** Share of the main light that arrives here. */
float shadowAt(vec3 n, float facing) {
  vec3 p = lightAxes * (vWorld + n * shadowTexel * 1.5);
  // Each comparison follows the slope of the surface: without it, a low sun draws stripes on the ground.
  vec2 slope = -(lightAxes * n).xy / max(facing, 0.35);
  float lit = 0.0;
  for (int i = 0; i < TAPS; i++) {
    vec2 o = DISC[i] * softness;
    vec3 at = vec3(p.xy + o - shadowFrom.xy, shadowFrom.z - p.z - dot(slope, o) - shadowTexel * 0.6) * shadowScale;
    // Ground that goes on under the box of the light has nothing in the map over it: it is lit.
    lit += textureLod(shadowMap, vec3(at.xy, min(at.z, 1.0)), 0.0);
  }
  return 1.0 - shadowDepth * (1.0 - lit / float(TAPS)) * inside((p.xy - shadowFrom.xy) * shadowScale.xy);
}
#endif

/** How much a thing hides that stands so many metres higher nearby. A bridge high over the ground hides nothing. */
float hiddenBy(float above, float radius) {
  return clamp(above / radius, 0.0, 1.0) * (1.0 - smoothstep(2.5, 4.5, above));
}

/** Share of the light around that arrives here: less in corners, gaps and at the foot of things. */
float openAt(vec3 n) {
  float under = 1.0 + 0.5 * min(n.y, 0.0);
#if READS > 0
  vec2 near = (vWorld.xz + n.xz * corner.x * 0.45 - heightBox.xy) * heightBox.z;
  // Half a step of the map less: a flat ground must not hide itself.
  float below = heightBox.w - vWorld.y - heightRange * 0.002;
  float hidden = hiddenBy(textureLod(heights, near, corner.z).r * heightRange + below, corner.x * 0.9);
#if READS == 2
  vec2 far = (vWorld.xz + n.xz * corner.x * 0.9 - heightBox.xy) * heightBox.z;
  hidden = hidden * 0.62 + hiddenBy(textureLod(heights, far, corner.w).r * heightRange + below, corner.x * 1.2) * 0.5;
#endif
  under *= 1.0 - corner.y * min(hidden, 1.0) * inside(near);
#endif
  return under;
}

const int WOOD = 1;
const int TURNED = 2;
const int FELT = 3;
const int BLOTCH = 4;
const int STONE = 5;
const int FINE = 6;
const int GRASS = 7;
const int WATER = 8;

/** Tone of the grain here, around 0. The gloss and the normal follow it on some materials. */
float grainAt(int kind, float s, inout vec3 n, inout float gloss) {
  vec3 side = abs(vShape);
  vec2 at = side.y >= max(side.x, side.z) ? vLocal.xz : side.z >= side.x ? vLocal.xy : vLocal.zy;
  float h = vOwn.y * 0.6180339;
#if FINE_GRAIN == 0
  return (texture(grain, (kind == WOOD || kind == TURNED ? at.xy * vec2(0.2, 1.2) : at) * s + h).r - 0.5) * 1.3;
#else
  if (kind == WOOD) {
    float wave = texture(grain, vec2(at.x * 0.11 * s + h, at.y * 0.35 * s + h * 1.7)).b;
    float broad = texture(grain, vec2(at.x * 0.10 * s + h * 3.1, at.y * 1.15 * s + wave * 0.35 + h)).r;
    float fine = texture(grain, vec2(at.x * 0.45 * s + h, at.y * 7.5 * s)).g;
    gloss *= 0.85 + 0.3 * broad;
    return (broad - 0.5) * 1.35 + (fine - 0.5) * 0.42;
  }
  if (kind == TURNED) { // rings around the axis of the lathe
    float broad = texture(grain, vec2(vLocal.y * 0.16 * s + h, (vLocal.x * 0.9 + vLocal.z * 0.55) * 1.3 * s + h * 2.3)).r;
    float fine = texture(grain, vec2(vLocal.y * 0.6 * s + h, (vLocal.x + vLocal.z * 0.7) * 7.0 * s)).g;
    return (broad - 0.5) * 1.3 + (fine - 0.5) * 0.35;
  }
  if (kind == FELT) {
    return (texture(grain, vWorld.xz * 2.1 * s).g - 0.5) * 0.9 + (texture(grain, vWorld.xz * 5.3 * s).g - 0.5) * 0.7
         + (texture(grain, vWorld.xz * 0.12).b - 0.5) * 0.7;
  }
  if (kind == BLOTCH) return (texture(grain, at * 0.9 * s + h).r - 0.5) * 1.4 + (texture(grain, at * 2.4 * s + h).g - 0.5) * 0.6;
  if (kind == STONE) return (texture(grain, at * 0.5 * s + h).r - 0.5) * 1.1 + (texture(grain, at * 1.9 * s + h).g - 0.5) * 0.7;
  if (kind == FINE) return texture(grain, at * 3.0 * s + h).g - 0.5;
  if (kind == GRASS) {
    return (texture(grain, vWorld.xz * vec2(0.045, 0.06) * s).b - 0.5) * 1.5 + (texture(grain, vWorld.xz * vec2(0.35, 0.5) * s).r - 0.5) * 0.7
         + (texture(grain, vWorld.xz * vec2(2.6, 1.6) * s).g - 0.5) * 0.45;
  }
  if (kind == WATER) { // ripples, also in the normal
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
  vec4 texel = vGrain.y < 0.0 ? texture(modelAtlas, vLocal.xy) : vec4(1.0);
  vec3 base = vColor.rgb * mix(texel.rgb / 12.92, pow((texel.rgb + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), texel.rgb));
  vec3 n = normalize(vNormal);
  vec3 v = normalize(eye.xyz - vWorld * eye.w);
  float gloss = vSurface.x;
  float metal = vSurface.z;
  float leaf = vGrain.x;
  int kind = int(vGrain.y + 0.5);
  if (kind > 0) { // dark veins are also warmer, or yellower on leaves: one tone, three exponents
    float tone = max(1.0 + 2.0 * vGrain.z * grainAt(kind, vGrain.w, n, gloss), 0.05);
    vec3 bend = kind <= TURNED ? vec3(0.85, 1.1, 1.35) : kind == GRASS || kind == BLOTCH ? vec3(1.35, 0.95, 0.8) : vec3(1.0);
    base *= pow(vec3(tone), bend);
  }
  float facing = dot(n, keyDir);
  // Never below 0: a power of a negative number is undefined.
  float edge = clamp(1.0 - dot(n, v), 0.0, 1.0);
#if TAPS > 0
  float lit = facing > 0.0 ? shadowAt(n, facing) : 0.0;
#else
  float lit = 1.0;
#endif
  float air = openAt(n);
  vec3 key = keyColor * mix(1.0, pool.z, smoothstep(0.0, 1.0, (length(vWorld.xz) - pool.x) * pool.y));
  vec3 around = mix(bounce, sky, n.y * 0.5 + 0.5) * air;

  vec3 rgb = (base + vOwn.x) * (1.0 - metal) * (key * max(mix(facing, 1.0, leaf * 0.35), 0.0) * lit + around);
  for (int i = 0; i < 2; i++) {
    if (lampColor[i].r <= 0.0) continue;
    vec3 way = lamp[i].xyz - vWorld;
    float near = 1.0 + dot(way, way) * lamp[i].w * lamp[i].w;
    rgb += base * (1.0 - metal) * lampColor[i] * max(dot(n, normalize(way)), 0.0) * air / (near * near);
  }
  // Through leaves, then on the edges of cloth and fur.
  rgb += base * vec3(1.25, 1.1, 0.45) * key * leaf * max(0.35 - 0.75 * dot(v, keyDir), 0.0) * (0.35 + 0.65 * lit) * 0.5;
  rgb += (base + 0.06) * vSurface.w * edge * edge * edge * air * (sky + key * lit * 0.5);
  rgb += (base * 0.7 + 0.12) * rimColor * max(dot(n, rimDir), 0.0) * (0.25 + 0.75 * edge * edge) * air;
  if (gloss > 0.0) {
    vec3 r = reflect(-v, n);
    vec3 f0 = mix(vec3(0.045), base, metal);
    float spot = facing > 0.0 ? pow(max(dot(n, normalize(keyDir + v)), 0.0), vSurface.y) * (vSurface.y + 8.0) * 0.04 * lit * gloss : 0.0;
    // A coat reflects the room; below that, only the light and the window are seen, so that a colour stays what it is.
    vec3 room = mix(bounce * 0.8, sky * 1.3, clamp(r.y * 0.8 + 0.35, 0.0, 1.0)) * smoothstep(0.3, 0.5, gloss);
#if WINDOW == 1
    room += windowColor * smoothstep(windowEdge.x, windowEdge.y, dot(r, windowDir));
#endif
    vec3 mirror = mix(f0, max(vec3(gloss), f0), pow(edge, 5.0) * 0.9);
    rgb += f0 * key * spot + mirror * room * (0.35 + 0.65 * air) * (0.35 + 0.65 * gloss) * (1.0 + 0.35 * metal);
  }
  rgb += base * (vOwn.z + 3.0 * (1.0 - texel.a));

  if (haze.w > 0.0 && eye.w > 0.0) {
    float away = distance(eye.xyz / eye.w, vWorld);
    vec3 mist = haze.rgb + hazeSun.rgb * pow(max(-dot(v, keyDir), 0.0), 6.0);
    rgb = mix(rgb, mist, min(1.0 - exp(-max(away - hazeSun.w, 0.0) * haze.w), hazeMost));
  }
  vec3 shown = develop(rgb);
  float veil = clamp((vDepth - fog.x) * fog.y, 0.0, 1.0);
  float gone = meltAt();
  if (veil > 0.0 && fogColor.a > 0.0) shown = mix(shown, fogColor.rgb, veil);
  else gone = max(gone, veil);
  if (gone > 0.0) shown = mix(shown, shownWall(wallAt()), gone);
  result = vec4((shown + grit()) * vColor.a, vColor.a);
}`;

/** One triangle larger than the canvas, without any buffer. */
export const BACKDROP_VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 1.0, 1.0);
}`;

/** Of a room, at most. */
export const BACKDROP_LIGHTS = 6;

export const BACKDROP_FRAGMENT = `#version 300 es
precision highp float;
out vec4 result;
${SCREEN}
uniform vec3 viewPlace;     // left and top of the box of the game in pixels, then pixels for one of its units
uniform vec4 pane;          // of the window: its middle, then half of its size, in units of the view
uniform vec3 paneTop;
uniform vec3 paneBottom;
uniform vec4 halos[${BACKDROP_LIGHTS}];     // x, y, 1 / radius, then 1 for a halo and 0 for a disc
uniform vec4 haloColors[${BACKDROP_LIGHTS}];
void main() {
  vec3 c = wallAt();
  vec2 at = (vec2(gl_FragCoord.x, canvasSize.y - gl_FragCoord.y) - viewPlace.xy) / viewPlace.z;
  if (pane.z > 0.0) {
    vec2 off = abs(at - pane.xy) / pane.zw;
    vec2 edge = 1.0 - smoothstep(vec2(0.88), vec2(1.12), off);
    vec2 bars = smoothstep(vec2(0.01), vec2(0.075), off * vec2(1.0, pane.w / pane.z));
    vec3 sky = mix(paneTop, paneBottom, smoothstep(-1.0, 1.0, (at.y - pane.y) / pane.w));
    c = mix(c, sky, edge.x * edge.y * (0.1 + 0.9 * bars.x * bars.y));
  }
  for (int i = 0; i < ${BACKDROP_LIGHTS}; i++) {
    float d = distance(at, halos[i].xy) * halos[i].z;
    c += haloColors[i].rgb * mix(1.0 - smoothstep(0.86, 1.0, d), exp(-2.0 * d * d), halos[i].w);
  }
  result = vec4(shownWall(c) + grit(), 1.0);
}`;

// The rendering without the lights: for a device that cannot run the shaders above ----------------------------------

const PLAIN = `${INSTANCE}
uniform mat4 view;
uniform mat4 projection;
uniform vec2 fog; // start, 1 / length
float fogAt(vec4 eyePoint) { return clamp((-eyePoint.z - fog.x) * fog.y, 0.0, 1.0); }
`;

export const PLAIN_VERTEX = `${PLAIN}
out vec3 vNormal;
out float vFog;
flat out vec4 vColor;
void main() {
  vec4 eyePoint = view * vec4(place(shapePoint()), 1.0);
  vNormal = turn(shapeNormal());
  vFog = fogAt(eyePoint);
  vColor = within.w < -0.5 ? vec4(0.24, 0.47, 0.53, 1.0) : color;
  gl_Position = projection * eyePoint;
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
out vec4 result;
${MELT}
void main() {
  float lit = min((dot(normalize(vNormal), light) + 1.0) / (light.y + 1.0), 1.0);
  vec3 shade = ambient * vec3(0.93, 0.98, 1.1);
  vec3 rgb = mix(vColor.rgb * mix(shade, vec3(1.0), lit), fogColor, vFog);
  rgb = mix(rgb, behind, meltAt());
  result = vec4(rgb * vColor.a, vColor.a);
}`;

/** A soft disc under a shape, or a halo: flat (1) or turned to the eye (2). */
export const DISC_VERTEX = `${PLAIN}${LIGHT_PLACE}${INSIDE}
uniform float mapped;       // 1 when the scene has real shadows: the discs are then left out where they are
uniform vec2 drift;         // moves a disc away from the light, as a share of its size
out vec2 vPlane;
flat out vec2 vHalf;
flat out vec4 vColor;
flat out float vLight;
void main() {
  vLight = own.w;
  vec3 away = own.w > 0.5 ? vec3(0.0) : vec3(drift.x, 0.0, drift.y) * min(size.x, size.z);
  vec4 eyePoint = view * vec4(place(own.w > 1.5 ? vec3(0.0) : position * size.xyz) + away, 1.0);
  if (own.w > 1.5) {
    eyePoint.xy += vec2(position.x, -position.z) * size.xz;
    // The same picture, in front of what it is around: towards the eye, wherever the projection puts it.
    eyePoint.xyz += size.x * normalize(vec3(0.0, 0.0, projection[3][3]) + projection[2][3] * eyePoint.xyz);
  }
  vPlane = position.xz * size.xz;
  vHalf = size.xz * 0.5;
  vec2 at = ((lightAxes * place(vec3(0.0))).xy - shadowFrom.xy) * shadowScale.xy;
  vColor = vec4(color.rgb, color.a * (1.0 - fogAt(eyePoint)) * (own.w > 0.5 ? 1.0 : 1.0 - mapped * inside(at)));
  gl_Position = projection * eyePoint;
}`;

export const DISC_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vPlane;
flat in vec2 vHalf;
flat in vec4 vColor;
flat in float vLight;
out vec4 result;
${MELT}
void main() {
  float radius = min(vHalf.x, vHalf.y);
  float d = length(max(abs(vPlane) - vHalf + radius, vec2(0.0))) / radius;
  float soft = vLight > 0.5 ? max(1.0 - d, 0.0) * max(1.0 - d, 0.0) : 1.0 - smoothstep(0.3, 1.0, d);
  float alpha = vColor.a * soft * (1.0 - meltAt());
  result = vec4(vColor.rgb * alpha, vLight > 0.5 ? alpha * 0.4 : alpha);
}`;
