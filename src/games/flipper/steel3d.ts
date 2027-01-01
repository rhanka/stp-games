/** The ball is a mirror of steel: a piece of shader that this game adds to those of the 3D part, for its balls alone. */
import type { Theme } from '../../gl/types';
import { FluidRenderer } from '../../gl3d/fluid';
import type { Renderer3D } from '../../gl3d/types';
import { ordered } from './order3d';
import { FLAT } from './part';

/** The colour of the ball. */
export const BALL = 'c4cad4';
/** Floor colours for the tables that predate scene-supplied colours. */
export const FLOORS: Readonly<Record<string, readonly [number, number, number]>> = {
  'ile-au-tresor': [28, 24, 17], 'vingt-mille-lieues': [6, 19, 20], 'tour-du-monde': [23, 9, 8], odyssee: [27, 17, 10], 'neuf-mondes': [17, 24, 27], 'mille-et-une-nuits': [8, 18, 22], 'livre-de-la-jungle': [17, 13, 8],
};
/** Steel has no grain, so that its seed is free: it says that this is a ball, and what the floor is like. */
export const steelSeed = (table: string, [r, g, b] = FLOORS[table] ?? [26, 24, 20]) => 1024 * (32 + r) + 32 * g + b;

/** What is kept of the seed for a thing of wire: a model does not keep the last five bits. None of them set is also the mark of what may be thin. */
export const WIRE = ~31;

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
  roof: 0.55, slit: 0.42, open: 0.8,
  /** Without the lights, as shares of the colour of the ball: under the horizon, more towards the foot, over the horizon, less towards the top. Its mirror follows the camera and not each ball: a lower horizon keeps enough of the bright side at the far end. */
  plainHorizon: 0.1, plainNear: 0.16, plainLow: 0.22, plainFar: 1.25, plainTop: 0.4,
  /** On a rod of a few pixels the horizon is wider: by this much for a pixel as wide as the radius of a rod, up to 1; and by this much in the simplest drawing. One side stays light and the other dark, all along. */
  soft: 1.2, plainSoft: 0.6,
  /** A light on a thing so thin that its side turns within a pixel is wider and weaker: how much, and from which turn on. What is wider than some twenty pixels keeps its own. */
  spread: 0.5, turn: 0.02,
} as const;

// Four-decimal GLSL literals from STEEL, kept as complete fragments for the production bundle.
/** Radius of a rod of wire, in metres. */
export const ROD = 0.045;

// It takes the place of the room and of the window that a coat reflects.
const MIRROR = `if (vOwn.y > 32767.0) {
f0 = vec3(0.8200);
vec3 ground = floor(mod(vOwn.yyy / vec3(1024.0, 32.0, 1.0), 32.0)) / 31.0;
vec3 far = sky * 1.1000 + key * 0.2200;
far = mix(vec3(dot(far, vec3(0.2126, 0.7152, 0.0722))), far, 0.3000);
float rise = r.y * 0.5000 - r.z * 0.8700 - 0.3000 + 0.1600 * r.x * r.x + 0.0220 * sin(r.x * 6.0000) + 0.0070 * sin(r.x * 17.0000);
float above = smoothstep(-0.0300, 0.0300, rise);
float lone = 1.0;
if (mod(vOwn.y, 32.0) < 0.5) {
pixel -= v * dot(pixel, v);
float soft = min(1.2000 * length(pixel) / 0.0450, 1.0);
above = smoothstep(-0.0300 - soft, 0.0300 + soft, rise);
lone = 0.0;
}
spot *= lone;
room = far * mix(0.0250 + 0.1000 * max(-rise, 0.0), max(1.0 - 1.0500 * rise, 0.0), above);
room = mix(room, ground * ground * (bounce + key * 0.5) * 0.2200, smoothstep(0.7800, 0.9800, -r.y) * lone);
vec2 glass = abs(vWorld.xz + r.xz / max(r.y, 0.05) * 9.0 - vec2(-5.0000, -13.0000)) / vec2(5.5000, 2.2000);
float stroke = (1.0 - smoothstep(0.85, 1.1, max(glass.x, glass.y))) * step(0.05, r.y);
room += far * 3.0000 * stroke * lone;
#if READS > 0
for (int i = 1; i < 4; i++) {
vec3 at = vWorld + r * min(0.55 * float(i), 0.9 * vWorld.y / max(-r.y, 0.03));
vec2 place = (at.xz - heightBox.xy) * heightBox.z;
room *= 1.0 - 0.5500 * smoothstep(0.1, 0.45, textureLod(heights, place, 2.0).r * heightRange + heightBox.w - at.y) * ins(place);
}
room = max(room, far * 0.8000 * above * lone * (1.0 - smoothstep(0.0, 0.4200, rise)));
#endif
}
`;

// Without lights: the same horizon and lamp, in the colour of the ball.
const PLAIN = `if (vBack != vec3(0.0)) {
vec3 r = reflect(-normalize(vBack), normalize(vNormal));
float rise = r.y * 0.5000 - r.z * 0.8700 - 0.1000 + 0.1600 * r.x * r.x + 0.0220 * sin(r.x * 6.0000) + 0.0070 * sin(r.x * 17.0000);
float above = smoothstep(-0.0300, 0.0300, rise);
float lone = 1.0;
if (dot(vBack, vBack) > 2.0) {
float soft = 0.6000;
above = smoothstep(-0.0300 - soft, 0.0300 + soft, rise);
lone = 0.0;
}
vec2 glass = abs(r.xz / max(r.y, 0.05) * 9.0 - vec2(-5.0000, -13.0000)) / vec2(5.5000, 2.2000);
float stroke = (1.0 - smoothstep(0.85, 1.1, max(glass.x, glass.y))) * step(0.05, r.y);
rgb = vColor.rgb * mix(0.1600 + 0.2200 * max(-rise, 0.0), 1.2500 - 0.4000 * rise, above) + stroke * lone;
}
`;

// Brass wires and rails too: a light narrower than a pixel is seen on some pixels and not on the next. What changes from a pixel to the next is read here, outside any condition.
const SPREAD = `vec3 pixel = dFdx(vWorld);
vec3 nx = dFdx(n);
vec3 ny = dFdy(n);
float sharp = 1.0 / (1.0 / max(vSurface.y, 1.0) + 0.5000 * max(dot(nx, nx) + dot(ny, ny) - 0.0200, 0.0));
`;

/** A shader with the ball of steel in it: that with the lights, and the two of the simplest drawing. The others stay as they are. */
export const mirrored = (shader: string) => shader
  .replace(/vec3 mirror ?=/, (line) => MIRROR + line)
  .replace(/float facing ?= ?dot[^;]*;/, (line) => SPREAD + line)
  .replace(/float spot ?= ?facing[^;]*;/, (line) => line.replaceAll('vSurface.y', 'sharp'))
  .replace(/(in|out) float vFog;/, '$& flat $1 vec3 vBack;')
  .replace(/vFog ?= ?fgA[^;]*;/, '$& vBack = own.y > 32767.0 ? vec3(view[0].z, view[1].z, view[2].z) * (mod(own.y, 32.0) < 0.5 ? 2.0 : 1.0) : vec3(0.0);')
  .replace(/vec3 rgb ?= ?mix[^;]*;/, (line) => line + PLAIN);

export class SteelRenderer extends FluidRenderer {
  override record(draw: (renderer: Renderer3D) => void, theme: Theme, calm: boolean) {
    return super.record((r) => {
      draw(r);
      FLAT.hold?.(this.scene);
    }, theme, calm);
  }
  protected override link(vertex: string, fragment: string) {
    return super.link(ordered(mirrored(vertex)), ordered(mirrored(fragment)));
  }
}
