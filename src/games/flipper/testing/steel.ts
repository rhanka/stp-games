/** The colour of the ball on the screen, as the shader of steel3d.ts computes it, from the same numbers: change both. */
import type { Color } from '../../../gl/types';
import { contrast } from '../../../gl/color';
import { develop, type Mood, shade, unit } from '../../../gl3d/moods';
import { SURFACES } from '../../../gl3d/materials';
import type { Vec3 } from '../../../gl3d/types';
import { hex } from '../kit';
import { FLOORS, STEEL as S } from '../steel3d';

const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Of what is seen of a ball, the share that is brighter or darker than what it lies on: 1.8 to 1 at least. */
export function seenOn(mood: Mood, table: string, floor: string, place: BallPlace = {}): number {
  const under = shade(mood, [0, 1, 0], hex(floor), { lit: place.lit ?? 1, air: place.air ?? 1, material: 'satin' });
  let [seen, all] = [0, 0];
  for (let x = -0.95; x < 1; x += 0.1) for (let y = -0.95; y < 1; y += 0.1) {
    const z = Math.sqrt(1 - x * x - y * y);
    if (!(z > 0)) continue;
    all++;
    if (contrast(steel(mood, table, [x, y * EYE[2] + z * EYE[1], z * EYE[2] - y * EYE[1]], place), under) > 1.8) seen++;
  }
  return seen / all;
}
/** In the open, then under a roof. */
export const PLACES: Readonly<Record<string, BallPlace & { least: number }>> = {
  open: { least: 0.33 }, roof: { lit: 0, air: 0.5, roof: 1, least: 0.1 },
};

/** The eye of the player, 46 degrees over the horizon. */
export const EYE: Vec3 = [0, 0.7193, 0.6947];

export interface BallPlace {
  /** Where it is on the table, from the middle. */
  at?: readonly [number, number];
  /** Share of the main light, share of the light around, and how much a roof is over it, from 0 to 1. */
  lit?: number;
  air?: number;
  roof?: number;
}
export function steel(mood: Mood, table: string, normal: Vec3, { at = [0, 0], lit = 1, air = 1, roof = 0 }: BallPlace = {}): Color {
  const n = unit(normal);
  const v = unit(EYE);
  const r = [0, 1, 2].map((i) => 2 * dot(n, v) * n[i] - v[i]) as unknown as Vec3;
  const edge = 1 - Math.max(0, dot(n, v));
  const towards = unit(mood.key.direction);
  const half = Math.max(0, dot(n, unit([towards[0] + v[0], towards[1] + v[1], towards[2] + v[2]])));
  const { sharpness } = SURFACES.steel;
  const spot = dot(n, towards) > 0 ? half ** sharpness * (sharpness + 8) * 0.04 * (1 - mood.shadow * (1 - lit)) : 0;
  const light = [0, 1, 2].map((i) => mood.sky[i] * S.sky + mood.key.color[i] * S.key);
  const grey = 0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2];
  const rise = r[1] * S.up - r[2] * S.away - S.horizon + S.curve * r[0] * r[0] + S.wave * Math.sin(r[0] * S.waves) + S.ripple * Math.sin(r[0] * S.ripples);
  const above = smoothstep(-S.sharp, S.sharp, rise);
  const [gx, gz] = [[0, S.lampX, S.lampLong], [2, S.lampZ, S.lampWide]].map(([i, place, side], k) => Math.abs(at[k] + (r[i] / Math.max(r[1], 0.05)) * 9 - place) / side);
  const lamp = r[1] < 0.05 ? 0 : S.lamp * (1 - smoothstep(0.85, 1.1, Math.max(gx, gz)));
  const behind = Math.max(0, dot(n, unit(mood.rim.direction))) * (0.25 + 0.75 * edge * edge) * air;
  const over = (1 - S.roof * roof) ** 3;
  const mirror = S.back + (1 - S.back) * edge ** 5 * 0.9;
  return develop(mood, light.map((value, i) => {
    const far = grey + (value - grey) * S.tint;
    const low = S.near + S.low * Math.max(-rise, 0);
    let room = far * (low + (Math.max(1 - S.top * rise, 0) - low) * above);
    const ground = (FLOORS[table][i] / 31) ** 2 * (mood.bounce[i] + mood.key.color[i] * 0.5) * S.floor;
    room += (ground - room) * smoothstep(S.foot, S.full, -r[1]);
    room = Math.max((room + far * lamp) * over, far * S.open * above * (1 - smoothstep(0, S.slit, rise)));
    return S.back * mood.key.color[i] * spot + mirror * room * (0.35 + 0.65 * air) * 1.35 + 0.48 * mood.rim.color[i] * behind;
  }) as unknown as Parameters<typeof develop>[1]);
}
