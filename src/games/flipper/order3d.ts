/**
 * What is behind stays behind: two pieces of shader that this game changes in those of the 3D part, for its tables alone. The third rule, the shadow
 * of the ball, is `drawShadow` in view3d.ts.
 */

/**
 * How far a light that is turned to the eye comes in front of its source, at most: enough to clear the lamp that it is around, and nothing more. What
 * stands further in front hides it.
 */
export const CLEAR = 0.5;

/** Over the table, whose floor is at 0, a light fades before the floor cuts it: over this share of its size, or from its source down when it is lower. */
const FADE = 0.25;

const PULL = `eyePoint.xyz += min(size.x, ${CLEAR.toFixed(2)}) * `;
// Its height over the floor, once it is in its place. The sky and the sea have no floor at 0.
const ABOVE = `
vec3 source = place(vec3(0.0));
if (source.y > 0.0 && source.z > -4.0) vAbove = dot(view[1].xyz, eyePoint.xyz - view[3].xyz) / min(source.y, ${FADE.toFixed(2)} * size.x);`;
/**
 * A light turned to the eye leans back as the camera looks down: the sky, an upright sheet, would cut the upper half of the glow of a sun or a moon. Out
 * there it keeps its picture and takes the depth of an upright sheet, `CLEAR` in front of its source.
 */
const UPRIGHT = `
float rear = place(vec3(0.0)).z;
if (own.w > 1.5 && rear < -4.0) {
vec3 ray = vec3(0.0, 0.0, projection[3][3]) + projection[2][3] * eyePoint.xyz;
vec4 sheet = projection * vec4(eyePoint.xyz + ray * (rear + ${CLEAR.toFixed(2)} - dot(view[2].xyz, eyePoint.xyz - view[3].xyz)) / dot(view[2].xyz, ray), 1.0);
gl_Position.z = sheet.z / sheet.w * gl_Position.w;
}`;

/** How much further the next place of the picture is. */
const beside = (way: string) => `textureLodOffset(nextDepth, vNext, 0.0, ivec2(${way})).r - depth`;
/**
 * The depth of the still picture goes back a little, as in fluid.ts, for what lies on a surface. At the edge of a thing, the change from one pixel to the
 * next is not a slope: there it takes the side that goes on, and a thing with nothing beside it, a rod, does not go back at all.
 */
const SLOPE = (share: string, most: string) => `float slope = fwidth(depth);
if (slope > 0.0001) {
float a = ${beside('-1, 0')}, b = ${beside('1, 0')}, c = ${beside('0, -1')}, d = ${beside('0, 1')};
slope = (a > 0.0 && b > 0.0 ? 0.0 : min(abs(a), abs(b))) + (c > 0.0 && d > 0.0 ? 0.0 : min(abs(c), abs(d)));
}
gl_FragDepth = depth + min(${share} * slope, ${most});`;

/** The mark of a shader that has them: a second time would declare the same names twice. */
const DONE = /\bfloat (vAbove|slope)\b/;
/** A shader with these rules in it. Those that draw no light and lay no picture down stay as they are, and so does one that has them. */
export const ordered = (shader: string) => DONE.test(shader) ? shader : shader
  .replace(/flat (in|out) float vLight;/, '$&\n$1 float vAbove;')
  .replace(/vLight ?= ?own\.w;/, '$& vAbove = 1.0;')
  .replace(/eyePoint\.xyz ?\+= ?size\.x ?\* ?([^;]*;)([^]*?gl_Position ?= ?projection ?\* ?eyePoint;)/, (_, way: string, rest: string) => PULL + way + ABOVE + rest + UPRIGHT)
  .replace(/float alpha ?= ?vColor\.a[^;]*;/, '$& alpha *= smoothstep(0.0, 1.0, vAbove);')
  .replace(/gl_FragDepth ?= ?depth ?\+ ?min\(([\d.]+) ?\* ?fwidth\(depth\), ?([\d.]+)\);/, (_, share: string, most: string) => SLOPE(share, most));
