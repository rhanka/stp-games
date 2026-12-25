/**
 * The light of the painted boxes (docs/design/pictures/studio/core.mjs and covers.mjs), for triangles: one sun with a soft shadow, the sky, a window
 * that shines on what is glossy, and the same film.
 */
export const LIGHT_VERTEX = `#version 300 es
layout(location = 0) in vec3 position;
uniform mat4 place;
uniform mat4 seen;
void main() { gl_Position = seen * place * vec4(position, 1.0); }`;

export const LIGHT_FRAGMENT = `#version 300 es
precision highp float;
void main() {}`;

export const VERTEX = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 within;
uniform mat4 place;
uniform mat4 seen;
out vec3 vAt;
out vec3 vNormal;
out vec3 vWithin;
out vec3 vSide;
void main() {
  vec4 at = place * vec4(position, 1.0);
  vAt = at.xyz;
  mat3 m = mat3(place);
  vNormal = mat3(cross(m[1], m[2]), cross(m[2], m[0]), cross(m[0], m[1])) * normal;
  vWithin = within;
  vSide = normal;
  gl_Position = seen * at;
}`;

export const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vAt;
in vec3 vNormal;
in vec3 vWithin;
in vec3 vSide;
uniform vec3 eye;
uniform vec3 near;
uniform vec3 far;
uniform float night;
uniform vec3 color;
uniform vec4 look; // gloss, metal, glow, kind: 0 plain, 1 print on the top, 2 print on the front, 3 the ground, 4 its shadow alone
uniform sampler2D print;
uniform sampler2DShadow sunMap;
uniform sampler2DShadow skyMap;
uniform mat4 sun;
uniform mat4 sky;
out vec4 result;
const vec3 SUN = vec3(-0.5, 0.68, 0.535);
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
// Points of a disc, each one as far from the others as it can be; turned from pixel to pixel, and the eye makes one soft edge of them.
float open(sampler2DShadow map, mat4 seen, vec3 at, float reach, float bias) {
  vec3 p = (seen * vec4(at, 1.0)).xyz * 0.5 + 0.5;
  float turn = fract(dot(gl_FragCoord.xy, sqrt(vec2(2.0, 3.0)))) * 6.2832;
  float sum = 0.0;
  for (int i = 0; i < 24; i++) {
    // The golden angle, pi (3 - sqrt 5).
    float a = float(i) * 2.39996 + turn;
    sum += texture(map, vec3(p.xy + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 24.0) * reach, p.z - bias));
  }
  return sum / 24.0;
}
vec3 around(vec3 d) {
  vec3 c = mix(near, vec3(1.0, 1.0, 1.1), 0.55) * (smoothstep(-0.3, 0.9, d.y) * 0.55 + 0.12);
  float u = dot(d, vec3(-0.55, 0.62, 0.56));
  if (u > 0.0) {
    float s = abs(d.x * 0.78 + d.z * 0.62) / u;
    float t = abs(d.y * 0.75 - d.z * 0.45 + d.x * 0.4) / u;
    c += smoothstep(0.44, 0.32, s) * smoothstep(0.52, 0.4, t) * smoothstep(0.01, 0.06, s) * 4.2 * vec3(1.0, 0.95, 0.86);
  }
  return c;
}
void main() {
  vec3 n = normalize(vNormal);
  if (look.w > 3.5) {
    // Soft before the sides of the picture, where nothing may be cut.
    float dim = 1.0 - mix(0.5, 1.0, open(sunMap, sun, vAt + n * 0.02, 0.02, 0.0012)) * open(skyMap, sky, vAt + n * 0.02, 0.05, 0.0012);
    result = vec4(0.0, 0.0, 0.0, dim * 0.85 * step(0.99, n.y) * smoothstep(1.2, 0.8, abs(vAt.x)) * smoothstep(1.5, 1.0, vAt.z));
    return;
  }
  vec3 toEye = normalize(eye - vAt);
  vec3 c = color;
  if (look.w > 2.5) c = mix(near, far, smoothstep(-0.5, 2.5, vAt.y));
  else if (look.w > 0.5) {
    bool front = look.w > 1.5;
    vec4 ink = texture(print, front ? vec2(vWithin.x, 1.0 - vWithin.y) : vec2(vWithin.x, vWithin.z));
    if ((front ? vSide.z : vSide.y) > 0.7) c = mix(c, toLinear(ink.rgb / max(ink.a, 0.001)), ink.a);
  }
  vec3 off = vAt + n * 0.02;
  float free = dot(n, SUN) > 0.0 ? open(sunMap, sun, off, 0.011, 0.0012) : 0.0;
  // What stands over a place takes its share of the sky, near its foot above all.
  float ao = mix(open(skyMap, sky, off + vec3(0.0, 0.01, 0.0), 0.045, 0.0012), 1.0, 0.35);
  ao *= look.w > 2.5 ? 1.0 : mix(0.72, 1.0, smoothstep(0.0, 0.35, vAt.y + max(n.y, 0.0)));
  vec3 day = mix(vec3(2.5, 2.2, 1.75), vec3(0.95, 1.05, 1.5), night);
  vec3 light = day * max(dot(n, SUN), 0.0) * free;
  vec3 below = mix(vec3(0.3, 0.26, 0.24) + near * 0.5, vec3(0.26, 0.26, 0.4), night);
  light += mix(below, mix(vec3(0.5, 0.56, 0.66), vec3(0.42, 0.48, 0.74), night), 0.5 + 0.5 * n.y) * ao;
  float gloss = look.x;
  float metal = look.y;
  vec3 seen = c * light * (1.0 - metal) + c * look.z * 1.6;
  if (gloss > 0.0) {
    float f = pow(1.0 - max(dot(n, toEye), 0.0), 5.0);
    float fr = metal > 0.5 ? 1.0 : clamp(0.04 + 0.96 * f, 0.0, 1.0) * mix(0.35, 1.0, gloss);
    float p = exp2(3.0 + gloss * 7.5);
    float s = pow(max(dot(n, normalize(SUN + toEye)), 0.0), p) * (p + 8.0) * 0.02 * gloss * free;
    vec3 tint = metal > 0.5 ? c : vec3(1.0);
    seen = seen * (1.0 - fr * 0.6) + (around(reflect(-toEye, n)) * fr * mix(0.35, 1.0, ao) + day * s) * tint;
  }
  vec3 x = seen * 0.72;
  x = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  result = vec4(mix(x * 12.92, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), x)), 1.0);
}`;
