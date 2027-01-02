/**
 * The colour of the ball on the screen, as steel3d.ts and the shader around it compute it: its own numbers come from `STEEL`, the formulas are
 * written twice. Left out: the vignette, the grit, the sun in the haze, the pool of light, and what the map of the heights really holds: a roof is one share.
 */
import type { Color } from '../../../gl/types';
import { contrast } from '../../../gl/color';
import { eyeOf } from '../../../gl3d/renderer';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { develop, misty, type Mood, shade, toLinear, unit } from '../../../gl3d/moods';
import { SURFACES } from '../../../gl3d/materials';
import type { Vec3 } from '../../../gl3d/types';
import { hex } from '../kit';
import { BALL as RADIUS } from '../physics';
import type { View3D } from '../view3d';
import type { Scenery } from '../scenes/types';
import { BALL, steelSeed, STEEL as S } from '../steel3d';

const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Of what is seen of a ball, the share that is brighter or darker than what it lies on: 1.8 to 1 at least. */
export function seenOn(mood: Mood, table: string, floor: string, place: BallPlace = {}): number {
  const { eye = EYE, away = 0, plain, back } = place;
  if (plain && !back) throw new Error('the plain steel needs the axis of the camera');
  const mist = mistOf(mood, away);
  const under = plain ? hex(floor) : shade(mood, [0, 1, 0], hex(floor), { view: eye, lit: place.lit ?? 1, air: place.air ?? 1, material: 'satin', mist });
  const thick = plain && place.veil ? Math.min(1, Math.max(0, ((place.deep ?? 0) - place.veil.near) / (place.veil.far - place.veil.near))) : 0;
  const veiled = (color: Color) => color.map((value, i) => (i < 3 && place.veil ? value + (place.veil.color[i] - value) * thick : value)) as unknown as Color;
  // The disc of the ball as this eye sees it: to the right, up, then to the eye.
  const v = unit(eye);
  const right = unit([v[2], 0, -v[0]]);
  const up: Vec3 = [v[1] * right[2] - v[2] * right[1], v[2] * right[0] - v[0] * right[2], v[0] * right[1] - v[1] * right[0]];
  let [seen, all] = [0, 0];
  for (let x = -0.95; x < 1; x += 0.1) for (let y = -0.95; y < 1; y += 0.1) {
    const z = Math.sqrt(1 - x * x - y * y);
    if (!(z > 0)) continue;
    all++;
    const normal = [0, 1, 2].map((i) => x * right[i] + y * up[i] + z * v[i]) as unknown as Vec3;
    if (contrast(veiled(plain ? plainSteel(normal, back!) : steel(mood, table, normal, place)), veiled(under)) > 1.8) seen++;
  }
  return seen / all;
}
/** In the open, then under a roof. */
export const PLACES: Readonly<Record<string, BallPlace & { least: number }>> = {
  open: { least: 0.33 }, roof: { lit: 0, air: 0.5, roof: 1, least: 0.1 }, plain: { plain: true, least: 0.33 },
};
const mistOf = ({ haze }: Mood, away: number) => (haze ? Math.min(1 - Math.exp(-Math.max(away - haze.start, 0) * haze.density), haze.most) : 0);

/** What a ball rolls on, on each table. */
export const UNDER = {
  'odyssee': { clay: 'ab582a', glaze: '1f1714', cloth: 'eed9b0', wine: '7e1c2c', sea: '123f66', wave: '1f6b98' },
  'neuf-mondes': { ice: 'cfe0e8', thin: 'b3cedb', water: '97bccd', wood: '2f5a74', snow: 'eef4f6', dark: '14202e', gold: 'd3a94a', leaf: '2f7a62' },
  'tour-du-monde': { lining: '6b1e2c', sea: '1d6673', land: 'e3b45c', page: 'f3e6c8' },
  'vingt-mille-lieues': { lagoon: '2a9296', slope: '14697f', deep: '0a2a50' },
  'ile-au-tresor': { land: 'e6c98f', wash: '86b0a3', sea: '74aaa4' },
  'mille-et-une-nuits': { indigo: '123a5c', turquoise: '1f7f86', lapis: '1b5073', gold: 'e0b04a', pearl: 'e9dcc3', walnut: '3a2430', straw: 'c79c56' },
  'livre-de-la-jungle': { earth: '8a6a44', dark: '6d5031', moss: '3c5b2b', leaf: '4a6a34', river: '48847c', stone: '8f8f7a', bamboo: 'a08a4a', teak: '5a3a22' },
  'hansel-et-gretel': { floor: '214c49', dark: '173836', moss: '2c6053', earth: '7d6040', path: '8a6748', stream: '2b6b7d', ginger: 'b05439', iron: '3e4a52', night: '162226' },
  'belle-au-bois-dormant': { floor: '273e49', dark: '1b2d36', slate: '3d5b68', flagstone: '6c7e84', stone: '8c8279', briar: '26463c', leaf: '386552', rose: '99455b', runner: '4f3a46', night: '152028' },
  'magicien-d-oz': { slate: '4d514e', greyLight: '62655e', greyDark: '555a53', blue: '29475f', blueLight: '355f7a', blueDark: '30556e', emerald: '254d40', greenLight: '346855', greenDark: '2b594a', ink: '252e39', wheat: 'c8ab6c' },
  'jack-et-le-haricot': { floor: '264a41', hedge: '377052', wood: 'a5613f', ink: '172e2d' },
  momotaro: { floor: '234666', deep: '254e66', water: '32647b', current: '729394', bank: '395a50', wood: '774631' },
  'thesee-et-le-minotaure': { floor: 'cfa66c', slab: 'b98a52', line: 'a1713f', pale: 'e6c891', clay: 'a9502c', sea: '2b8f9b', foam: 'e9f2ec' },
} as const;

/** The screens: a phone, a tall one that leaves the table clear, a wide one. */
const SCREENS = { phone: [360, 592, false], tall: [360, 900, true], wide: [1280, 800, true] } as const;
/** A ball near the flippers, in the middle, at the far end, each on the left, in the middle and on the right: as the real camera of each screen sees it. */
export function seats(view: Pick<View3D, 'render'>) {
  return Object.entries(SCREENS).flatMap(([screen, [width, height, clear]]) => {
    const scene = new RecordingRenderer3D({ width, height });
    Object.assign(scene.free, { x: 0, y: 0, width, height, clear });
    scene.record({ render3d: (r) => view.render(r, null) });
    const [first] = scene.camera!.views;
    const [x, y, z] = eyeOf(new Float64Array(4), first);
    const back: Vec3 = [first.view[2], first.view[6], first.view[10]];
    return Object.entries({ near: 17, middle: 11, far: 3 }).flatMap(([where, along]) => [-4, 0, 4].map((across) => {
      const way: Vec3 = [x - across, y - RADIUS, z - along];
      return { name: `${screen} ${where} ${across}`, eye: unit(way), away: Math.hypot(...way), at: [across, along] as const, back, deep: -dot(back, [across, RADIUS, along]) - first.view[14] };
    }));
  });
}
/** Where the ball is lost on a floor: nowhere, for a table that is right. */
export const lostOn = (mood: Mood, table: string, floors: Readonly<Record<string, string>>, from: ReturnType<typeof seats>, veil?: BallPlace['veil'], floorRGB?: Scenery['floorRGB']) =>
  from.flatMap(({ name, ...seat }) => Object.entries(floors).flatMap(([what, floor]) => Object.entries(PLACES).flatMap(([where, { least, ...place }]) => {
    const share = seenOn(mood, table, floor, { ...seat, ...place, veil, floorRGB });
    return share > least ? [] : [`${what}, ${where}, ${name}: ${share.toFixed(2)}`];
  })));

/** The eye of the player, 46 degrees over the horizon. */
export const EYE: Vec3 = [0, 0.7193, 0.6947];

export interface BallPlace {
  floorRGB?: Scenery['floorRGB'];
  /** Where it is on the table, from the middle. */
  at?: readonly [number, number];
  /** Share of the main light, share of the light around, and how much a roof is over it, from 0 to 1. */
  lit?: number;
  air?: number;
  roof?: number;
  /** Direction to the eye, and how far it is. */
  eye?: Vec3;
  away?: number;
  /** The simplest drawing, without lights. Its mirror takes the axis of the camera for every ball, `vBack` in the shader. */
  plain?: boolean;
  /** Behind the target of the camera, along its axis; and the veil that the simplest drawing has there in the evening. */
  deep?: number;
  veil?: { near: number; far: number; color: Color };
  back?: Vec3;
}
const riseOf = (r: Vec3, horizon: number) => r[1] * S.up - r[2] * S.away - horizon + S.curve * r[0] * r[0] + S.wave * Math.sin(r[0] * S.waves) + S.ripple * Math.sin(r[0] * S.ripples);
const lampOf = (r: Vec3, at: readonly [number, number]) => {
  const [gx, gz] = [[0, S.lampX, S.lampLong], [2, S.lampZ, S.lampWide]].map(([i, place, side], k) => Math.abs(at[k] + (r[i] / Math.max(r[1], 0.05)) * 9 - place) / side);
  return r[1] < 0.05 ? 0 : 1 - smoothstep(0.85, 1.1, Math.max(gx, gz));
};
const BASE = hex(BALL);
export function plainSteel(normal: Vec3, back: Vec3): Color {
  const [n, v] = [unit(normal), unit(back)];
  const r = [0, 1, 2].map((i) => 2 * dot(n, v) * n[i] - v[i]) as unknown as Vec3;
  const rise = riseOf(r, S.plainHorizon);
  const low = S.plainNear + S.plainLow * Math.max(-rise, 0);
  const shine = low + (S.plainFar - S.plainTop * rise - low) * smoothstep(-S.sharp, S.sharp, rise);
  const [red, green, blue] = BASE.map((value) => Math.min(1, Math.max(0, value * shine + lampOf(r, [0, 0]))));
  return [red, green, blue, 1];
}
export function steel(mood: Mood, table: string, normal: Vec3, { at = [0, 0], lit = 1, air = 1, roof = 0, eye = EYE, away = 0, floorRGB }: BallPlace = {}): Color {
  const seed = steelSeed(table, floorRGB);
  const floor = [(seed >> 10) & 31, (seed >> 5) & 31, seed & 31];
  const n = unit(normal);
  const v = unit(eye);
  const r = [0, 1, 2].map((i) => 2 * dot(n, v) * n[i] - v[i]) as unknown as Vec3;
  const edge = 1 - Math.max(0, dot(n, v));
  const towards = unit(mood.key.direction);
  const half = Math.max(0, dot(n, unit([towards[0] + v[0], towards[1] + v[1], towards[2] + v[2]])));
  const { sharpness } = SURFACES.steel;
  const spot = dot(n, towards) > 0 ? half ** sharpness * (sharpness + 8) * 0.04 * (1 - mood.shadow * (1 - lit)) : 0;
  const light = [0, 1, 2].map((i) => mood.sky[i] * S.sky + mood.key.color[i] * S.key);
  const grey = 0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2];
  const rise = riseOf(r, S.horizon);
  const above = smoothstep(-S.sharp, S.sharp, rise);
  const lamp = S.lamp * lampOf(r, at);
  const behind = Math.max(0, dot(n, unit(mood.rim.direction))) * (0.25 + 0.75 * edge * edge) * air;
  const over = (1 - S.roof * roof) ** 3;
  const mirror = S.back + (1 - S.back) * edge ** 5 * 0.9;
  return develop(mood, misty(mood, light.map((value, i) => {
    const far = grey + (value - grey) * S.tint;
    const low = S.near + S.low * Math.max(-rise, 0);
    let room = far * (low + (Math.max(1 - S.top * rise, 0) - low) * above);
    const ground = (floor[i] / 31) ** 2 * (mood.bounce[i] + mood.key.color[i] * 0.5) * S.floor;
    room += (ground - room) * smoothstep(S.foot, S.full, -r[1]);
    room = Math.max((room + far * lamp) * over, far * S.open * above * (1 - smoothstep(0, S.slit, rise)));
    return S.back * mood.key.color[i] * spot + mirror * room * (0.35 + 0.65 * air) * 1.35 + (toLinear(BASE[i]) * 0.7 + 0.12) * mood.rim.color[i] * behind;
  }), mistOf(mood, away)));
}
