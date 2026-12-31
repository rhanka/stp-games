import { chance } from '../../../core/random';
import { clamp } from '../maths';
import { jumpZone, type Course, type Feature, type JumpPad, type RailPad, type Surface } from './track';

export function railZone(rail: RailPad) {
  return {
    sMin: rail.sStart - 8,
    sMax: rail.sEnd + 10,
    xMin: rail.xOffset - rail.halfWidth - 2.0,
    xMax: rail.xOffset + rail.halfWidth + 2.0,
  };
}

export const PARK_LENGTH = 1380;
export const PARK_HALF_WIDTH = 22;
export const PARK_STRIP = 32;

export const HALF_PIPE = { sStart: 1150, sEnd: 1355, halfSpan: 9.5, wallHeight: 3.5 } as const;

/**
 * Paired snowpark modules: every zone offers EASY on the left (xOffset ~ -5.5) and HARD on the right (+5.5),
 * progressing through small/medium/large kickers (with table + falling landing), box, flat & kinked rails,
 * quarter pipe, and the floodlit half pipe at the end.
 */
export const PARK_JUMPS: readonly JumpPad[] = [
  // Zone 1 (s=90, first small jump within 7 s) — paired with Wide Box on right
  { id: 'park-kicker-s1', kind: 'kicker-s', s: 90, xOffset: -5.5, halfWidth: 3.4, approach: 14, table: 4, landing: 26, height: 1.05, boost: 1.4, flipAllowed: false, tier: 'easy' },
  // Zone 2 (s=235) — paired with Flat Rail on right
  { id: 'park-kicker-s2', kind: 'kicker-s', s: 235, xOffset: -5.5, halfWidth: 3.4, approach: 15, table: 4.5, landing: 28, height: 1.15, boost: 1.5, flipAllowed: false, tier: 'easy' },
  // Zone 3 (s=390) — Small Kicker (easy) beside Medium Kicker (hard)
  { id: 'park-kicker-s3', kind: 'kicker-s', s: 390, xOffset: -5.5, halfWidth: 3.4, approach: 15, table: 5, landing: 28, height: 1.2, boost: 1.5, flipAllowed: false, tier: 'easy' },
  { id: 'park-kicker-m1', kind: 'kicker-m', s: 390, xOffset: 5.5, halfWidth: 3.6, approach: 19, table: 7, landing: 34, height: 1.65, boost: 1.9, flipAllowed: true, tier: 'hard' },
  // Zone 5 (s=705) — Medium Kicker (easy) beside Large Kicker (hard)
  { id: 'park-kicker-m2', kind: 'kicker-m', s: 705, xOffset: -5.5, halfWidth: 3.6, approach: 19, table: 7, landing: 34, height: 1.65, boost: 1.9, flipAllowed: true, tier: 'easy' },
  { id: 'park-kicker-l1', kind: 'kicker-l', s: 705, xOffset: 5.5, halfWidth: 3.8, approach: 23, table: 9.5, landing: 42, height: 2.05, boost: 2.2, flipAllowed: true, tier: 'hard' },
  // Zone 6 (s=885) — Quarter Pipe (hard) beside Flat Rail (easy)
  { id: 'park-quarter', kind: 'quarter', s: 885, xOffset: 5.5, halfWidth: 3.8, approach: 21, table: 4, landing: 42, height: 1.75, boost: 1.9, flipAllowed: true, tier: 'hard' },
  // Zone 7 (s=1025) — Medium Kicker (easy) beside Large Kicker (hard)
  { id: 'park-kicker-m3', kind: 'kicker-m', s: 1025, xOffset: -5.5, halfWidth: 3.6, approach: 19, table: 7, landing: 34, height: 1.7, boost: 1.9, flipAllowed: true, tier: 'easy' },
  { id: 'park-kicker-l2', kind: 'kicker-l', s: 1025, xOffset: 5.5, halfWidth: 3.8, approach: 23, table: 9.5, landing: 42, height: 2.1, boost: 2.3, flipAllowed: true, tier: 'hard' },
  // Zone 8 — Half pipe walls (paired left easy / right hard wall launches)
  { id: 'park-hp-l1', kind: 'halfpipe-wall', s: 1205, xOffset: -6.4, halfWidth: 2.8, approach: 14, table: 2, landing: 26, height: 1.25, boost: 1.8, flipAllowed: true, tier: 'easy' },
  { id: 'park-hp-r1', kind: 'halfpipe-wall', s: 1205, xOffset: 6.4, halfWidth: 2.8, approach: 14, table: 2, landing: 28, height: 1.55, boost: 2.1, flipAllowed: true, tier: 'hard' },
  { id: 'park-hp-l2', kind: 'halfpipe-wall', s: 1295, xOffset: -6.4, halfWidth: 2.8, approach: 14, table: 2, landing: 26, height: 1.25, boost: 1.8, flipAllowed: true, tier: 'easy' },
  { id: 'park-hp-r2', kind: 'halfpipe-wall', s: 1295, xOffset: 6.4, halfWidth: 2.8, approach: 14, table: 2, landing: 28, height: 1.55, boost: 2.1, flipAllowed: true, tier: 'hard' },
];

export const PARK_RAILS: readonly RailPad[] = [
  // Zone 1 right (hard) beside small kicker
  { id: 'park-box-1', kind: 'box', sStart: 84, sEnd: 106, xOffset: 5.5, halfWidth: 1.25, height: 0.52, tier: 'hard' },
  // Zone 2 right (hard) beside small kicker
  { id: 'park-rail-1', kind: 'rail-flat', sStart: 230, sEnd: 254, xOffset: 5.5, halfWidth: 0.75, height: 0.68, tier: 'hard' },
  // Zone 4: Wide Box (easy) beside Kinked Rail (hard)
  { id: 'park-box-2', kind: 'box', sStart: 540, sEnd: 564, xOffset: -5.5, halfWidth: 1.25, height: 0.52, tier: 'easy' },
  { id: 'park-kink-1', kind: 'rail-kink', sStart: 538, sEnd: 568, xOffset: 5.5, halfWidth: 0.75, height: 0.80, kinkAt: 0.45, kinkDrop: 0.40, tier: 'hard' },
  // Zone 6 left (easy) beside Quarter Pipe
  { id: 'park-rail-2', kind: 'rail-flat', sStart: 874, sEnd: 898, xOffset: -5.5, halfWidth: 0.75, height: 0.68, tier: 'easy' },
];

export function parkCentre(s: number): number {
  return 4.2 * Math.sin(s / 195);
}

function transition(s: number, start: number): number {
  const t = clamp((s - start) / 40, 0, 1);
  return 40 * t ** 3 * (1 - t / 2) + Math.max(0, s - start - 40);
}

const PARK_GRADES = [[460, -.035], [1120, .04], [PARK_LENGTH, .10]];

function kickerHeight(pad: JumpPad, across: number, s: number): number {
  const d = s - pad.s;
  const spanBack = pad.approach;
  const spanForward = pad.table + pad.landing;
  if (d < -spanBack || d > spanForward) return 0;
  const lateral = Math.abs(across - pad.xOffset);
  const fullWidth = pad.halfWidth + 1.8;
  if (lateral >= fullWidth) return 0;
  const edgeT = lateral <= pad.halfWidth ? 1 : clamp(1 - (lateral - pad.halfWidth) / 1.8, 0, 1);
  const cross = edgeT * edgeT * (3 - 2 * edgeT);

  if (d <= 0) {
    const t = 1 + d / spanBack;
    const exp = pad.kind === 'quarter' ? 2.15 : 2.0;
    return pad.height * t ** exp * cross;
  }
  if (d <= pad.table) {
    return pad.height * (1 - 0.08 * (d / Math.max(0.1, pad.table))) * cross;
  }
  // Landing that falls away steeply below the table so flights land softly on the downslope.
  const u = (d - pad.table) / pad.landing;
  const fallAway = (1 - u) ** 2.1;
  const troughDip = -0.65 * Math.sin(u * Math.PI) * (pad.height / 2.0);
  return (pad.height * 0.92 * fallAway + troughDip) * cross;
}

function halfPipeHeight(across: number, s: number): number {
  if (s < HALF_PIPE.sStart - 16 || s > HALF_PIPE.sEnd + 16) return 0;
  const fadeIn = clamp((s - (HALF_PIPE.sStart - 16)) / 16, 0, 1);
  const fadeOut = clamp((HALF_PIPE.sEnd + 16 - s) / 16, 0, 1);
  const env = fadeIn * fadeIn * (3 - 2 * fadeIn) * fadeOut * fadeOut * (3 - 2 * fadeOut);
  const absX = Math.abs(across);
  if (absX <= 3.6) return 0;
  if (absX <= HALF_PIPE.halfSpan) {
    const u = (absX - 3.6) / (HALF_PIPE.halfSpan - 3.6);
    return HALF_PIPE.wallHeight * u * u * env;
  }
  const deck = clamp(1 - (absX - HALF_PIPE.halfSpan) / 5.0, 0, 1);
  return HALF_PIPE.wallHeight * deck * env;
}

export function parkGround(x: number, s: number): number {
  let y = -0.215 * s;
  for (const [start, g] of PARK_GRADES) y += g * transition(s, start);
  const across = x - parkCentre(s);
  // Crisp groomed park avenue with gentle banked outer snow shoulders.
  y += 0.0022 * across ** 2 + clamp((Math.abs(across) - 11.5) / 10, 0, 1) ** 2 * 1.35;
  y += halfPipeHeight(across, s);
  for (const pad of PARK_JUMPS) y += kickerHeight(pad, across, s);
  return y;
}

export function parkGrade(x: number, s: number, span: number, across = false) {
  const dx = across ? span : 0, ds = across ? 0 : span;
  return (parkGround(x + dx, s + ds) - parkGround(x - dx, s - ds)) / (2 * span);
}

export function parkSnow(x: number, s: number): Surface {
  return Math.abs(x - parkCentre(s)) > 15.5 ? 'powder' : 'groomed';
}

const JUMP_ZONES = PARK_JUMPS.map(jumpZone);
const RAIL_ZONES = PARK_RAILS.map(railZone);
const inModule = (s: number, across: number) =>
  JUMP_ZONES.some((z) => s >= z.sMin && s <= z.sMax && across >= z.xMin && across <= z.xMax)
  || RAIL_ZONES.some((z) => s >= z.sMin && s <= z.sMax && across >= z.xMin && across <= z.xMax);

const parkStrips = Array.from({ length: Math.ceil(PARK_LENGTH / PARK_STRIP) + 8 }, (_, index) => {
  const k = index - 4;
  const origin = k * PARK_STRIP;
  const features: Feature[] = [];
  const put = (kind: Feature['kind'], s: number, across: number, size: number, tone: number) => {
    features.push({ kind, s, x: parkCentre(s) + across, size, tone });
  };
  // Floodlight masts along both flanks every 32 m throughout the night park.
  if (origin >= -16 && origin < PARK_LENGTH + 16) {
    const lightS = origin + 12;
    for (const side of [-1, 1]) {
      put('light', lightS, side * 13.8, 1, 0);
    }
  }
  // Snow-covered spruces framing the floodlit corridor (never inside the park lanes).
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const s = clamp(origin + 4 + 26 * chance(k, i, side * 13), origin, origin + PARK_STRIP - 0.01);
      const dist = 16.5 + 26 * chance(k, i, side * 29) ** 1.4;
      if (inModule(s, side * dist)) continue;
      put('tree', s, side * dist, 0.62 + 0.52 * chance(k, i, side * 23), chance(k, i, side * 17));
    }
  }
  // Easy (teal) vs Hard (coral) lip marker flags outside each kicker's usable width.
  for (const pad of PARK_JUMPS) {
    if (pad.s < origin || pad.s >= origin + PARK_STRIP) continue;
    const tone = pad.tier === 'easy' ? 0 : 1;
    const outer = pad.xOffset < 0 ? pad.xOffset - (pad.halfWidth + 0.9) : pad.xOffset + (pad.halfWidth + 0.9);
    put('gate', pad.s, outer, 0.9, tone);
  }
  return features;
});

export const parkFeaturesAt = (strip: number): readonly Feature[] => parkStrips[strip + 4] ?? [];

export const PARK_COURSE: Course = {
  kind: 'park',
  length: PARK_LENGTH,
  halfWidth: PARK_HALF_WIDTH,
  strip: PARK_STRIP,
  powderEdge: 15.5,
  night: true,
  snowBands: [],
  jumps: PARK_JUMPS,
  rails: PARK_RAILS,
  halfPipe: HALF_PIPE,
  centre: parkCentre,
  ground: parkGround,
  grade: parkGrade,
  snow: parkSnow,
  featuresAt: parkFeaturesAt,
};
