import { chance } from '../../../core/random';
import { clamp } from '../maths';
import { contactRadius, jumpZone, treeHeight, type Course, type Feature, type JumpPad, type SnowBand, type Surface } from './track';

export { contactRadius, treeHeight };
export type { Feature, JumpPad, Surface };

export const LENGTH = 1920;
export const HALF_WIDTH = 23;
export const STRIP = 32;
export const POWDER_EDGE = 18;

export const SNOW_BANDS = [
  ['powder', 335, .75, 850, -.55],
  ['ice', 1010, .38, 1160, .65],
  ['crust', 1325, -.7, 1570, .8],
] as const;

const BAND_LIST: readonly SnowBand[] = SNOW_BANDS.map(([surface, start, entry, end, exit]) => ({ surface, start, entry, end, exit }));

/**
 * Twelve natural alpine features spaced ~135–175 m apart (~6 to 9 s at speed).
 * First small roller at s = 95 m is reached within ~6.5 s of start.
 * Cliffs sit to one side with a clear bypass line on the opposite side.
 */
export const COMBE_JUMPS: readonly JumpPad[] = [
  { id: 'combe-roller-1', kind: 'roller', s: 95, xOffset: 0, halfWidth: 8.5, approach: 16, table: 0, landing: 26, height: 0.95, boost: 1.3, flipAllowed: false },
  { id: 'combe-windlip-1', kind: 'windlip', s: 235, xOffset: 2.6, halfWidth: 6.5, approach: 18, table: 0, landing: 32, height: 1.35, boost: 1.6, flipAllowed: false },
  { id: 'combe-jump-1', kind: 'jump', s: 390, xOffset: -1.5, halfWidth: 7.5, approach: 22, table: 2, landing: 38, height: 1.65, boost: 1.8, flipAllowed: true },
  { id: 'combe-jump-2', kind: 'jump', s: 565, xOffset: 0, halfWidth: 8.0, approach: 24, table: 2, landing: 44, height: 1.85, boost: 2.0, flipAllowed: true },
  { id: 'combe-cliff-1', kind: 'cliff', s: 715, xOffset: 4.5, halfWidth: 4.2, approach: 18, table: 0, landing: 38, height: 2.35, boost: 1.4, flipAllowed: true },
  { id: 'combe-roller-2', kind: 'roller', s: 865, xOffset: 0, halfWidth: 8.5, approach: 18, table: 0, landing: 30, height: 1.15, boost: 1.4, flipAllowed: false },
  { id: 'combe-windlip-2', kind: 'windlip', s: 995, xOffset: -2.8, halfWidth: 6.5, approach: 18, table: 0, landing: 32, height: 1.4, boost: 1.6, flipAllowed: false },
  { id: 'combe-cliff-2', kind: 'cliff', s: 1120, xOffset: -4.5, halfWidth: 4.2, approach: 18, table: 0, landing: 38, height: 2.25, boost: 1.4, flipAllowed: true },
  { id: 'combe-jump-3', kind: 'jump', s: 1275, xOffset: 0, halfWidth: 8.0, approach: 24, table: 2, landing: 42, height: 1.75, boost: 1.8, flipAllowed: true },
  { id: 'combe-roller-3', kind: 'roller', s: 1440, xOffset: 0, halfWidth: 8.5, approach: 18, table: 0, landing: 30, height: 1.15, boost: 1.4, flipAllowed: false },
  { id: 'combe-cliff-3', kind: 'cliff', s: 1585, xOffset: 4.5, halfWidth: 4.2, approach: 18, table: 0, landing: 36, height: 2.2, boost: 1.4, flipAllowed: true },
  { id: 'combe-windlip-3', kind: 'windlip', s: 1735, xOffset: -2.2, halfWidth: 7.0, approach: 18, table: 0, landing: 34, height: 1.45, boost: 1.7, flipAllowed: true },
];

export const LIPS = COMBE_JUMPS.map((pad) => pad.s);

export function centre(s: number): number {
  return 10 * Math.sin(s / 130) + 4 * Math.sin(s / 48);
}

// Integral of a smooth step. The grade changes over 42 metres.
function transition(s: number, start: number): number {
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
  const d = s - pad.s;
  const spanBack = pad.approach;
  const spanForward = pad.table + pad.landing;
  if (d < -spanBack || d > spanForward) return 0;
  const lateral = Math.abs(across - pad.xOffset);
  const fullWidth = pad.halfWidth + (pad.kind === 'cliff' ? 2.5 : 4.5);
  if (lateral >= fullWidth) return 0;
  const edgeT = lateral <= pad.halfWidth ? 1 : clamp(1 - (lateral - pad.halfWidth) / (fullWidth - pad.halfWidth), 0, 1);
  const cross = edgeT * edgeT * (3 - 2 * edgeT);

  if (pad.kind === 'roller') {
    const u = d <= 0 ? 1 + d / spanBack : 1 - d / spanForward;
    const wave = Math.sin(Math.max(0, u) * Math.PI * 0.5);
    return pad.height * wave * wave * cross;
  }
  if (pad.kind === 'windlip') {
    // Wind-carved ridge: sweeps up smoothly and drops sharply into a sloped leeward landing.
    const skew = clamp((across - pad.xOffset) / (pad.halfWidth + 2), -1, 1);
    const localD = d - skew * 1.4;
    if (localD < -spanBack || localD > spanForward) return 0;
    const profile = localD <= 0
      ? (1 + localD / spanBack) ** 2.1
      : (1 - localD / spanForward) ** 3.2;
    return pad.height * profile * cross;
  }
  if (pad.kind === 'cliff') {
    // Elevated rocky shelf ending abruptly at s = pad.s, then steep powder landing chute below.
    if (d <= 0) {
      const ramp = clamp(1 + d / spanBack, 0, 1);
      return pad.height * (0.25 + 0.75 * ramp * ramp * (3 - 2 * ramp)) * cross;
    }
    if (d < 4.2) {
      const drop = 1 - d / 4.2;
      return pad.height * drop * drop * cross;
    }
    // Gentle powder transition apron below the rock drop
    const chute = clamp(1 - (d - 4.2) / (spanForward - 4.2), 0, 1);
    return -0.35 * Math.sin(chute * Math.PI) * cross;
  }
  // Natural alpine jump
  if (d <= 0) {
    const t = 1 + d / spanBack;
    return pad.height * t * t * cross;
  }
  if (d <= pad.table) {
    return pad.height * (1 - 0.1 * (d / Math.max(0.1, pad.table))) * cross;
  }
  const t = 1 - (d - pad.table) / pad.landing;
  return pad.height * 0.9 * t ** 2.6 * cross;
}

export function ground(x: number, s: number): number {
  let y = -0.22 * s;
  for (const [start, g] of GRADES) y += g * transition(s, start);
  const across = x - centre(s);
  y += 0.0045 * across ** 2 + 0.49 * Math.sin(s / 14 + x / 8)
    + clamp((Math.abs(across) - 4) / 13, 0, 1) ** 2 * (0.95 + 0.71 * Math.sin(s / 19 + across * .22))
    + 0.072 * Math.sin(x * 1.08 + s * 0.42) * Math.sin(s * 0.69);
  for (const pad of COMBE_JUMPS) y += padHeight(pad, across, s);
  return y;
}

/** Slope along a centred sample, in metres of rise per metre across or downhill. */
export function grade(x: number, s: number, span: number, across = false) {
  const dx = across ? span : 0, ds = across ? 0 : span;
  return (ground(x + dx, s + ds) - ground(x - dx, s - ds)) / (2 * span);
}

const ZONES = COMBE_JUMPS.map(jumpZone);
const inJumpZone = (s: number, across: number, margin = 0) =>
  ZONES.some((z) => s >= z.sMin - margin && s <= z.sMax + margin && across >= z.xMin - margin && across <= z.xMax + margin);
const clearCenter = (s: number, distance: number) => COMBE_JUMPS.every((pad) => Math.abs(s - pad.s) > distance);

const strips = Array.from({ length: Math.ceil(LENGTH / STRIP) + 8 }, (_, index) => {
  const k = index - 4;
  const origin = k * STRIP;
  const steep = origin >= 320 && origin < 1184;
  const features: Feature[] = [];
  const put = (kind: Feature['kind'], s: number, across: number, size: number, tone: number) => {
    features.push({ kind, s, x: centre(s) + across, size, tone });
  };
  for (const side of [-1, 1]) {
    const grove = origin + 5 + 18 * chance(k, side, 19);
    for (let i = 0; i < (steep ? 7 : 4); i++) {
      const s = clamp(grove + 19 * (chance(k, i, side * 11) - .5), origin, origin + STRIP - .01);
      const close = i < (steep ? 2 : 1) && clearCenter(s, 26) && s > 15 && s < LENGTH - 26;
      const width = close ? 6.2 + 2 * chance(k, i, side * 19) : 13.5 + 30 * chance(k, i, side * 31) ** 1.5;
      if (inJumpZone(s, side * width, 2.2)) continue;
      put('tree', s, side * width, .56 + .58 * chance(k, i, side * 27), chance(k, i, side * 25));
    }
  }
  if (origin >= 0 && origin < LENGTH - 20) {
    const side = k % 2 ? 1 : -1;
    const s = origin + 15;
    if (!inJumpZone(s, side * 3.8, 1.5) && clearCenter(s, 18)) {
      put('pole', s, side * 3.8, 1, k % 2);
      if (steep && !inJumpZone(s + 13, -side * 4.1, 1.5) && clearCenter(s + 13, 18)) put('pole', s + 13, -side * 4.1, .9, 1 - k % 2);
      if (k % 3 === 1 && !inJumpZone(s + 7, -side * 9.5, 2.2)) put('rock', s + 7, -side * 9.5, .7 + chance(k, 2, 13) * .6, 0);
      if (k % 5 === 2 && !inJumpZone(s, -5.5, 2) && !inJumpZone(s, 5.5, 2)) {
        for (const across of [-5.5, 5.5]) put('gate', s, across, 1, Number(across > 0));
      }
    }
    if (k % 4 === 2 && clearCenter(origin + 16, 30) && [1, 9, 17, 25].every((o) => !inJumpZone(origin + o, side * 7.2, 4))) {
      for (let offset = 1; offset <= 25; offset += 8) put('fence', origin + offset, side * 7.2, 1, Number(offset < 25));
    }
  }
  for (const pad of COMBE_JUMPS) {
    if (pad.s < origin || pad.s >= origin + STRIP) continue;
    if (pad.kind === 'cliff') {
      // Sculpted granite cliff face marker (non-colliding terrain dress) + amber warning flags on edges.
      put('cliff', pad.s + 1.8, pad.xOffset, pad.halfWidth, pad.height);
      for (const side of [-1, 1]) put('gate', pad.s - 2, pad.xOffset + side * (pad.halfWidth + 1.4), 1, 2);
    } else {
      for (const side of [-1, 1]) put('gate', pad.s, pad.xOffset + side * (pad.halfWidth + 0.9), 1, 2);
    }
  }
  return features;
});

export const featuresAt = (strip: number): readonly Feature[] => strips[strip + 4] ?? [];
export const treesAt = (strip: number): readonly Feature[] => featuresAt(strip).filter((feature) => feature.kind === 'tree');

export const COMBE_COURSE: Course = {
  kind: 'combe',
  length: LENGTH,
  halfWidth: HALF_WIDTH,
  strip: STRIP,
  powderEdge: POWDER_EDGE,
  snowBands: BAND_LIST,
  jumps: COMBE_JUMPS,
  rails: [],
  centre,
  ground,
  grade,
  snow,
  featuresAt,
};
