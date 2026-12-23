#version 300 es
// Fragment shader of every solid shape, for section 3 of docs/3D_DIRECTION.md.
// Copied by hand from the software renderer that made the two reference pictures. Never compiled: check it before use.
// Light is linear until `finish`. Distances are in metres. To define: TAPS (8 or 4), MATERIALS (at most 24).
precision highp float;
precision highp int;
precision highp sampler2DShadow;

in vec3 vWorld;             // place in the scene
in vec3 vNormal;            // in the scene
in vec3 vLocal;             // place in the shape, in metres, before its group turns it: the grain sticks to the thing
in vec3 vShape;             // normal before its group turns it: chooses the side that carries the grain
flat in vec4 vColor;        // linear: the vertex shader raises the sRGB colour of the game to the power 2.2
flat in int vMaterial;
flat in float vSeed;        // shifts the grain, so that two planks differ
flat in float vGlow;        // light given by the thing itself

uniform vec4 eye;           // homogeneous: xyz / w is the eye, and w = 0 when the view is flat
uniform vec3 keyDir, keyColor, sky, bounce, rimDir, rimColor;
uniform vec4 pool;          // of a lamp: x, z, radius of the full light, radius where only `poolEdge` is left
uniform float poolEdge;
uniform vec3 windowDir, windowColor;
uniform vec2 windowEdge;    // cosines of the outer and of the inner edge
uniform vec4 lampAt[2];     // x, y, z, reach
uniform vec3 lampColor[2];
uniform vec4 haze;          // colour, then density per metre
uniform vec4 hazeSun;       // colour added towards the sun, then the distance where the haze starts
uniform float hazeMost;
uniform vec4 materials[2 * MATERIALS]; // gloss, power, metal, sheen; leaf, kind of grain, amount, scale

uniform sampler2DShadow shadowMap; // LINEAR, COMPARE_REF_TO_TEXTURE, LEQUAL
uniform mat3 lightAxes;     // rows: right, up, towards the light
uniform vec3 shadowFrom;    // smallest right and up, largest height towards the light
uniform vec3 shadowScale;   // 1 / size of the box
uniform float shadowTexel;  // metres
uniform float softness;     // radius of the edge of a shadow, metres

uniform sampler2D heights;  // the scene from above, R8, with mipmaps
uniform vec4 heightBox;     // smallest x and z, 1 / side, lowest height
uniform float heightRange;  // metres between 0 and 1
uniform vec4 open;          // radius in metres, strength, level of the near look, level of the far look

uniform sampler2D noise;    // 256 x 256, RGB8, REPEAT, mipmaps: broad, fine, blotches
uniform vec2 canvasSize;
uniform float shine, exposure, saturation, vignette;
out vec4 result;

const int WOOD = 1, TURNED = 2, FELT = 3, BLOTCH = 4, STONE = 5, FINE = 6, GRASS = 7, WATER = 8, STRAW = 9;

const vec2 DISC[8] = vec2[8](vec2(-0.94, -0.40), vec2(0.35, -0.93), vec2(0.90, 0.38), vec2(-0.34, 0.93),
                             vec2(0.0, 0.0), vec2(-0.45, 0.28), vec2(0.42, -0.26), vec2(0.20, 0.50));
// TAPS is 8 for the high quality. With TAPS 4, use (-0.6, -0.6), (0.6, -0.6), (0.6, 0.6), (-0.6, 0.6).

float shadowAt(vec3 n, float facing) {
  vec3 p = lightAxes * (vWorld + n * shadowTexel * 1.5);
  // Each comparison follows the slope of the surface: without it, 4 taps draw stripes on the grass under a low sun.
  vec2 slope = -(lightAxes * n).xy / max(facing, 0.35);
  float lit = 0.0;
  for (int i = 0; i < TAPS; i++) {
    vec2 o = DISC[i] * softness;
    lit += texture(shadowMap, vec3((p.xy + o - shadowFrom.xy) * shadowScale.xy,
                                   (shadowFrom.z - p.z - dot(slope, o) - shadowTexel * 0.6) * shadowScale.z));
  }
  return lit / float(TAPS);
}

float openAt(vec3 n) {
  vec2 near = (vWorld.xz + n.xz * open.x * 0.45 - heightBox.xy) * heightBox.z;
  vec2 far = (vWorld.xz + n.xz * open.x * 0.9 - heightBox.xy) * heightBox.z;
  float above = heightBox.w - vWorld.y;
  float hidden = clamp((textureLod(heights, near, open.z).r * heightRange + above) / (open.x * 0.9), 0.0, 1.0) * 0.62
               + clamp((textureLod(heights, far, open.w).r * heightRange + above) / (open.x * 1.2), 0.0, 1.0) * 0.5;
  return (1.0 - open.y * min(hidden, 1.0)) * (1.0 + 0.5 * min(n.y, 0.0));
}

float grainAt(int kind, float s, inout vec3 n, inout float gloss) {
  vec3 side = abs(vShape);
  vec2 at = side.y >= max(side.x, side.z) ? vLocal.xz : side.z >= side.x ? vLocal.xy : vLocal.zy;
  float h = vSeed * 0.6180339;
  if (kind == WOOD) {
    float wave = texture(noise, vec2(at.x * 0.11 * s + h, at.y * 0.35 * s + h * 1.7)).b;
    float broad = texture(noise, vec2(at.x * 0.10 * s + h * 3.1, at.y * 1.15 * s + wave * 0.35 + h)).r;
    float fine = texture(noise, vec2(at.x * 0.45 * s + h, at.y * 7.5 * s)).g;
    gloss *= 0.85 + 0.3 * broad;
    return (broad - 0.5) * 1.35 + (fine - 0.5) * 0.42;
  }
  if (kind == TURNED) { // rings around the axis of the lathe
    float broad = texture(noise, vec2(vLocal.y * 0.16 * s + h, (vLocal.x * 0.9 + vLocal.z * 0.55) * 1.3 * s + h * 2.3)).r;
    float fine = texture(noise, vec2(vLocal.y * 0.6 * s + h, (vLocal.x + vLocal.z * 0.7) * 7.0 * s)).g;
    return (broad - 0.5) * 1.3 + (fine - 0.5) * 0.35;
  }
  if (kind == FELT) return (texture(noise, vWorld.xz * 2.1 * s).g - 0.5) * 0.9 + (texture(noise, vWorld.xz * 5.3 * s).g - 0.5) * 0.7
                         + (texture(noise, vWorld.xz * 0.12).b - 0.5) * 0.7;
  if (kind == BLOTCH) return (texture(noise, at * 0.9 * s + h).r - 0.5) * 1.4 + (texture(noise, at * 2.4 * s + h).g - 0.5) * 0.6;
  if (kind == STONE) return (texture(noise, at * 0.5 * s + h).r - 0.5) * 1.1 + (texture(noise, at * 1.9 * s + h).g - 0.5) * 0.7;
  if (kind == FINE) return texture(noise, at * 3.0 * s + h).g - 0.5;
  if (kind == GRASS) return (texture(noise, vWorld.xz * vec2(0.045, 0.06) * s).b - 0.5) * 1.5 + (texture(noise, vWorld.xz * vec2(0.35, 0.5) * s).r - 0.5) * 0.7
                          + (texture(noise, vWorld.xz * vec2(2.6, 1.6) * s).g - 0.5) * 0.45;
  if (kind == STRAW) return (texture(noise, vec2(at.x * 1.1 + h, at.y * 6.5)).g - 0.5) * 1.1 + (texture(noise, vec2(at.x * 0.9 + h, at.y * 4.0)).r - 0.5) * 0.8;
  // WATER: ripples, also in the normal. A game that wants a current adds its time to vWorld.x here.
  float a = texture(noise, vWorld.xz * vec2(0.16, 1.1)).r, b = texture(noise, vWorld.xz * vec2(0.30, 1.9) + vec2(0.6, 0.3)).r;
  n = normalize(n + vec3((b - 0.5) * 0.16, 0.0, (a - 0.5) * 0.34));
  return (a - 0.5) * 1.2;
}

/** Tone curve "Khronos PBR Neutral", then sRGB, then less than one step of noise against bands in soft gradients. */
vec3 finish(vec3 c) {
  vec2 q = gl_FragCoord.xy / canvasSize * 2.0 - 1.0;
  c *= exposure * (1.0 - vignette * clamp((dot(q * q, vec2(0.6, 0.75)) - 0.25) / 1.1, 0.0, 1.0));
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, saturation), 0.0);
  float low = min(c.r, min(c.g, c.b));
  c -= low < 0.08 ? low - 6.25 * low * low : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak > 0.76) {
    float top = 1.0 - 0.0576 / (peak - 0.52);
    c = mix(c * top / peak, vec3(top), 1.0 - 1.0 / (0.15 * (peak - top) + 1.0));
  }
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  return c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}

void main() {
  vec4 m = materials[2 * vMaterial], g = materials[2 * vMaterial + 1];
  float gloss = m.x, metal = m.z, leaf = g.x;
  int kind = int(g.y);
  vec3 n = normalize(vNormal), v = normalize(eye.xyz - vWorld * eye.w), base = vColor.rgb;
  if (kind > 0) { // dark veins are also warmer, or yellower on leaves: one tone, three exponents
    float tone = max(1.0 + 2.0 * g.z * grainAt(kind, g.w, n, gloss), 0.05);
    base *= pow(vec3(tone), kind <= TURNED ? vec3(0.85, 1.1, 1.35) : kind == GRASS || kind == BLOTCH ? vec3(1.35, 0.95, 0.8) : vec3(1.0));
  }

  float facing = dot(n, keyDir), seen = max(dot(n, v), 0.0), edge = 1.0 - seen;
  float lit = facing > -0.05 ? shadowAt(n, facing) : 0.0, air = openAt(n);
  vec3 key = keyColor * mix(1.0, poolEdge, smoothstep(pool.z, pool.w, distance(vWorld.xz, pool.xy)));
  vec3 around = mix(bounce, sky, n.y * 0.5 + 0.5) * air;

  vec3 rgb = (base + shine) * (1.0 - metal) * (key * max(mix(facing, 1.0, leaf * 0.35), 0.0) * lit + around);
  rgb += base * vec3(1.25, 1.1, 0.45) * key * leaf * max(0.35 - 0.75 * dot(v, keyDir), 0.0) * (0.35 + 0.65 * lit) * 0.5; // through leaves
  rgb += (base * 0.7 + 0.12) * rimColor * max(dot(n, rimDir), 0.0) * (0.25 + 0.75 * edge * edge) * air;
  rgb += (base + 0.06) * m.w * edge * edge * edge * air * (sky + key * lit * 0.5); // cloth and fur
  if (gloss > 0.0) {
    vec3 r = reflect(-v, n), f0 = mix(vec3(0.045), base, metal);
    float spot = facing > 0.0 ? pow(max(dot(n, normalize(keyDir + v)), 0.0), m.y) * (m.y + 8.0) * 0.04 * lit * gloss : 0.0;
    vec3 room = mix(bounce * 0.8, sky * 1.3, clamp(r.y * 0.8 + 0.35, 0.0, 1.0)) + windowColor * smoothstep(windowEdge.x, windowEdge.y, dot(r, windowDir));
    vec3 mirror = mix(f0, max(vec3(gloss), f0), pow(edge, 5.0) * 0.9);
    rgb += f0 * key * spot + mirror * room * (0.35 + 0.65 * air) * (0.35 + 0.65 * gloss) * (1.0 + 0.35 * metal);
  }
  for (int i = 0; i < 2; i++) {
    vec3 to = lampAt[i].xyz - vWorld;
    float d2 = dot(to, to);
    rgb += base * lampColor[i] * max(dot(n, to) * inversesqrt(d2) * 0.7 + 0.3, 0.0) / (1.0 + d2 / (lampAt[i].w * lampAt[i].w));
  }
  rgb += vColor.rgb * vGlow;

  if (eye.w > 0.0) {
    float far = distance(eye.xyz / eye.w, vWorld);
    vec3 air2 = haze.rgb + hazeSun.rgb * pow(max(-dot(v, keyDir), 0.0), 6.0);
    rgb = mix(rgb, air2, min(1.0 - exp(-max(far - hazeSun.w, 0.0) * haze.w), hazeMost));
  }
  result = vec4(finish(rgb) * vColor.a, vColor.a);
}
