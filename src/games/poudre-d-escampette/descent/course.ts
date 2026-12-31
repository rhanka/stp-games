import { chance } from '../../../core/random';
import { clamp, ease } from '../maths';
import { contactRadius, jumpZone, treeHeight, type Course, type Feature, type JumpPad, type SnowBand, type Surface } from './track';

export { contactRadius, treeHeight };
export type { Feature, JumpPad, Surface };

export const LENGTH = 1920, HALF_WIDTH = 23, STRIP = 32, POWDER_EDGE = 18;

export const SNOW_BANDS = [
  ['powder', 335, .75, 850, -.55],
  ['ice', 1010, .38, 1160, .65],
  ['crust', 1325, -.7, 1570, .8],
] as const;

const BAND_LIST: readonly SnowBand[] = SNOW_BANDS.map(([surface, start, entry, end, exit]) => ({ surface, start, entry, end, exit }));
const KINDS = ['roller', 'windlip', 'jump', 'cliff'] as const;
const JUMP_ROWS = [
  [0, 95, 0, 8.5, 16, 26, .95, 1.3, 0],
  [1, 235, 2.6, 6.5, 18, 42, 1.35, 1.6, 0],
  [2, 390, -1.5, 7.5, 22, 38, 1.65, 1.8, 1],
  [2, 565, 0, 8, 24, 44, 1.85, 2, 1],
  [3, 715, 4.5, 4.2, 18, 38, 2.35, 1.4, 1],
  [0, 865, 0, 8.5, 18, 30, 1.15, 1.4, 0],
  [1, 995, -2.8, 6.5, 18, 42, 1.4, 1.6, 0],
  [3, 1120, -4.5, 4.2, 18, 38, 2.25, 1.4, 1],
  [2, 1275, 0, 8, 24, 42, 1.75, 1.8, 1],
  [0, 1440, 0, 8.5, 18, 30, 1.15, 1.4, 0],
  [3, 1585, 4.5, 4.2, 18, 36, 2.2, 1.4, 1],
  [1, 1735, -2.2, 7, 18, 42, 1.45, 1.7, 1],
] as const;

const seenKind = [0, 0, 0, 0];
export const COMBE_JUMPS: readonly JumpPad[] = JUMP_ROWS.map(([k, s, xOffset, halfWidth, approach, landing, height, boost, flip]) => {
  const kind = KINDS[k];
  return { id: `combe-${kind}-${++seenKind[k]}`, kind, s, xOffset, halfWidth, approach, table: k === 2 ? 2 : 0, landing, height, boost, flipAllowed: !!flip };
});

export const LIPS = COMBE_JUMPS.map((pad) => pad.s);
export const centre = (s: number) => 10 * Math.sin(s / 130) + 4 * Math.sin(s / 48);

function transition(s: number, start: number) {
  const t = clamp((s - start) / 42, 0, 1);
  return 42 * t ** 3 * (1 - t / 2) + Math.max(0, s - start - 42);
}

export function snow(x: number, s: number): Surface {
  const across = x - centre(s);
  for (let i = SNOW_BANDS.length - 1; i >= 0; i--) {
    const [surface, start, entry, end, exit] = SNOW_BANDS[i];
    if (s > start + entry * across && s < end + exit * across) return surface;
  }
  return Math.abs(across) > POWDER_EDGE ? 'powder' : 'groomed';
}

const GRADES = [[330, -.17], [850, -.14], [1170, .24], [1600, .10], [LENGTH, .19]];

function padHeight(pad: JumpPad, across: number, s: number): number {
  const d = s - pad.s, back = pad.approach, fwd = pad.table + pad.landing;
  if (d < -back || d > fwd) return 0;
  const cross = ease(1 - (Math.abs(across - pad.xOffset) - pad.halfWidth) / (pad.kind === 'cliff' ? 2.5 : 4.5));
  if (!cross) return 0;
  if (pad.kind === 'roller') {
    const wave = Math.sin(Math.max(0, d <= 0 ? 1 + d / back : 1 - d / fwd) * Math.PI * .5);
    return pad.height * wave * wave * cross;
  }
  if (pad.kind === 'windlip') {
    const ld = d - clamp((across - pad.xOffset) / (pad.halfWidth + 2), -1, 1) * 1.4;
    if (ld < -back || ld > fwd) return 0;
    return pad.height * (ld <= 0 ? (1 + ld / back) ** 2.1 : (1 - ld / fwd) ** 3.2) * cross;
  }
  if (pad.kind === 'cliff') {
    if (d <= 0) return pad.height * (.25 + .75 * ease(1 + d / back)) * cross;
    if (d < 4.2) return pad.height * (1 - d / 4.2) ** 2 * cross;
    return -.35 * Math.sin(clamp(1 - (d - 4.2) / (fwd - 4.2), 0, 1) * Math.PI) * cross;
  }
  if (d <= 0) return pad.height * (1 + d / back) ** 2 * cross;
  if (d <= pad.table) return pad.height * (1 - .1 * d / Math.max(.1, pad.table)) * cross;
  return pad.height * .9 * (1 - (d - pad.table) / pad.landing) ** 2.6 * cross;
}

export function ground(x: number, s: number): number {
  let y = -.22 * s;
  for (const [start, g] of GRADES) y += g * transition(s, start);
  const across = x - centre(s);
  y += .0045 * across ** 2 + .49 * Math.sin(s / 14 + x / 8)
    + clamp((Math.abs(across) - 4) / 13, 0, 1) ** 2 * (.95 + .71 * Math.sin(s / 19 + across * .22))
    + .072 * Math.sin(x * 1.08 + s * .42) * Math.sin(s * .69);
  for (const pad of COMBE_JUMPS) y += padHeight(pad, across, s);
  return y;
}

export const grade = (x: number, s: number, span: number, across = false) =>
  (ground(x + (across ? span : 0), s + (across ? 0 : span)) - ground(x - (across ? span : 0), s - (across ? 0 : span))) / (2 * span);

const ZONES = COMBE_JUMPS.map(jumpZone);
const inJumpZone = (s: number, across: number, m = 0) =>
  ZONES.some((z) => s >= z.sMin - m && s <= z.sMax + m && across >= z.xMin - m && across <= z.xMax + m);
const clearCenter = (s: number, d: number) => COMBE_JUMPS.every((p) => Math.abs(s - p.s) > d);

const strips = Array.from({ length: Math.ceil(LENGTH / STRIP) + 8 }, (_, index) => {
  const k = index - 4, origin = k * STRIP, steep = origin >= 320 && origin < 1184;
  const features: Feature[] = [];
  const put = (kind: Feature['kind'], s: number, across: number, size: number, tone: number) => {
    features.push({ kind, s, x: centre(s) + across, size, tone });
  };
  for (const side of [-1, 1]) {
    const grove = origin + 5 + 18 * chance(k, side, 19);
    for (let i = 0; i < (steep ? 7 : 4); i++) {
      const s = clamp(grove + 19 * (chance(k, i, side * 11) - .5), origin, origin + STRIP - .01);
      const close = i < (steep ? 2 : 1) && clearCenter(s, 26) && s > 15 && s < LENGTH - 26;
      const w = close ? 6.2 + 2 * chance(k, i, side * 19) : 13.5 + 30 * chance(k, i, side * 31) ** 1.5;
      if (!inJumpZone(s, side * w, 2.2)) put('tree', s, side * w, .56 + .58 * chance(k, i, side * 27), chance(k, i, side * 25));
    }
  }
  if (origin >= 0 && origin < LENGTH - 20) {
    const side = k % 2 ? 1 : -1, s = origin + 15;
    if (!inJumpZone(s, side * 3.8, 1.5) && clearCenter(s, 18)) {
      put('pole', s, side * 3.8, 1, k % 2);
      if (steep && !inJumpZone(s + 13, -side * 4.1, 1.5) && clearCenter(s + 13, 18)) put('pole', s + 13, -side * 4.1, .9, 1 - k % 2);
      if (k % 3 === 1 && !inJumpZone(s + 7, -side * 9.5, 2.2)) put('rock', s + 7, -side * 9.5, .7 + chance(k, 2, 13) * .6, 0);
      if (k % 5 === 2 && !inJumpZone(s, -5.5, 2) && !inJumpZone(s, 5.5, 2)) for (const u of [-5.5, 5.5]) put('gate', s, u, 1, Number(u > 0));
    }
    if (k % 4 === 2 && clearCenter(origin + 16, 30) && [1, 9, 17, 25].every((o) => !inJumpZone(origin + o, side * 7.2, 4))) {
      for (let o = 1; o <= 25; o += 8) put('fence', origin + o, side * 7.2, 1, Number(o < 25));
    }
  }
  for (const pad of COMBE_JUMPS) {
    if (pad.s < origin || pad.s >= origin + STRIP) continue;
    const cliff = pad.kind === 'cliff';
    if (cliff) put('cliff', pad.s + 1.8, pad.xOffset, pad.halfWidth, pad.height);
    for (const side of [-1, 1]) put('gate', pad.s - (cliff ? 2 : 0), pad.xOffset + side * (pad.halfWidth + (cliff ? 1.4 : .9)), 1, 2);
  }
  return features;
});

export const featuresAt = (strip: number): readonly Feature[] => strips[strip + 4] ?? [];
export const treesAt = (strip: number): readonly Feature[] => featuresAt(strip).filter((f) => f.kind === 'tree');

export const COMBE_COURSE: Course = {
  kind: 'combe', length: LENGTH, halfWidth: HALF_WIDTH, strip: STRIP, powderEdge: POWDER_EDGE,
  snowBands: BAND_LIST, jumps: COMBE_JUMPS, centre, ground, grade, snow, featuresAt,
};
