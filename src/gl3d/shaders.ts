/**
 * GLSL ES 3.00 of the lit rendering. Light is linear until `develop`. Distances are in metres.
 * `shade` in moods.ts is the same formula in TypeScript: change both.
 */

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
vec3 place(vec3 local) {
  vec4 point = vec4(local, 1.0);
  return vec3(dot(row0, point), dot(row1, point), dot(row2, point));
}
// The normal of a rounded box does not depend on its size, because its corners are never stretched.
vec3 shapeNormal() { return size.w > 0.0 ? normal : normal / size.xyz; }
vec3 shapePoint() { return position * (size.xyz - 2.0 * size.w) + normal * size.w; }
// Matrix of cofactors: right for any scale of the groups.
vec3 turn(vec3 n) {
  return vec3(dot(cross(row1.xyz, row2.xyz), n), dot(cross(row2.xyz, row0.xyz), n), dot(cross(row0.xyz, row1.xyz), n));
}
`;

export const LIT_VERTEX = `${INSTANCE}
uniform mat4 view;
uniform mat4 projection;
uniform float shine;
out vec3 vWorld;
out vec3 vNormal;
out float vDepth;           // metres along the axis of the camera
flat out vec4 vColor;       // linear
flat out float vShine;      // what the tone curve takes away from this colour
vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
void main() {
  vWorld = place(shapePoint());
  vNormal = turn(shapeNormal());
  vec4 eyePoint = view * vec4(vWorld, 1.0);
  vDepth = -eyePoint.z;
  vColor = vec4(toLinear(color.rgb), color.a);
  float low = min(vColor.r, min(vColor.g, vColor.b));
  vShine = shine * (low < 0.04 ? 0.4 * sqrt(low) - low : 0.04);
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

vec3 backdropAt() {
  vec2 q = vec2(gl_FragCoord.x, canvasSize.y - gl_FragCoord.y) / canvasSize;
  vec3 c = mix(backTop, backMiddle, smoothstep(0.0, backShape.x, q.y));
  c = mix(c, backBottom, smoothstep(backShape.x, 1.0, q.y));
  if (glow.w > 0.0) {
    vec2 d = (q - glow.xy) * vec2(canvasSize.x / canvasSize.y, 1.0) * glow.z;
    c += glowColor * glow.w * exp(-2.0 * dot(d, d));
  }
  return backShape.y > 0.5 ? develop(c) : c;
}

/** Less than one step of noise, against bands in soft gradients. */
float grit() {
  return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}
`;

export const LIT_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in float vDepth;
flat in vec4 vColor;
flat in float vShine;
uniform vec4 eye;           // homogeneous: xyz / w is the eye, and w = 0 when the lines of the view are parallel
uniform vec3 keyDir;
uniform vec3 keyColor;
uniform vec3 sky;
uniform vec3 bounce;
uniform vec3 rimDir;
uniform vec3 rimColor;
uniform vec3 pool;          // of a lamp: radius of the full light, 1 / metres to its end, share left there
uniform vec4 haze;          // colour, then density per metre
uniform vec4 hazeSun;       // colour added towards the sun, then the distance where the haze starts
uniform float hazeMost;
uniform vec2 fog;           // start, 1 / length: the scene melts into what lies behind it
uniform vec4 fogColor;      // alpha 0: the colour of the backdrop at the same place
out vec4 result;
${SCREEN}
void main() {
  vec3 base = vColor.rgb;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(eye.xyz - vWorld * eye.w);
  float facing = dot(n, keyDir);
  // Never below 0: a power of a negative number is undefined.
  float edge = clamp(1.0 - dot(n, v), 0.0, 1.0);
  float lit = 1.0;
  float air = 1.0;
  vec3 key = keyColor * mix(1.0, pool.z, smoothstep(0.0, 1.0, (length(vWorld.xz) - pool.x) * pool.y));
  vec3 around = mix(bounce, sky, n.y * 0.5 + 0.5) * air;

  vec3 rgb = (base + vShine) * (key * max(facing, 0.0) * lit + around);
  rgb += (base * 0.7 + 0.12) * rimColor * max(dot(n, rimDir), 0.0) * (0.25 + 0.75 * edge * edge) * air;

  if (haze.w > 0.0 && eye.w > 0.0) {
    float away = distance(eye.xyz / eye.w, vWorld);
    vec3 mist = haze.rgb + hazeSun.rgb * pow(max(-dot(v, keyDir), 0.0), 6.0);
    rgb = mix(rgb, mist, min(1.0 - exp(-max(away - hazeSun.w, 0.0) * haze.w), hazeMost));
  }
  vec3 shown = develop(rgb);
  float veil = clamp((vDepth - fog.x) * fog.y, 0.0, 1.0);
  if (veil > 0.0) shown = mix(shown, fogColor.a > 0.0 ? fogColor.rgb : backdropAt(), veil);
  result = vec4((shown + grit()) * vColor.a, vColor.a);
}`;

/** One triangle larger than the canvas, without any buffer. */
export const BACKDROP_VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 1.0, 1.0);
}`;

export const BACKDROP_FRAGMENT = `#version 300 es
precision highp float;
out vec4 result;
${SCREEN}
void main() {
  result = vec4(backdropAt() + grit(), 1.0);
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
  vColor = color;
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
out vec4 result;
void main() {
  float lit = min((dot(normalize(vNormal), light) + 1.0) / (light.y + 1.0), 1.0);
  vec3 shade = ambient * vec3(0.93, 0.98, 1.1);
  vec3 rgb = mix(vColor.rgb * mix(shade, vec3(1.0), lit), fogColor, vFog);
  result = vec4(rgb * vColor.a, vColor.a);
}`;

/** A soft disc under a shape. */
export const DISC_VERTEX = `${PLAIN}
out vec2 vPlane;
flat out vec2 vHalf;
flat out vec4 vColor;
void main() {
  vec4 eyePoint = view * vec4(place(position * size.xyz), 1.0);
  vPlane = position.xz * size.xz;
  vHalf = size.xz * 0.5;
  vColor = vec4(color.rgb, color.a * (1.0 - fogAt(eyePoint)));
  gl_Position = projection * eyePoint;
}`;

export const DISC_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vPlane;
flat in vec2 vHalf;
flat in vec4 vColor;
out vec4 result;
void main() {
  float radius = min(vHalf.x, vHalf.y);
  float d = length(max(abs(vPlane) - vHalf + radius, vec2(0.0))) / radius;
  float alpha = vColor.a * (1.0 - smoothstep(0.3, 1.0, d));
  result = vec4(vColor.rgb * alpha, alpha);
}`;
