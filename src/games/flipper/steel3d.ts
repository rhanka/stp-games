/** The ball is a mirror of steel: a piece of shader that this game adds to those of the 3D part, for its balls alone. */
import { FluidRenderer } from '../../gl3d/fluid';

/** The colour of the floor of each table, as the ball shows it at its foot: red, green and blue from 0 to 31. A new table adds its own. */
export const FLOORS: Readonly<Record<string, readonly [number, number, number]>> = {
  'ile-au-tresor': [28, 24, 17], 'vingt-mille-lieues': [6, 19, 20], 'tour-du-monde': [23, 9, 8], odyssee: [27, 17, 10], 'neuf-mondes': [17, 24, 27],
};
/** Steel has no grain, so that its seed is free: it says that this is a ball, and what the floor is like. */
export const steelSeed = (table: string) => {
  const [r, g, b] = FLOORS[table] ?? [26, 24, 20];
  return 1024 * (32 + r) + 32 * g + b;
};

/**
 * What the ball shows, along the line of the look that it sends back. The far side of the room is bright and the near side, where the player
 * stands, is dark: between them the horizon crosses the ball, a sharp and slightly wavy line. `testing/steel.ts` reads the same numbers.
 */
export const STEEL = {
  /** Share of the light that steel sends back, the same for all colours. */
  back: 0.82,
  /** What is left of the colours of the table: the rest is grey. */
  tint: 0.3,
  /** The far side is up and away from the player: this much of each. */
  up: 0.5, away: 0.87,
  /** Where the horizon is on this way, how sharp, how much it bends, and its two waves: height, then number. */
  horizon: 0.3, sharp: 0.03, curve: 0.16, wave: 0.022, waves: 6, ripple: 0.007, ripples: 17,
  /** The light of the far side: of the sky, then of the main light; and how much darker it gets towards the top. */
  sky: 1.1, key: 0.22, top: 1.05,
  /** The near side, as a share of the far one: under the horizon, and how much is added towards the foot. */
  near: 0.025, low: 0.1,
  /** The floor: only at the foot, from here to here on the way down, and darkened. */
  foot: 0.78, full: 0.98, floor: 0.22,
  /** The lamp: a small stroke of white. Its place over the table, its half sides, its light. */
  lampX: -5, lampZ: -13, lampLong: 5.5, lampWide: 2.2, lamp: 3,
  /** What a thing over the ball, or near it, takes from it, three times at most; and the light that comes in from the far side under a roof: how high, how much. */
  roof: 0.55, slit: 0.32, open: 0.65,
} as const;
const N = Object.fromEntries(Object.entries(STEEL).map(([name, value]) => [name, value.toFixed(4)])) as Record<keyof typeof STEEL, string>;

const MIRROR = `
if (vOwn.y > 32767.0) {
f0 = vec3(${N.back});
vec3 ground = floor(mod(vOwn.yyy / vec3(1024.0, 32.0, 1.0), 32.0)) / 31.0;
vec3 far = sky * ${N.sky} + key * ${N.key};
far = mix(vec3(dot(far, vec3(0.2126, 0.7152, 0.0722))), far, ${N.tint});
float rise = r.y * ${N.up} - r.z * ${N.away} - ${N.horizon} + ${N.curve} * r.x * r.x + ${N.wave} * sin(r.x * ${N.waves}) + ${N.ripple} * sin(r.x * ${N.ripples});
float above = smoothstep(-${N.sharp}, ${N.sharp}, rise);
room = far * mix(${N.near} + ${N.low} * max(-rise, 0.0), max(1.0 - ${N.top} * rise, 0.0), above);
room = mix(room, ground * ground * (bounce + key * 0.5) * ${N.floor}, smoothstep(${N.foot}, ${N.full}, -r.y));
vec2 glass = abs(vWorld.xz + r.xz / max(r.y, 0.05) * 9.0 - vec2(${N.lampX}, ${N.lampZ})) / vec2(${N.lampLong}, ${N.lampWide});
room += far * ${N.lamp} * (1.0 - smoothstep(0.85, 1.1, max(glass.x, glass.y))) * step(0.05, r.y);
#if WINDOW == 1
room -= windowColor * smoothstep(windowEdge.x, windowEdge.y, dot(r, windowDir));
#endif
#if READS > 0
for (int i = 1; i < 4; i++) {
vec3 at = vWorld + r * min(0.55 * float(i), 0.9 * vWorld.y / max(-r.y, 0.03));
vec2 place = (at.xz - heightBox.xy) * heightBox.z;
room *= 1.0 - ${N.roof} * smoothstep(0.1, 0.45, textureLod(heights, place, 2.0).r * heightRange + heightBox.w - at.y) * inside(place);
}
room = max(room, far * ${N.open} * above * (1.0 - smoothstep(0.0, ${N.slit}, rise)));
#endif
}
`;

/** The room that a coat reflects, then that of the ball. */
export const mirrored = (fragment: string) => fragment.replace(/vec3 room ?=[^;]*;/, (line) => line + MIRROR);

export class SteelRenderer extends FluidRenderer {
  protected override link(vertex: string, fragment: string) {
    return super.link(vertex, mirrored(fragment));
  }
}
