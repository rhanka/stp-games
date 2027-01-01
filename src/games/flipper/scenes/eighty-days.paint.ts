/**
 * What is painted flat on the third table: the lining of the trunk with the map of the world, the passport, what the stamps print, the digits of the
 * calendar. Both views draw it from here, one with the painter of the floor in 3D, the other with that of src/games/flipper/flat.ts.
 */
import { triangulate } from '../../../gl3d/faces';
import type { Color } from '../../../gl/types';
import { arcOf, blend, hex, lerp, type Painter, times, TURN } from '../kit';
import { smooth } from '../motion';
import type { Place } from '../tables/types';

const WINE = hex('6b1e2c');
const SEA = hex('1d6673');
/** For the two views too. */
export const [
  IVORY, RED, INK, BRASS, GLOW, SNOW, LEATHER, STRAP, IRON, NAVY, PLANK, FLIP, CREAM, GOLD,
  SLATE, BLUEGREY, TAN, OCHRE, SAND_C, DARK, WOOD_D, FLOOR_C, HIDE_C, HOT_C, HOLE_C,
  DEEP, AMBER, RUST, CRIMSON, BARK, LEAF, ROSE, OAK, SEA_M, PALE,
] = [
  'f3e6c8', 'b3261e', '23161a', 'dba94e', 'ffd27a', 'f4f8fc', '7a4a2c', '5b2c1a', '2f4a45', '1f3b5c', '7c6e68', '2f6a5c', 'f6ecd9', 'e0b86a',
  '4a4f5c', '77879a', 'c08a5a', 'a5672f', 'd9bd86', '23282c', '5f4634', '7a2430', '8d8378', 'ff5a3a', '180d10',
  '1f7f8c', 'd8a23a', 'c8452f', 'a8322a', '3a1c14', '4f8a34', 'cf6f52', '8a6a45', '5f7f86', 'ffe6a8',
].map(hex);
export const INKS = [RED, hex('27548a'), hex('2f7a45')];
export const LANDSCAPES = [hex('6d9a55'), AMBER, DEEP, SNOW, hex('6d9a55')];

/** Seen from above the pole: a journey to the east goes round it, as the hand of a clock that would win a day. */
export const MAP: Place = [-0.4, 10.05];
export const [WIDE, RIM] = [2.92, 3.42];
export const onMap = (lon: number, lat: number): Place => {
  const [a, d] = [(lon * TURN) / 360, (WIDE * (90 - lat)) / 127];
  return [MAP[0] + Math.sin(a) * d, MAP[1] + Math.cos(a) * d];
};
/** Longitude and latitude: London, the canal of Egypt, Bombay, Calcutta, Singapore, Hong Kong, Yokohama, San Francisco, New York. */
const CITIES: readonly Place[] = [[0, 51.5], [32, 30], [73, 19], [88, 22], [104, 2], [114, 22], [140, 35], [238, 38], [264, 41], [286, 41], [340, 50], [360, 51.5]];
export const onRoute = (lon: number): Place => {
  const i = Math.max(0, CITIES.findIndex(([to], k) => k > 0 && to >= lon) - 1);
  const [[a, from], [b, to]] = [CITIES[i], CITIES[i + 1]];
  return onMap(lon, lerp(from, to, smooth((lon - a) / (b - a))));
};
/** One dot for each day. */
export const DAYS = times(80, (i) => onRoute((i * 360) / 79));

/** Printed by docs/design/pinball/coasts.mjs, where the places can be read: the colour, the first place, then one letter for each step. */
export const COASTS = [
  ['e3b45c', -8, 38, 'ORRONQUTUMTRKPQQIJKRZTUM]P_S^LmLBLLKPTFMLHLNOLMQKNQONIIMPKMMLQQIIYILNKLVDSPMSMKLKNJWPRKPOPVPMQHKJSQLNNLRIL'],
  ['cf7a45', -6, 36, 'WPPMSNUOUESOIHOILILLJNLXPSMUHPKPMSSW'],
  ['7fa264', -168, 66, 'URdMYPQPTMHKVKQTYJJNPMGHOLNQHNOLRMQQNLTKLPETFXIYFPKMMR'],
  ['c9857c', -78, 8, 'RQZJWKMKGEFOPWLQMT'],
  ['f2efe2', -44, 60, 'CW`SWMMKGL'],
  ['d8a3a0', 114, -22, 'WTUMORQKSKMKIODO'],
  ['b5473a', -2, 54, 'ORQKKN'],
  ['b5473a', 140, 40, 'PRQNMKLNLN'],
  ['cf7a45', 44, -20, 'RSNI'],
] as const;
/** The countries, cut into triangles for any brush. */
const LANDS = COASTS.map(([color, lon, lat, steps]) => {
  let [x, z] = [lon as number, lat as number];
  const coast = [onMap(x, z)];
  for (let i = 0; i < steps.length; i += 2) coast.push(onMap(x += 2 * steps.charCodeAt(i) - 158, z += 2 * steps.charCodeAt(i + 1) - 158));
  return { color: hex(color), coast, faces: triangulate(coast).map((corners) => corners.map((i) => coast[i])) };
});

/** A place after a turn: from (x, z), `a` along and `b` down. */
const turned = (x: number, z: number, turn: number, a: number, b: number): Place => [x + a * Math.cos(turn) + b * Math.sin(turn), z - a * Math.sin(turn) + b * Math.cos(turn)];
/** Where each stamp prints, in shares of the open passport, and its turn. */
const PRINTS = [[0.62, 0.29, 0.25], [0.87, 0.44, -0.3], [0.68, 0.73, 0.12]] as const;
/** The passport is 3 wide and 1.95 high. */
const onPages = (u: number, v: number) => turned(-0.4, 16.35, 0.07, (u - 0.5) * 3, (v - 0.5) * 1.95);
export const printAt = (n: number) => onPages(PRINTS[n][0], PRINTS[n][1]);

/** The lining of the trunk, the map seen from above the pole with its eighty days, the passport. */
export function lining(p: Painter) {
  const fine = p.cut < 2;
  // One object for each colour: another one would begin another layer.
  const [light, pale] = [blend(WINE, RUST, 0.24), blend(SEA, hex('8fd0cc'), 0.36)];
  p.fill([...arcOf([0, 5], 5, 180, 0, fine ? 44 : 22), [5, 21.4], [-5, 21.4]], WINE, [0, 8]);
  // A cloth woven with small diamonds.
  if (fine) for (let i = 0; i < 434; i++) {
    const j = Math.floor(i / 14);
    const [x, z] = [-4.9 + (i % 14) * 0.75 + (j % 2) * 0.38, 0.4 + j * 0.7];
    if (Math.abs(x) > 4.7 || (z < 5 && Math.hypot(x, z - 5) > 4.75) || Math.hypot(x - MAP[0], z - MAP[1]) < RIM + 0.2) continue;
    p.fill([[x, z - 0.2], [x + 0.11, z], [x, z + 0.2], [x - 0.11, z]], light);
  }
  p.path([...arcOf([0, 5], 4.72, 180, 0, fine ? 40 : 20), [4.72, 21.2], [-4.72, 21.2]], 0.05, BRASS, true);
  // The dial: a ring of days around the seas.
  const steps = fine ? 60 : 30;
  const ring = (radius: number, wide: number, color: Color) => p.path(arcOf(MAP, radius, 0, 360 - 360 / steps, steps - 1), wide, color, true);
  p.rise(2);
  ring((RIM + WIDE) / 2, RIM - WIDE + 0.06, IVORY);
  p.rise(2);
  for (let i = 0; i < 80; i += fine ? 1 : 2) {
    const [s, c] = [Math.sin((i * TURN) / 80), Math.cos((i * TURN) / 80)];
    const [from, to] = [RIM - (i % 10 ? 0.2 : 0.36), RIM - 0.06];
    p.line(MAP[0] + s * from, MAP[1] + c * from, MAP[0] + s * to, MAP[1] + c * to, i % 10 ? 0.035 : 0.085, i % 10 ? INK : RED);
  }
  p.circle(...MAP, WIDE + 0.02, SEA, 60);
  ring(RIM + 0.11, 0.12, BARK);
  ring(RIM + 0.03, 0.08, BRASS);
  ring(WIDE + 0.03, 0.07, BRASS);
  // Around the coasts, the water is lighter, as on old maps.
  if (fine) for (const { coast } of LANDS) p.path(coast, 0.17, pale, true);
  for (const lat of [66, 23, 0]) p.path(times(steps, (i) => onMap((i * 360) / steps, lat)), 0.02, pale, true);
  for (let lon = 0; lon < 360; lon += 30) p.line(...onMap(lon, 80), ...onMap(lon, -36), 0.02, pale);
  for (const { color, faces } of LANDS) for (const face of faces) p.fill(face, color);
  DAYS.forEach(([a, b], i) => (fine || i % 2 === 0) && p.circle(a, b, 0.05, BARK, 8));

  // The passport, its two pages and what is written there.
  const sheet = (from: number, to: number, out: number, color: Color) => p.fill([onPages(from, -out), onPages(to, -out), onPages(to, 1 + out), onPages(from, 1 + out)], color);
  sheet(-0.025, 1.02, 0.04, DARK);
  p.rise(3);
  sheet(0, 0.5, 0, PALE);
  sheet(0.5, 1, 0, IVORY);
  p.line(...onPages(0.5, 0), ...onPages(0.5, 1), 0.05, BRASS);
  for (let i = 0; i < 5; i++) p.line(...onPages(0.07, 0.3 + i * 0.13), ...onPages(i === 4 ? 0.27 : 0.43, 0.3 + i * 0.13), 0.03, BRASS);
  p.circle(...onPages(0.12, 0.15), 0.12, RED, 14);
  p.line(...onPages(0.2, 0.15), ...onPages(0.42, 0.15), 0.06, INK);
}

/** The picture of each stamp: a sail, a temple, a palm. */
export function seal(p: Painter, n: number, at: (x: number, z: number) => Place = (x, z) => [x, z], color = INKS[n]) {
  const fill = (...corners: number[]) => p.fill(times(corners.length / 2, (i) => at(corners[2 * i], corners[2 * i + 1])), color);
  if (n === 0) {
    fill(-0.2, 0.05, 0.2, 0.05, 0.14, 0.15, -0.14, 0.15);
    fill(-0.02, 0.02, -0.02, -0.17, 0.15, 0.02);
    fill(-0.05, 0.02, -0.05, -0.12, -0.16, 0.02);
  } else if (n === 1) {
    fill(-0.2, 0.15, 0.2, 0.15, 0.2, 0.09, -0.2, 0.09);
    for (const x of [-0.14, -0.047, 0.047, 0.14]) fill(x - 0.022, 0.09, x + 0.022, 0.09, x + 0.022, -0.05, x - 0.022, -0.05);
    fill(-0.22, -0.05, 0.22, -0.05, 0, -0.18);
  } else {
    fill(-0.03, 0.16, 0.03, 0.16, 0.02, -0.04, -0.02, -0.04);
    for (const a of [-0.2, 0.7, 1.57, 2.44, 3.34]) fill(0, -0.03, Math.cos(a) * 0.13 - 0.02, -0.09 - Math.sin(a) * 0.12, Math.cos(a) * 0.2, -0.03 - Math.sin(a) * 0.12);
  }
}
/** The same picture, printed on the passport. */
export function print(p: Painter, n: number) {
  const [[x, z], [,, turn]] = [printAt(n), PRINTS[n]];
  const at = (a: number, b: number) => turned(x, z, turn, a, b);
  for (const [radius, wide] of [[0.31, 0.045], [0.25, 0.018]]) p.path(arcOf([x, z], radius, 0, 342, 19), wide, INKS[n], true);
  seal(p, n, at);
}

/** Digits on a grid: one letter for each place of the line, by rows of four, eight rows. */
const DIGITS = ['14@HMJC61', '42N', '8127?LO', '417>=CKMH', 'N2DG', '30<>CKMH', '29DMNKC>@', '03M', '=8416;=@HMKC=', 'LF;214<A?'] as const;
/** The two leaves of the calendar, around a place. */
export function date(p: Painter, day: number, [x, z]: Place = [0, 0]) {
  [Math.floor(day / 10), day % 10].forEach((n, side) => {
    const line = times(DIGITS[n].length, (i): Place => {
      const at = DIGITS[n].charCodeAt(i) - 48;
      return [x + (side ? 0.31 : -0.31) + (at % 4) * 0.12 - 0.18, z + (at >> 2) * 0.083 - 0.29];
    });
    p.path(line, 0.085, CREAM);
    for (const place of line) p.circle(...place, 0.042, CREAM, 8);
  });
}
