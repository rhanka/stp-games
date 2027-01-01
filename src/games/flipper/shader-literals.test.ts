import { expect, it } from 'vitest';
import { CLEAR, ordered } from './order3d';
import { mirrored, ROD, STEEL } from './steel3d';

// Build the expected GLSL in tests so the production shaders can keep their numbers written out, each as short as GLSL allows with a digit on both sides.
const glsl = (value: number) => (Number.isInteger(value) ? value.toFixed(1) : String(value));
const N = Object.fromEntries(Object.entries(STEEL).map(([name, value]) => [name, glsl(value)])) as Record<keyof typeof STEEL, string>;

// The two pieces that both drawings share: how high the line of the look goes over the horizon, and how far it falls from the lamp.
const rise = (horizon: string) => `float rise = r.y * ${N.up} - r.z * ${N.away} - ${horizon} + ${N.curve} * r.x * r.x + ${N.wave} * sin(r.x * ${N.waves}) + ${N.ripple} * sin(r.x * ${N.ripples});
float above = smoothstep(-${N.sharp}, ${N.sharp}, rise);
`;
/** On a thing of wire. The lamp, the main light and the floor, which are smaller than a pixel there, go away: they would make a row of dots. */
const thin = (wire: string, soft: string) => `float lone = 1.0;
if (${wire}) {
${soft}above = smoothstep(-${N.sharp} - soft, ${N.sharp} + soft, rise);
lone = 0.0;
}
`;
// By the size of a pixel there, and not by what changes from one to the next: on a side as thin as a pixel, that jumps.
const LIT_SOFT = `pixel -= v * dot(pixel, v);
float soft = min(${N.soft} * length(pixel) / ${glsl(ROD)}, 1.0);
`;
const lamp = (from: string) => `vec2 glass = abs(${from}r.xz / max(r.y, 0.05) * 9.0 - vec2(${N.lampX}, ${N.lampZ})) / vec2(${N.lampLong}, ${N.lampWide});
float stroke = (1.0 - smoothstep(0.85, 1.1, max(glass.x, glass.y))) * step(0.05, r.y);
`;

// It takes the place of the room and of the window that a coat reflects.
const MIRROR = `if (vOwn.y > 32767.0) {
f0 = vec3(${N.back});
vec3 ground = floor(mod(vOwn.yyy / vec3(1024.0, 32.0, 1.0), 32.0)) / 31.0;
vec3 far = sky * ${N.sky} + key * ${N.key};
far = mix(vec3(dot(far, vec3(0.2126, 0.7152, 0.0722))), far, ${N.tint});
${rise(N.horizon)}${thin('mod(vOwn.y, 32.0) < 0.5', LIT_SOFT)}spot *= lone;
room = far * mix(${N.near} + ${N.low} * max(-rise, 0.0), max(1.0 - ${N.top} * rise, 0.0), above);
room = mix(room, ground * ground * (bounce + key * 0.5) * ${N.floor}, smoothstep(${N.foot}, ${N.full}, -r.y) * lone);
${lamp('vWorld.xz + ')}room += far * ${N.lamp} * stroke * lone;
#if READS > 0
for (int i = 1; i < 4; i++) {
vec3 at = vWorld + r * min(0.55 * float(i), 0.9 * vWorld.y / max(-r.y, 0.03));
vec2 place = (at.xz - heightBox.xy) * heightBox.z;
room *= 1.0 - ${N.roof} * smoothstep(0.1, 0.45, textureLod(heights, place, 2.0).r * heightRange + heightBox.w - at.y) * ins(place);
}
room = max(room, far * ${N.open} * above * lone * (1.0 - smoothstep(0.0, ${N.slit}, rise)));
#endif
}
`;

// The simplest drawing has no lights: the same horizon and the same lamp, by the normal alone, in the colour of the ball.
const PLAIN = `if (vBack != vec3(0.0)) {
vec3 r = reflect(-normalize(vBack), normalize(vNormal));
${rise(N.plainHorizon)}${thin('dot(vBack, vBack) > 2.0', `float soft = ${N.plainSoft};\n`)}${lamp('')}rgb = vColor.rgb * mix(${N.plainNear} + ${N.plainLow} * max(-rise, 0.0), ${N.plainFar} - ${N.plainTop} * rise, above) + stroke * lone;
}
`;

// Brass wires and rails too: a light narrower than a pixel is seen on some pixels and not on the next. What changes from a pixel to the next is read here, outside any condition.
const SPREAD = `vec3 pixel = dFdx(vWorld);
vec3 nx = dFdx(n);
vec3 ny = dFdy(n);
float sharp = 1.0 / (1.0 / max(vSurface.y, 1.0) + ${N.spread} * max(dot(nx, nx) + dot(ny, ny) - ${N.turn}, 0.0));
`;

const PULL = `eP.xyz += (min(size.x, ${CLEAR.toFixed(2)}) - own.y) * `;
// Its height over the floor, once it is in its place. The sky and the sea have no floor at 0.
const ABOVE = `
vec3 source = pla(vec3(0.0));
if (source.y > 0.0 && source.z > -4.0) vAbove = dot(view[1].xyz, eP.xyz - view[3].xyz) / min(source.y, 0.25 * size.x);`;
/**
 * A light turned to the eye leans back as the camera looks down: the sky, an upright sheet, would cut the upper half of the glow of a sun or a moon. Out
 * there it keeps its picture and takes the depth of an upright sheet, `CLEAR` in front of its source.
 */
const UPRIGHT = `
float rear = pla(vec3(0.0)).z;
if (own.w > 1.5 && rear < -4.0) {
vec3 ray = vec3(0.0, 0.0, projection[3][3]) + projection[2][3] * eP.xyz;
vec4 sheet = projection * vec4(eP.xyz + ray * (rear + ${CLEAR.toFixed(2)} - dot(view[2].xyz, eP.xyz - view[3].xyz)) / dot(view[2].xyz, ray), 1.0);
gl_Position.z = sheet.z / sheet.w * gl_Position.w;
}`;

it('keeps the steel shader fragments in sync with STEEL and ROD', () => {
  const lit = 'vec3 mirror = vec3(0.0);';
  const plain = 'vec3 rgb = mix(a, b, f);';
  const facing = 'float facing = dot(n, v);';
  expect(mirrored(lit)).toBe(MIRROR + lit);
  expect(mirrored(plain)).toBe(plain + PLAIN);
  expect(mirrored(facing)).toBe(SPREAD + facing);
});

it('keeps the light positioning clauses in sync with CLEAR', () => {
  const way = 'dir;';
  const project = '\ngl_Position = projection * eP;';
  expect(ordered('eP.xyz += size.x * ' + way + project)).toBe(PULL + way + ABOVE + project + UPRIGHT);
});
