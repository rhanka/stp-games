import { createRandom } from '../../core/random';

export type DiffId = 'facile' | 'moyen' | 'difficile';
export type ModeId = 'libre' | 'jour';
export const DIFF_IDS: readonly DiffId[] = ['facile', 'moyen', 'difficile'];
export const MODE_IDS: readonly ModeId[] = ['libre', 'jour'];

export const WORLD_W = 120;
export const CEILING_Y = 98;
export const DT = 1 / 60;
export const SECTOR_COUNT = 3;
export const LIVES_MAX = 3;
export const SECTOR_PAUSE = 1.3;

export const LEG_H = 2.4;
export const FOOT_SPAN = 1.65;
export const TURN_RATE = 2.1;
export const MAX_TILT = 1.25;
export const THRUST_ACC = 4.6;
export const FUEL_MAX = 100;
export const FUEL_RATE = 6.0;
export const FUEL_PICKUP = 22;
export const PICKUP_RADIUS = 3.6;

export const SEGMENTS = 32;

export interface DiffSpec {
  readonly gravity: number;
  readonly fuelMax: number;
  readonly minPadW: number;
  readonly maxPadW: number;
  readonly maxVy: number;
  readonly maxVx: number;
  readonly maxTilt: number;
  readonly windAmp: number;
  readonly padMoveAmp: number;
  readonly padMoveOmega: number;
  readonly hasPickup: boolean;
  readonly padMult: number;
}

export const DIFF_SPECS: Readonly<Record<DiffId, DiffSpec>> = {
  facile: {
    gravity: -1.45,
    fuelMax: 100,
    minPadW: 11.5,
    maxPadW: 13.5,
    maxVy: 2.4,
    maxVx: 1.6,
    maxTilt: 0.16,
    windAmp: 0,
    padMoveAmp: 0,
    padMoveOmega: 0,
    hasPickup: false,
    padMult: 1,
  },
  moyen: {
    gravity: -1.62,
    fuelMax: 120,
    minPadW: 9.0,
    maxPadW: 10.5,
    maxVy: 2.2,
    maxVx: 1.4,
    maxTilt: 0.14,
    windAmp: 0.5,
    padMoveAmp: 0,
    padMoveOmega: 0,
    hasPickup: false,
    padMult: 1.25,
  },
  difficile: {
    gravity: -1.62,
    fuelMax: 140,
    minPadW: 7.8,
    maxPadW: 9.0,
    maxVy: 1.9,
    maxVx: 1.4,
    maxTilt: 0.14,
    windAmp: 0.25,
    padMoveAmp: 4.5,
    padMoveOmega: 0.24,
    hasPickup: true,
    padMult: 1.5,
  },
};

export interface TerrainPoint {
  readonly x: number;
  readonly y: number;
}

export interface SectorRock {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly tilt: number;
  readonly z: number;
  readonly rz: number;
  readonly yaw: number;
}

const CONTACT_POINTS: readonly (readonly [number, number])[] = [
  [-FOOT_SPAN, -LEG_H],
  [FOOT_SPAN, -LEG_H],
  [-0.62, -1.28],
  [0, -1.28],
  [0.62, -1.28],
  [-1.25, -0.62],
  [1.25, -0.62],
  [-1.42, -0.1],
  [1.42, -0.1],
  [-0.78, 1.85],
  [0.78, 1.85],
];

export interface Sector {
  readonly seed: number;
  readonly diff: DiffId;
  readonly index: number;
  readonly gravity: number;
  readonly points: readonly TerrainPoint[];
  readonly rocks: readonly SectorRock[];
  readonly padBaseX: number;
  readonly padW: number;
  readonly padY: number;
  readonly padMoveAmp: number;
  readonly padMoveOmega: number;
  readonly padMovePhase: number;
  readonly windAmp: number;
  readonly windFreq: number;
  readonly windPhase: number;
  readonly entryX: number;
  readonly entryY: number;
  readonly entryVx: number;
  readonly entryVy: number;
  readonly pickup: { readonly x: number; readonly y: number } | null;
  readonly fuelMax: number;
  readonly padMult: number;
  readonly maxVy: number;
  readonly maxVx: number;
  readonly maxTilt: number;
}

export interface CraftState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  theta: number;
  fuel: number;
  time: number;
  pickupTaken: boolean;
}

export interface Controls {
  turn: -1 | 0 | 1;
  thrust: number;
}

export type CrashKind = 'rock' | 'hard' | 'drift' | 'tilt' | 'edge' | 'bounds' | 'ceiling';

export type StepOutcome =
  | { readonly kind: 'fly'; readonly pickedUp: boolean }
  | { readonly kind: 'landed'; readonly perfect: boolean; readonly score: number }
  | { readonly kind: 'crash'; readonly reason: CrashKind };

export interface Envelope {
  readonly vyOk: boolean;
  readonly vxOk: boolean;
  readonly tiltOk: boolean;
  readonly relVx: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Deterministic UTC daily seed from a millisecond timestamp. */
export function daySeedOf(ms: number): number {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return (Math.imul(y * 10000 + m * 100 + day, 2654435761) >>> 0) || 1;
}

export function padCenterAt(sector: Sector, t: number): number {
  if (sector.padMoveAmp <= 0) return sector.padBaseX;
  return sector.padBaseX + sector.padMoveAmp * Math.sin(sector.padMoveOmega * t + sector.padMovePhase);
}

export function padVxAt(sector: Sector, t: number): number {
  if (sector.padMoveAmp <= 0) return 0;
  return sector.padMoveAmp * sector.padMoveOmega * Math.cos(sector.padMoveOmega * t + sector.padMovePhase);
}

export function windAt(sector: Sector, _x: number, y: number, t: number): number {
  if (sector.windAmp <= 0) return 0;
  const altScale = clamp((y - sector.padY - LEG_H) / 16, 0.25, 1);
  return sector.windAmp * Math.sin(sector.windFreq * t + sector.windPhase) * altScale;
}

export function terrainYAt(sector: Sector, x: number): number {
  const pts = sector.points;
  if (x <= pts[0].x) return pts[0].y;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (x <= b.x) {
      const span = b.x - a.x;
      if (span <= 1e-6) return Math.max(a.y, b.y);
      const t = (x - a.x) / span;
      return a.y + (b.y - a.y) * t;
    }
  }
  return pts[pts.length - 1].y;
}

export function rockTopY(rock: SectorRock, x: number): number | null {
  const u = (x - rock.x) / rock.rx;
  if (u < -1 || u > 1) return null;
  const peakU = -0.08 + rock.tilt;
  if (u <= -0.65) {
    return rock.y + rock.ry * (0.75 * ((u + 1) / 0.35));
  }
  if (u <= peakU) {
    return rock.y + rock.ry * (0.75 + 0.25 * ((u + 0.65) / (peakU + 0.65)));
  }
  if (u <= 0.55) {
    return rock.y + rock.ry * (1 - 0.35 * ((u - peakU) / (0.55 - peakU)));
  }
  return rock.y + rock.ry * (0.65 * ((1 - u) / 0.45));
}

export function surfaceYAt(sector: Sector, x: number): number {
  let y = terrainYAt(sector, x);
  for (let i = 0; i < sector.rocks.length; i++) {
    const top = rockTopY(sector.rocks[i], x);
    if (top !== null && top > y) y = top;
  }
  return y;
}

export function craftPoseHitsSurface(
  sector: Sector,
  x: number,
  y: number,
  theta: number,
  time: number,
): boolean {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const pc = padCenterAt(sector, time);
  const px0 = pc - sector.padW * 0.5;
  const px1 = pc + sector.padW * 0.5;
  for (let i = 0; i < CONTACT_POINTS.length; i++) {
    const pt = CONTACT_POINTS[i];
    const wx = x + pt[0] * cosT - pt[1] * sinT;
    const wy = y + pt[0] * sinT + pt[1] * cosT;
    if (wy <= terrainYAt(sector, wx)) return true;
    if (wx >= px0 && wx <= px1 && wy <= sector.padY) return true;
    for (let j = 0; j < sector.rocks.length; j++) {
      const top = rockTopY(sector.rocks[j], wx);
      if (top !== null && wy <= top) return true;
    }
  }
  return false;
}

export function craftPoseBlocked(
  sector: Sector,
  x: number,
  y: number,
  theta: number,
  time: number,
): boolean {
  if (y > CEILING_Y - 1.5) return true;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  for (let i = 0; i < CONTACT_POINTS.length; i++) {
    const pt = CONTACT_POINTS[i];
    const wx = x + pt[0] * cosT - pt[1] * sinT;
    if (wx < 0 || wx > WORLD_W) return true;
  }
  return craftPoseHitsSurface(sector, x, y, theta, time);
}

export function terrainClearance(sector: Sector, x: number, y: number, t = 0): number {
  let ground = terrainYAt(sector, x);
  if (sector.padMoveAmp > 0) {
    const pc = padCenterAt(sector, t);
    const half = sector.padW * 0.5;
    if (x >= pc - half && x <= pc + half && sector.padY > ground) {
      ground = sector.padY;
    }
  }
  return Math.max(0, y - LEG_H - ground);
}

export function envelopeOf(craft: CraftState, sector: Sector): Envelope {
  const pvx = padVxAt(sector, craft.time);
  const relVx = craft.vx - pvx;
  return {
    vyOk: Math.abs(craft.vy) <= sector.maxVy,
    vxOk: Math.abs(relVx) <= sector.maxVx,
    tiltOk: Math.abs(craft.theta) <= sector.maxTilt,
    relVx,
  };
}

export function generateSector(seed: number, diff: DiffId, index: number): Sector {
  const spec = DIFF_SPECS[diff];
  const rnd = createRandom((seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0);
  const padW = round2(spec.minPadW + rnd() * (spec.maxPadW - spec.minPadW));
  const padMoveAmp = spec.padMoveAmp > 0 && index > 0 ? spec.padMoveAmp : 0;
  const padMargin = padMoveAmp + padW * 0.5 + 18;
  const padBaseX = round2(padMargin + rnd() * (WORLD_W - 2 * padMargin));
  const padY = round2(12 + rnd() * 10);
  const trenchHalf = padMoveAmp > 0 ? padMoveAmp + padW * 0.5 + 2.0 : padW * 0.5;
  const flatX0 = padBaseX - trenchHalf;
  const flatX1 = padBaseX + trenchHalf;
  const flatY = padMoveAmp > 0 ? round2(padY - 1.2) : padY;

  const ridgeCap = diff === 'difficile' ? 43 : diff === 'moyen' ? 38 : 34;
  const rough = diff === 'difficile' ? 8.5 : diff === 'moyen' ? 6.5 : 4.5;
  const segW = WORLD_W / SEGMENTS;
  const points: TerrainPoint[] = [];

  let h = 22 + rnd() * 8;
  for (let i = 0; i <= SEGMENTS; i++) {
    const x = i === SEGMENTS ? WORLD_W : round2(i * segW);
    if (x >= flatX0 - 0.1 && x <= flatX1 + 0.1) continue;
    const distFromPad = x < flatX0 ? flatX0 - x : x - flatX1;
    const edgeFactor = clamp(distFromPad / 42, 0, 1);
    const targetH = padY + 4 + edgeFactor * (ridgeCap - padY - 6);
    h = h * 0.45 + targetH * 0.55 + (rnd() - 0.5) * rough;
    const nearCap = distFromPad < 16 ? padY + 12 + distFromPad * 0.35 : ridgeCap;
    if (i === 0 || i === SEGMENTS) h = Math.max(h, ridgeCap - 4);
    const y = round2(clamp(h, 6, Math.min(ridgeCap, nearCap)));
    points.push({ x, y });
  }

  const insert = (x: number, y: number) => {
    const cx = round2(clamp(x, 0, WORLD_W));
    const cy = round2(y);
    let idx = points.length;
    for (let i = 0; i < points.length; i++) {
      if (Math.abs(points[i].x - cx) < 0.05) {
        points[i] = { x: cx, y: cy };
        return;
      }
      if (points[i].x > cx) {
        idx = i;
        break;
      }
    }
    points.splice(idx, 0, { x: cx, y: cy });
  };
  insert(flatX0, flatY);
  insert(flatX1, flatY);

  const side = padBaseX < WORLD_W * 0.5 ? 1 : -1;
  let entryX: number;
  let entryVx: number;
  if (diff === 'facile') {
    entryX = clamp(padBaseX + (rnd() * 2 - 1) * 14, 20, WORLD_W - 20);
    entryVx = (rnd() * 2 - 1) * 1.6;
  } else if (diff === 'moyen') {
    entryX = clamp(padBaseX + side * (16 + rnd() * 10), 18, WORLD_W - 18);
    entryVx = -side * (2.6 + rnd() * 2.2);
  } else {
    entryX = clamp(padBaseX + side * (18 + rnd() * 10), 16, WORLD_W - 16);
    entryVx = -side * (2.8 + rnd() * 2.2);
  }
  const entryY = round2(66 + rnd() * 8);
  const entryVy = round2(diff === 'facile' ? -0.4 : -0.7);
  const pickup = spec.hasPickup
    ? { x: round2((entryX + padBaseX) * 0.5), y: round2(clamp(padY + 28, 36, 56)) }
    : null;

  const rocks: SectorRock[] = [];
  const rockClearHalf = trenchHalf + 2.2;
  let rh = (seed ^ Math.imul(index + 3, 0x9e3779b1)) >>> 0;
  const rockRnd = () => {
    rh = (Math.imul(rh, 1664525) + 1013904223) >>> 0;
    return rh / 0x100000000;
  };
  const yOnPts = (x: number): number => {
    if (x <= points[0].x) return points[0].y;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (x <= b.x) {
        const span = b.x - a.x;
        return span <= 1e-6 ? Math.max(a.y, b.y) : a.y + ((b.y - a.y) * (x - a.x)) / span;
      }
    }
    return points[points.length - 1].y;
  };
  for (let i = 0; i < 18; i++) {
    const rxPos = round2(2 + rockRnd() * (WORLD_W - 4));
    const rx = round2(0.65 + rockRnd() * 1.05);
    const ry = round2(0.45 + rockRnd() * 0.72);
    const tilt = round3((rockRnd() - 0.5) * 0.35);
    const z = round2((rockRnd() - 0.5) * 1.2);
    const rz = round2(Math.max(0.45, rx * 0.85));
    const yaw = round3(rockRnd() * Math.PI * 2);
    if (rxPos + rx > padBaseX - rockClearHalf && rxPos - rx < padBaseX + rockClearHalf) continue;
    rocks.push({ x: rxPos, y: yOnPts(rxPos), rx, ry, tilt, z, rz, yaw });
  }

  return {
    seed: seed >>> 0,
    diff,
    index,
    gravity: spec.gravity,
    points,
    rocks,
    padBaseX,
    padW,
    padY,
    padMoveAmp,
    padMoveOmega: padMoveAmp > 0 ? spec.padMoveOmega : 0,
    padMovePhase: round3(rnd() * Math.PI * 2),
    windAmp: spec.windAmp,
    windFreq: round3(0.35 + rnd() * 0.35),
    windPhase: round3(rnd() * Math.PI * 2),
    entryX: round2(entryX),
    entryY,
    entryVx: round2(entryVx),
    entryVy,
    pickup,
    fuelMax: spec.fuelMax,
    padMult: spec.padMult,
    maxVy: spec.maxVy,
    maxVx: spec.maxVx,
    maxTilt: spec.maxTilt,
  };
}

/** Fast structural and approach-corridor check (well under 1 ms, zero simulation loop). */
export function quickCheckSector(sector: Sector): boolean {
  const spec = DIFF_SPECS[sector.diff];
  if (sector.padW < spec.minPadW - 0.01) return false;
  if (sector.padBaseX - sector.padMoveAmp - sector.padW * 0.5 < 10) return false;
  if (sector.padBaseX + sector.padMoveAmp + sector.padW * 0.5 > WORLD_W - 10) return false;
  if (sector.padY < 6 || sector.padY > 28) return false;
  if (sector.entryY - LEG_H - sector.padY < 26) return false;
  if (sector.entryY > CEILING_Y - 14) return false;
  if (sector.points.length < 6) return false;
  for (let dx = -sector.padW * 0.45; dx <= sector.padW * 0.45; dx += sector.padW * 0.45) {
    if (terrainYAt(sector, sector.padBaseX + dx) > sector.padY + 0.05) return false;
  }
  const xMin = Math.min(sector.entryX, sector.padBaseX);
  const xMax = Math.max(sector.entryX, sector.padBaseX);
  for (let i = 0; i < 6; i++) {
    const x = xMin + ((xMax - xMin) * i) / 5;
    if (terrainYAt(sector, x) > sector.entryY - 16) return false;
  }
  return true;
}

/** A crater is offered only once the pilot has landed there, with fuel to spare. */
function pilotLands(sector: Sector): boolean {
  const craft = initCraft({ x: 0, y: 0, vx: 0, vy: 0, theta: 0, fuel: 0, time: 0, pickupTaken: false }, sector);
  const controls: Controls = { turn: 0, thrust: 0 };
  for (let step = 0; step < 3600; step++) {
    const { kind } = stepSector(craft, sector, pilotControls(craft, sector, controls));
    if (kind !== 'fly') return kind === 'landed' && craft.fuel >= 20;
  }
  return false;
}

export function createLandableSector(seed: number, diff: DiffId, index: number): Sector {
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = generateSector((seed + Math.imul(attempt, 0x27d4eb2d)) >>> 0, diff, index);
    if (quickCheckSector(candidate) && pilotLands(candidate)) return candidate;
  }
  const spec = DIFF_SPECS[diff];
  return {
    seed: seed >>> 0,
    diff,
    index,
    gravity: spec.gravity,
    points: [
      { x: 0, y: 28 },
      { x: 40, y: 14 },
      { x: 80, y: 14 },
      { x: WORLD_W, y: 28 },
    ],
    rocks: [],
    padBaseX: 60,
    padW: spec.minPadW + 1,
    padY: 14,
    padMoveAmp: 0,
    padMoveOmega: 0,
    padMovePhase: 0,
    windAmp: 0,
    windFreq: 0,
    windPhase: 0,
    entryX: 60,
    entryY: 68,
    entryVx: 0,
    entryVy: -0.5,
    pickup: null,
    fuelMax: spec.fuelMax,
    padMult: spec.padMult,
    maxVy: spec.maxVy,
    maxVx: spec.maxVx,
    maxTilt: spec.maxTilt,
  };
}

export function initCraft(out: CraftState, sector: Sector): CraftState {
  out.x = sector.entryX;
  out.y = sector.entryY;
  out.vx = sector.entryVx;
  out.vy = sector.entryVy;
  out.theta = 0;
  out.fuel = sector.fuelMax;
  out.time = 0;
  out.pickupTaken = false;
  return out;
}

export function scoreForLanding(sector: Sector, fuelLeft: number, perfect: boolean): number {
  return Math.round(1000 * sector.padMult + Math.max(0, fuelLeft) * 12 + (perfect ? 500 : 0));
}

export function starsForScore(score: number, hullsLost: number): 1 | 2 | 3 {
  if (score >= 4500 && hullsLost === 0) return 3;
  if (score >= 3200) return 2;
  return 1;
}

export function stepSector(craft: CraftState, sector: Sector, controls: Controls, dt = DT): StepOutcome {
  const turn = controls.turn;
  const rawThrust = clamp(controls.thrust, 0, 1);
  const burning = craft.fuel > 0 && rawThrust > 0;
  const effThrust = burning ? rawThrust : 0;

  craft.theta = clamp(craft.theta + turn * TURN_RATE * dt, -MAX_TILT, MAX_TILT);
  const sinT = Math.sin(craft.theta);
  const cosT = Math.cos(craft.theta);
  const windAx = windAt(sector, craft.x, craft.y, craft.time);
  const ax = -sinT * THRUST_ACC * effThrust + windAx;
  const ay = cosT * THRUST_ACC * effThrust + sector.gravity;

  craft.vx += ax * dt;
  craft.vy += ay * dt;
  craft.x += craft.vx * dt;
  craft.y += craft.vy * dt;
  craft.time += dt;
  if (burning) {
    craft.fuel = Math.max(0, craft.fuel - effThrust * FUEL_RATE * dt);
  }

  let pickedUp = false;
  if (sector.pickup && !craft.pickupTaken) {
    const dx = craft.x - sector.pickup.x;
    const dy = craft.y - sector.pickup.y;
    if (dx * dx + dy * dy <= PICKUP_RADIUS * PICKUP_RADIUS) {
      craft.pickupTaken = true;
      craft.fuel = Math.min(sector.fuelMax, craft.fuel + FUEL_PICKUP);
      pickedUp = true;
    }
  }

  if (craft.y > CEILING_Y - 1.5) {
    return { kind: 'crash', reason: 'ceiling' };
  }
  for (let i = 0; i < CONTACT_POINTS.length; i++) {
    const pt = CONTACT_POINTS[i];
    const wx = craft.x + pt[0] * cosT - pt[1] * sinT;
    if (wx < 0 || wx > WORLD_W) {
      return { kind: 'crash', reason: 'bounds' };
    }
  }

  const lfx = craft.x - FOOT_SPAN * cosT + LEG_H * sinT;
  const lfy = craft.y - FOOT_SPAN * sinT - LEG_H * cosT;
  const rfx = craft.x + FOOT_SPAN * cosT + LEG_H * sinT;
  const rfy = craft.y + FOOT_SPAN * sinT - LEG_H * cosT;
  const pc = padCenterAt(sector, craft.time);
  const px0 = pc - sector.padW * 0.5;
  const px1 = pc + sector.padW * 0.5;
  const pvx = padVxAt(sector, craft.time);

  const leftOnPadX = lfx >= px0 && lfx <= px1;
  const rightOnPadX = rfx >= px0 && rfx <= px1;
  const padContact =
    (lfy <= sector.padY && leftOnPadX) ||
    (rfy <= sector.padY && rightOnPadX) ||
    (Math.min(lfy, rfy) <= sector.padY && lfx < px0 && rfx > px1);

  if (padContact) {
    if (!leftOnPadX || !rightOnPadX) return { kind: 'crash', reason: 'edge' };
    if (Math.abs(craft.vy) > sector.maxVy) return { kind: 'crash', reason: 'hard' };
    const relVx = craft.vx - pvx;
    if (Math.abs(relVx) > sector.maxVx) return { kind: 'crash', reason: 'drift' };
    if (Math.abs(craft.theta) > sector.maxTilt) return { kind: 'crash', reason: 'tilt' };
    const perfect = Math.abs(craft.theta) <= 0.06 && Math.abs(relVx) <= 0.6;
    craft.y = sector.padY + LEG_H;
    craft.vx = pvx;
    craft.vy = 0;
    return { kind: 'landed', perfect, score: scoreForLanding(sector, craft.fuel, perfect) };
  }

  if (craftPoseHitsSurface(sector, craft.x, craft.y, craft.theta, craft.time)) {
    return { kind: 'crash', reason: 'rock' };
  }

  return { kind: 'fly', pickedUp };
}

/** Deterministic PD autopilot used by the physics prover test. */
export function pilotControls(craft: CraftState, sector: Sector, out: Controls = { turn: 0, thrust: 0 }): Controls {
  const px = padCenterAt(sector, craft.time);
  const pvx = padVxAt(sector, craft.time);
  const dx = px - craft.x;
  const padHalf = sector.padW * 0.5;
  const h = Math.max(0, craft.y - LEG_H - sector.padY);
  const overPad = Math.abs(dx) < Math.max(0.5, padHalf - FOOT_SPAN - 0.2);
  const windAx = windAt(sector, craft.x, craft.y, craft.time);

  const vxTarget =
    h > 10
      ? pvx + clamp(dx * 0.34, -7.2, 7.2)
      : h > 4
        ? pvx + clamp(dx * 0.45, -3.2, 3.2)
        : pvx + clamp(dx * 0.65, -1.2, 1.2);
  const axCmd = clamp((vxTarget - craft.vx) * 0.95 - windAx, -2.9, 2.9);

  const localGround = Math.max(
    surfaceYAt(sector, craft.x),
    surfaceYAt(sector, craft.x + Math.sign(craft.vx || dx) * 4),
  );
  const rockClear = craft.y - LEG_H - localGround;

  let vyTarget: number;
  if (!overPad && rockClear < 13) {
    vyTarget = 2.6;
  } else if (h > 18) {
    vyTarget = !overPad && Math.abs(dx) > 14 ? (h < 28 ? 0.4 : -2.2) : -Math.min(5.0, 1.2 + Math.sqrt(h) * 0.72);
  } else if (h > 6) {
    vyTarget = overPad ? -(1.0 + h * 0.16) : Math.abs(dx) > 3 ? 0.6 : -1.0;
  } else {
    const driftBad = Math.abs(craft.vx - pvx) > 0.75 || !overPad || Math.abs(craft.theta) > 0.1;
    vyTarget = driftBad && h < 4.5 ? 1.1 : -0.88;
  }

  if (craft.y > CEILING_Y - 14) {
    vyTarget = Math.min(vyTarget, -1.8);
  }

  const ayCmd = Math.max(0.25, (vyTarget - craft.vy) * 2.2 - sector.gravity);
  const rawAngle = Math.atan2(-axCmd, ayCmd);
  const finalTouch = h < 4.2 && overPad && Math.abs(craft.vx - pvx) <= 0.75;
  const maxAngle = finalTouch ? 0.04 : 0.6;
  const thetaCmd = finalTouch && h < 2.2 && Math.abs(craft.vx - pvx) <= 0.45 ? 0 : clamp(rawAngle, -maxAngle, maxAngle);

  const angErr = thetaCmd - craft.theta;
  out.turn = angErr > 0.024 ? 1 : angErr < -0.024 ? -1 : 0;

  let thrust = 0;
  if (craft.y < CEILING_Y - 11) {
    const netBrake = Math.max(0.6, THRUST_ACC * Math.max(0.3, Math.cos(craft.theta)) + sector.gravity);
    const stopDist = craft.vy < 0 ? (craft.vy * craft.vy) / (2 * netBrake) : 0;
    const needBrake = stopDist > Math.max(0, h - 0.8) * 0.78 && craft.vy < -1.0;
    const needClimb = craft.vy < vyTarget - 0.16;
    const needSide =
      Math.abs(craft.vx - vxTarget) > 0.9 &&
      Math.abs(thetaCmd) > 0.12 &&
      Math.cos(craft.theta - thetaCmd) > 0.68 &&
      craft.vy < vyTarget + 1.8 &&
      h > 6;
    const gentleTouch = h < 0.35 && overPad && Math.abs(craft.vy) <= 1.25 && Math.abs(craft.vx - pvx) <= 0.7 && Math.abs(craft.theta) <= 0.08;
    if (!gentleTouch && (needBrake || needClimb || needSide)) thrust = 1;
  }
  out.thrust = thrust;
  return out;
}

export interface SavedRound {
  readonly mode: ModeId;
  readonly diff: DiffId;
  readonly sectorIndex: number;
  readonly lives: number;
  readonly hullsLost: number;
  readonly score: number;
  readonly seed: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly theta: number;
  readonly fuel: number;
  readonly time: number;
  readonly pickupTaken: boolean;
}

const modeToCode = (m: ModeId): 'l' | 'j' => (m === 'jour' ? 'j' : 'l');
const codeToMode = (c: string): ModeId | null => (c === 'l' ? 'libre' : c === 'j' ? 'jour' : null);
const diffToCode = (d: DiffId): 'f' | 'm' | 'd' => (d === 'facile' ? 'f' : d === 'moyen' ? 'm' : 'd');
const codeToDiff = (c: string): DiffId | null =>
  c === 'f' ? 'facile' : c === 'm' ? 'moyen' : c === 'd' ? 'difficile' : null;

export function encodeSave(s: SavedRound): string {
  return [
    '1',
    modeToCode(s.mode),
    diffToCode(s.diff),
    String(clamp(Math.floor(s.sectorIndex), 0, SECTOR_COUNT - 1)),
    String(clamp(Math.floor(s.lives), 1, LIVES_MAX)),
    String(clamp(Math.floor(s.hullsLost), 0, LIVES_MAX - 1)),
    String(clamp(Math.floor(s.score), 0, 99999)),
    String(s.seed >>> 0),
    String(round2(clamp(s.x, 0, WORLD_W))),
    String(round2(clamp(s.y, 0, CEILING_Y))),
    String(round2(clamp(s.vx, -40, 40))),
    String(round2(clamp(s.vy, -40, 40))),
    String(round3(clamp(s.theta, -MAX_TILT, MAX_TILT))),
    String(round2(clamp(s.fuel, 0, DIFF_SPECS[s.diff].fuelMax))),
    String(round2(clamp(s.time, 0, 3600))),
    s.pickupTaken ? '1' : '0',
  ].join('|');
}

function parseNum(tok: string, min: number, max: number): number | null {
  if (!/^-?\d{1,6}(?:\.\d{1,3})?$/.test(tok)) return null;
  const n = Number(tok);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

export function decodeSave(text: string | undefined): SavedRound | null {
  if (!text || text.length > 160) return null;
  const parts = text.split('|');
  if (parts.length !== 16 || parts[0] !== '1') return null;
  const mode = codeToMode(parts[1]);
  const diff = codeToDiff(parts[2]);
  if (!mode || !diff) return null;
  if (!/^[0-2]$/.test(parts[3]) || !/^[1-3]$/.test(parts[4]) || !/^[0-2]$/.test(parts[5])) return null;
  if (!/^\d{1,5}$/.test(parts[6]) || !/^\d{1,10}$/.test(parts[7])) return null;
  const seed = Number(parts[7]);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) return null;
  const x = parseNum(parts[8], 0, WORLD_W);
  const kept = parseNum(parts[9], 0, CEILING_Y);
  const vx = parseNum(parts[10], -40, 40);
  const vy = parseNum(parts[11], -40, 40);
  const theta = parseNum(parts[12], -MAX_TILT, MAX_TILT);
  const fuel = parseNum(parts[13], 0, DIFF_SPECS[diff].fuelMax);
  const time = parseNum(parts[14], 0, 3600);
  if (x === null || kept === null || vx === null || vy === null || theta === null || fuel === null || time === null) {
    return null;
  }
  if (parts[15] !== '0' && parts[15] !== '1') return null;
  const sectorIndex = Number(parts[3]);
  const lives = Number(parts[4]);
  const hullsLost = Number(parts[5]);
  if (lives + hullsLost !== LIVES_MAX) return null;
  const sector = createLandableSector(seed >>> 0, diff, sectorIndex);
  // The text rounds the place: a craft about to touch may need a few centimetres back.
  const y = craftPoseBlocked(sector, x, kept, theta, time) ? kept + 0.05 : kept;
  if (craftPoseBlocked(sector, x, y, theta, time)) return null;
  return {
    mode,
    diff,
    sectorIndex,
    lives,
    hullsLost,
    score: Number(parts[6]),
    seed: seed >>> 0,
    x,
    y,
    vx,
    vy,
    theta,
    fuel,
    time,
    pickupTaken: parts[15] === '1',
  };
}

export type BestScores = Partial<Record<DiffId, number>>;

export function decodeProgress(text: string | undefined): BestScores {
  const best: BestScores = {};
  if (!text || text.length > 80) return best;
  const parts = text.split('|');
  if (parts.length !== 2 || parts[0] !== '1') return best;
  const slots = parts[1].split(',');
  if (slots.length !== DIFF_IDS.length) return best;
  for (let i = 0; i < DIFF_IDS.length; i++) {
    const tok = slots[i];
    if (!/^\d{1,5}$/.test(tok)) continue;
    const n = Number(tok);
    if (Number.isSafeInteger(n) && n >= 0 && n <= 99999) {
      best[DIFF_IDS[i]] = n;
    }
  }
  return best;
}

export function recordBest(progress: string | undefined, diff: DiffId, score: number): string {
  const best = decodeProgress(progress);
  const clamped = clamp(Math.floor(score), 0, 99999);
  const prev = best[diff];
  if (prev === undefined || clamped > prev) best[diff] = clamped;
  const slots = [
    best.facile !== undefined ? String(best.facile) : '',
    best.moyen !== undefined ? String(best.moyen) : '',
    best.difficile !== undefined ? String(best.difficile) : '',
  ];
  return `1|${slots.join(',')}`;
}
