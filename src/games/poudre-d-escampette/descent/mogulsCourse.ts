import { chance } from '../../../core/random';
import { clamp } from '../maths';
import { jumpZone, type Course, type Feature, type JumpPad, type MogulField, type MogulSample, type Surface } from './track';

export const MOGULS_LENGTH = 720;
export const MOGULS_HALF_WIDTH = 18;
export const MOGULS_STRIP = 32;

const SPACING_S = 7.4;
const SPACING_X = 3.8;

/**
 * Two classic mogul-course jumps cleared of bumps in their approach and landing zones.
 * Jump 1 at s = 105 m is reached within ~7.5 s from start.
 */
export const MOGULS_JUMPS: readonly JumpPad[] = [
  { id: 'mogul-jump-1', kind: 'mogul-jump', s: 92, xOffset: 0, halfWidth: 5.5, approach: 16, table: 2, landing: 32, height: 1.35, boost: 1.6, flipAllowed: true },
  { id: 'mogul-jump-2', kind: 'mogul-jump', s: 490, xOffset: 0, halfWidth: 5.5, approach: 18, table: 2.5, landing: 36, height: 1.55, boost: 1.7, flipAllowed: true },
];

export function mogulsCentre(s: number): number {
  return 2.6 * Math.sin(s / 135);
}

/** Smooth envelope that fades moguls out around the start gate, finish apron, and both jump zones. */
function fieldEnvelope(s: number): number {
  let env = clamp((s - 22) / 14, 0, 1) * clamp((MOGULS_LENGTH - 32 - s) / 18, 0, 1);
  for (const pad of MOGULS_JUMPS) {
    const lo = pad.s - pad.approach - 14;
    const hi = pad.s + pad.table + pad.landing + 10;
    if (s > lo && s < hi) {
      const clear = clamp(Math.min(s - lo, hi - s) / 6, 0, 1);
      env = Math.min(env, 1 - clear);
    }
  }
  return env;
}

/** Worn zipper lines weaving rhythmically through the troughs between staggered bumps. */
export function wornLineDistance(across: number, s: number): { dist: number; offset: number } {
  let bestDist = Infinity;
  let bestOffset = 0;
  for (const lane of [-1, 0, 1]) {
    const lineX = lane * SPACING_X + 0.58 * Math.sin(s * (Math.PI / SPACING_S) + lane * 1.1);
    const d = Math.abs(across - lineX);
    if (d < bestDist) {
      bestDist = d;
      bestOffset = across - lineX;
    }
  }
  return { dist: bestDist, offset: bestOffset };
}

/** Asymmetric longitudinal profile: gentler uphill ramp (0..0.64), steeper cupped downhill face (0.64..1.0). */
function asymBump(u: number): number {
  if (u < 0.64) return Math.sin((u / 0.64) * Math.PI * 0.5) ** 1.25;
  return Math.cos(((u - 0.64) / 0.36) * Math.PI * 0.5) ** 1.75;
}

export const MOGUL_FIELD: MogulField = {
  sStart: 24,
  sEnd: MOGULS_LENGTH - 32,
  sample(x: number, s: number): MogulSample {
    const across = x - mogulsCentre(s);
    const env = fieldEnvelope(s) * clamp(1 - Math.max(0, Math.abs(across) - 9.5) / 4.5, 0, 1);
    if (env <= 0.001) return { height: 0, crest: 0, trough: 0, lineOffset: 0 };

    const row = Math.floor(s / SPACING_S);
    const u = ((s / SPACING_S) - row + 1) % 1;
    const stagger = (row & 1) * (SPACING_X * 0.5);
    const shifted = across + stagger;
    const col = Math.floor(shifted / SPACING_X);
    const v = ((shifted / SPACING_X) - col + 1) % 1;

    const longShape = asymBump(u);
    const latShape = Math.sin(v * Math.PI) ** 1.45;
    const vary = 0.86 + 0.28 * chance(row, col, 41);
    const bump = longShape * latShape * vary;

    const { dist, offset } = wornLineDistance(across, s);
    const worn = clamp(1 - dist / 0.92, 0, 1);
    const groove = worn * worn * 0.16;

    const height = (bump * 0.68 - groove) * env;
    const crest = clamp(bump * env * (1 - worn * 0.35), 0, 1);
    const trough = clamp((worn * 0.78 + (1 - bump) * 0.28) * env, 0, 1);
    return { height, crest, trough, lineOffset: offset };
  },
};

function jumpHeight(pad: JumpPad, across: number, s: number): number {
  const d = s - pad.s;
  const spanBack = pad.approach;
  const spanForward = pad.table + pad.landing;
  if (d < -spanBack || d > spanForward) return 0;
  const lateral = Math.abs(across - pad.xOffset);
  const fullWidth = pad.halfWidth + 2.2;
  if (lateral >= fullWidth) return 0;
  const edgeT = lateral <= pad.halfWidth ? 1 : clamp(1 - (lateral - pad.halfWidth) / 2.2, 0, 1);
  const cross = edgeT * edgeT * (3 - 2 * edgeT);
  if (d <= 0) return pad.height * (1 + d / spanBack) ** 2.0 * cross;
  if (d <= pad.table) return pad.height * (1 - 0.08 * (d / Math.max(0.1, pad.table))) * cross;
  const u = (d - pad.table) / pad.landing;
  return pad.height * 0.92 * (1 - u) ** 2.2 * cross;
}

export function mogulsGround(x: number, s: number): number {
  const across = x - mogulsCentre(s);
  // Steep constant alpine competition pitch (-0.305) with gentle start & finish pads.
  const pitch = -0.305 * s + 0.09 * Math.min(s, 22) + 0.16 * Math.max(0, s - (MOGULS_LENGTH - 36));
  const bowl = 0.0045 * across ** 2 + clamp((Math.abs(across) - 10) / 8, 0, 1) ** 2 * 1.1;
  let y = pitch + bowl + MOGUL_FIELD.sample(x, s).height;
  for (const pad of MOGULS_JUMPS) y += jumpHeight(pad, across, s);
  return y;
}

export function mogulsGrade(x: number, s: number, span: number, across = false) {
  const dx = across ? span : 0, ds = across ? 0 : span;
  return (mogulsGround(x + dx, s + ds) - mogulsGround(x - dx, s - ds)) / (2 * span);
}

export function mogulsSnow(x: number, s: number): Surface {
  const across = Math.abs(x - mogulsCentre(s));
  if (across > 12.5) return 'powder';
  // Worn troughs pack down firmer than bump crests.
  return MOGUL_FIELD.sample(x, s).trough > 0.55 ? 'groomed' : 'crust';
}

const ZONES = MOGULS_JUMPS.map(jumpZone);
const inJump = (s: number, across: number) =>
  ZONES.some((z) => s >= z.sMin && s <= z.sMax && across >= z.xMin && across <= z.xMax);

const mogulStrips = Array.from({ length: Math.ceil(MOGULS_LENGTH / MOGULS_STRIP) + 8 }, (_, index) => {
  const k = index - 4;
  const origin = k * MOGULS_STRIP;
  const features: Feature[] = [];
  const put = (kind: Feature['kind'], s: number, across: number, size: number, tone: number) => {
    features.push({ kind, s, x: mogulsCentre(s) + across, size, tone });
  };
  // Course boundary poles along both flanks every 16 m (matching 04_Champ_de_bosses.png).
  if (origin >= 0 && origin < MOGULS_LENGTH - 10) {
    for (const offset of [6, 22]) {
      const s = origin + offset;
      if (s < MOGULS_LENGTH - 8) {
        put('pole', s, -10.8, 0.95, 1);
        put('pole', s, 10.8, 0.95, 0);
      }
    }
  }
  // Spruces framing the steep mogul slope outside the competition corridor.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const s = clamp(origin + 3 + 27 * chance(k, i, side * 17), origin, origin + MOGULS_STRIP - 0.01);
      const dist = 13.5 + 24 * chance(k, i, side * 23) ** 1.4;
      if (inJump(s, side * dist)) continue;
      put('tree', s, side * dist, 0.60 + 0.52 * chance(k, i, side * 19), chance(k, i, side * 29));
    }
  }
  // Amber takeoff flags flanking both mogul jumps outside their usable halfWidth.
  for (const pad of MOGULS_JUMPS) {
    if (pad.s < origin || pad.s >= origin + MOGULS_STRIP) continue;
    for (const side of [-1, 1]) put('gate', pad.s, pad.xOffset + side * (pad.halfWidth + 1.1), 1, 2);
  }
  return features;
});

export const mogulsFeaturesAt = (strip: number): readonly Feature[] => mogulStrips[strip + 4] ?? [];

export const MOGULS_COURSE: Course = {
  kind: 'bosses',
  length: MOGULS_LENGTH,
  halfWidth: MOGULS_HALF_WIDTH,
  strip: MOGULS_STRIP,
  powderEdge: 12.5,
  snowBands: [],
  jumps: MOGULS_JUMPS,
  moguls: MOGUL_FIELD,
  shade(x: number, s: number) {
    if (s < MOGUL_FIELD.sStart || s > MOGUL_FIELD.sEnd || Math.abs(x - mogulsCentre(s)) >= 12) return 0;
    return MOGUL_FIELD.sample(x, s).trough * 0.38;
  },
  centre: mogulsCentre,
  ground: mogulsGround,
  grade: mogulsGrade,
  snow: mogulsSnow,
  featuresAt: mogulsFeaturesAt,
};
