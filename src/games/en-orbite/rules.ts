import { MAP_H, MAP_W } from './layout';

export type DiffId = 'facile' | 'moyen' | 'difficile';
export type ChapterId = 1 | 2 | 3 | 4;
export type Matter = 'stone' | 'glass' | 'copper' | 'ivory';

export interface PlanetBody {
  readonly kind: 'planet';
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly mu: number;
  readonly matter: Matter;
}
export interface RingedBody {
  readonly kind: 'ringed';
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly mu: number;
  readonly matter: Matter;
  readonly ringTilt: number;
}
export interface MoonBody {
  readonly kind: 'moon';
  readonly cx: number;
  readonly cy: number;
  readonly orbitR: number;
  readonly orbitSpeed: number;
  readonly phase: number;
  readonly r: number;
  readonly mu: number;
}
export interface DarkBody {
  readonly kind: 'dark';
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly mu: number;
}
export interface DustBody {
  readonly kind: 'dust';
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly drag: number;
}
export type Body = PlanetBody | RingedBody | MoonBody | DarkBody | DustBody;

export interface Beacon {
  readonly x: number;
  readonly y: number;
}

export interface Launch {
  /** Degrees: 0 points straight up in the upright map, positive turns clockwise. */
  readonly angle: number;
  /** Fraction in [MIN_FORCE, MAX_FORCE], quantized to steps of 1/40. */
  readonly force: number;
}

export interface LevelDef {
  readonly id: number;
  readonly chapter: ChapterId;
  readonly index: number;
  readonly par: number;
  readonly launch: { readonly x: number; readonly y: number };
  readonly target: { readonly x: number; readonly y: number };
  readonly bodies: readonly Body[];
  readonly beacons: readonly Beacon[];
  readonly answer: Launch;
}

export const CHAPTER_COUNT = 4;
export const LEVELS_PER_CHAPTER = 9;
export const HINTS_PER_ROUND = 3;

export const DT = 1 / 120;
export const MAX_TIME = 14;
export const MAX_STEPS = Math.round(MAX_TIME / DT);
export const SOFTEN = 0.25;
export const MAX_SPEED = 7.5;
export const ANGLE_STEP = 0.5;
export const FORCE_STEPS = 40;
export const MIN_FORCE = 0.15;
export const MAX_FORCE = 1.0;
export const CRAFT_RADIUS = 0.16;
export const BEACON_RADIUS = 0.42;
export const BOUNDS_MARGIN = 3.0;
export const SAMPLE_EVERY = 4;
export const LOST_PAUSE = 0.45;
export const WIN_PAUSE = 0.85;

export const RING_RADIUS: Readonly<Record<DiffId, number>> = {
  facile: 0.7,
  moyen: 0.55,
  difficile: 0.42,
};

export const PREVIEW_TIME: Readonly<Record<DiffId, number>> = {
  facile: 1.6,
  moyen: 0.9,
  difficile: 0.4,
};

export const DIFF_IDS: readonly DiffId[] = ['facile', 'moyen', 'difficile'];

/** Wraps an angle in degrees to [-180, 180) and rounds to the nearest 0.5 degree. */
export function roundAngle(deg: number): number {
  let a = Math.round(deg / ANGLE_STEP) * ANGLE_STEP;
  a = ((((a + 180) % 360) + 360) % 360) - 180;
  return a === 0 ? 0 : a;
}

/** Clamps force to [MIN_FORCE, MAX_FORCE] and rounds to the nearest 1/40. */
export function roundForce(force: number): number {
  const f = Math.max(MIN_FORCE, Math.min(MAX_FORCE, force));
  return Math.round(f * FORCE_STEPS) / FORCE_STEPS;
}

export function roundLaunch(launch: Launch): Launch {
  return { angle: roundAngle(launch.angle), force: roundForce(launch.force) };
}

export function launchVelocity(launch: Launch): { vx: number; vy: number } {
  const q = roundLaunch(launch);
  const rad = (q.angle * Math.PI) / 180;
  const speed = q.force * MAX_SPEED;
  return { vx: Math.sin(rad) * speed, vy: -Math.cos(rad) * speed };
}

export function moonPos(body: MoonBody, t: number): { x: number; y: number } {
  const a = body.phase + body.orbitSpeed * t;
  return { x: body.cx + Math.cos(a) * body.orbitR, y: body.cy + Math.sin(a) * body.orbitR };
}

export type FlightStatus = 'won' | 'lost' | 'partial';
export type FlightReason = 'ring' | 'body' | 'out' | 'time' | 'none';

export interface FlightResult {
  readonly status: FlightStatus;
  readonly reason: FlightReason;
  readonly steps: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly collectedMask: number;
  readonly collectedCount: number;
  readonly beaconSteps: readonly number[];
  readonly hitDustStep: number;
  readonly minTargetDist: number;
  /** Flat array [x0, y0, x1, y1, ...] sampled for drawing ivory pins. */
  readonly path: number[];
}

export interface FlightOptions {
  readonly maxSteps?: number;
  readonly ringRadius?: number;
  readonly recordPath?: boolean;
  readonly sampleEvery?: number;
}

/**
 * Pure deterministic trajectory simulation: fixed 1/120 s step, semi-implicit Euler,
 * softened gravity, no randomness. Used by gameplay, prediction, hint, and tests.
 */
export function flight(level: LevelDef, rawLaunch: Launch, opts: FlightOptions = {}): FlightResult {
  const launch = roundLaunch(rawLaunch);
  const maxSteps = Math.min(MAX_STEPS, Math.max(0, Math.floor(opts.maxSteps ?? MAX_STEPS)));
  const ringR = opts.ringRadius ?? RING_RADIUS.facile;
  const recordPath = opts.recordPath ?? true;
  const sampleEvery = opts.sampleEvery ?? SAMPLE_EVERY;
  const initV = launchVelocity(launch);

  let x = level.launch.x;
  let y = level.launch.y;
  let vx = initV.vx;
  let vy = initV.vy;
  let collectedMask = 0;
  let collectedCount = 0;
  let hitDustStep = -1;
  const beaconSteps = level.beacons.map(() => -1);
  const path: number[] = recordPath ? [x, y] : [];
  const winR = ringR + CRAFT_RADIUS * 0.5;
  const winR2 = winR * winR;
  const beaconR = BEACON_RADIUS + CRAFT_RADIUS;
  const beaconR2 = beaconR * beaconR;
  let minTargetDist = Math.hypot(level.target.x - x, level.target.y - y);
  let status: FlightStatus = 'partial';
  let reason: FlightReason = 'none';
  let steps = 0;

  for (let step = 1; step <= maxSteps; step++) {
    const t = (step - 1) * DT;
    let ax = 0;
    let ay = 0;
    let dragFactor = 1;
    let inDust = false;

    for (let i = 0; i < level.bodies.length; i++) {
      const b = level.bodies[i];
      if (b.kind === 'dust') {
        const dx = x - b.x;
        const dy = y - b.y;
        if (dx * dx + dy * dy <= b.r * b.r) {
          inDust = true;
          const f = Math.max(0, 1 - b.drag * DT);
          dragFactor *= f;
        }
        continue;
      }
      let bx: number;
      let by: number;
      let mu: number;
      let sign = 1;
      if (b.kind === 'moon') {
        const a = b.phase + b.orbitSpeed * t;
        bx = b.cx + Math.cos(a) * b.orbitR;
        by = b.cy + Math.sin(a) * b.orbitR;
        mu = b.mu;
      } else if (b.kind === 'dark') {
        bx = b.x;
        by = b.y;
        mu = b.mu;
        sign = -1;
      } else {
        bx = b.x;
        by = b.y;
        mu = b.mu;
      }
      const dx = bx - x;
      const dy = by - y;
      const d2s = dx * dx + dy * dy + SOFTEN;
      const inv = (sign * mu) / (d2s * Math.sqrt(d2s));
      ax += dx * inv;
      ay += dy * inv;
    }

    if (inDust && hitDustStep < 0) hitDustStep = step;

    // Semi-implicit Euler: velocity first, then position.
    vx = (vx + ax * DT) * dragFactor;
    vy = (vy + ay * DT) * dragFactor;
    x += vx * DT;
    y += vy * DT;
    steps = step;

    if (recordPath && step % sampleEvery === 0) {
      path.push(x, y);
    }

    // Collect beacons along the flight path.
    for (let i = 0; i < level.beacons.length; i++) {
      if ((collectedMask & (1 << i)) !== 0) continue;
      const bc = level.beacons[i];
      const dx = bc.x - x;
      const dy = bc.y - y;
      if (dx * dx + dy * dy <= beaconR2) {
        collectedMask |= 1 << i;
        collectedCount++;
        beaconSteps[i] = step;
      }
    }

    // Check arrival ring before collisions so a grazing success counts cleanly.
    const tdx = level.target.x - x;
    const tdy = level.target.y - y;
    const td2 = tdx * tdx + tdy * tdy;
    const td = Math.sqrt(td2);
    if (td < minTargetDist) minTargetDist = td;
    if (td2 <= winR2) {
      status = 'won';
      reason = 'ring';
      break;
    }

    // Check solid body collisions at time t + DT.
    const tNext = step * DT;
    let crashed = false;
    for (let i = 0; i < level.bodies.length; i++) {
      const b = level.bodies[i];
      if (b.kind === 'dust') continue;
      let bx: number;
      let by: number;
      if (b.kind === 'moon') {
        const a = b.phase + b.orbitSpeed * tNext;
        bx = b.cx + Math.cos(a) * b.orbitR;
        by = b.cy + Math.sin(a) * b.orbitR;
      } else {
        bx = b.x;
        by = b.y;
      }
      const hitR = b.r + CRAFT_RADIUS * 0.75;
      const dx = bx - x;
      const dy = by - y;
      if (dx * dx + dy * dy <= hitR * hitR) {
        crashed = true;
        break;
      }
    }
    if (crashed) {
      status = 'lost';
      reason = 'body';
      break;
    }

    if (x < -BOUNDS_MARGIN || x > MAP_W + BOUNDS_MARGIN || y < -BOUNDS_MARGIN || y > MAP_H + BOUNDS_MARGIN) {
      status = 'lost';
      reason = 'out';
      break;
    }

    if (step === MAX_STEPS) {
      status = 'lost';
      reason = 'time';
      break;
    }
  }

  if (recordPath && (path.length < 2 || path[path.length - 2] !== x || path[path.length - 1] !== y)) {
    path.push(x, y);
  }

  return {
    status,
    reason,
    steps,
    x,
    y,
    vx,
    vy,
    collectedMask,
    collectedCount,
    beaconSteps,
    hitDustStep,
    minTargetDist,
    path,
  };
}

export function starsFor(won: boolean, allBeacons: boolean, tries: number, par: number): 0 | 1 | 2 | 3 {
  if (!won) return 0;
  if (allBeacons && tries <= par) return 3;
  if (allBeacons) return 2;
  return 1;
}

export interface LiveFlightSave {
  readonly launch: Launch;
  readonly steps: number;
}

export interface SavedRound {
  readonly chapter: ChapterId;
  readonly levelIndex: number;
  readonly diff: DiffId;
  readonly tries: number;
  readonly stars: number[];
  readonly hintsLeft: number;
  readonly lastLaunch: Launch | null;
  readonly live: LiveFlightSave | null;
}

const diffToCode = (d: DiffId): 'f' | 'm' | 'd' => (d === 'facile' ? 'f' : d === 'moyen' ? 'm' : 'd');
const codeToDiff = (c: string): DiffId | null => (c === 'f' ? 'facile' : c === 'm' ? 'moyen' : c === 'd' ? 'difficile' : null);

export function encodeSave(s: SavedRound): string {
  const stars = s.stars.slice(0, LEVELS_PER_CHAPTER).map((v) => Math.max(0, Math.min(3, Math.floor(v)))).join('');
  const last = s.lastLaunch ? `${roundAngle(s.lastLaunch.angle)}:${roundForce(s.lastLaunch.force)}` : '-';
  const live = s.live ? `${roundAngle(s.live.launch.angle)}:${roundForce(s.live.launch.force)}:${Math.max(0, Math.min(MAX_STEPS, Math.floor(s.live.steps)))}` : '-';
  return [
    '1',
    String(s.chapter),
    String(s.levelIndex),
    diffToCode(s.diff),
    String(Math.max(0, Math.min(999, Math.floor(s.tries)))),
    stars.padEnd(LEVELS_PER_CHAPTER, '0'),
    String(Math.max(0, Math.min(HINTS_PER_ROUND, Math.floor(s.hintsLeft)))),
    last,
    live,
  ].join('|');
}

function parseLaunchPair(tok: string): Launch | null {
  const m = /^(-?\d+(?:\.\d)?):(\d+(?:\.\d+)?)$/.exec(tok);
  if (!m) return null;
  const angle = Number(m[1]);
  const force = Number(m[2]);
  if (!Number.isFinite(angle) || !Number.isFinite(force)) return null;
  if (angle < -180 || angle > 180 || force < MIN_FORCE || force > MAX_FORCE) return null;
  return roundLaunch({ angle, force });
}

export function decodeSave(text: string | undefined): SavedRound | null {
  if (!text || text.length > 160) return null;
  const parts = text.split('|');
  if (parts.length !== 9 || parts[0] !== '1') return null;
  if (!/^[1-4]$/.test(parts[1]) || !/^[0-8]$/.test(parts[2])) return null;
  const diff = codeToDiff(parts[3]);
  if (!diff) return null;
  if (!/^\d{1,3}$/.test(parts[4])) return null;
  const tries = Number(parts[4]);
  if (!Number.isSafeInteger(tries) || tries > 999) return null;
  if (!/^[0-3]{9}$/.test(parts[5])) return null;
  const stars = parts[5].split('').map((ch) => Number(ch));
  if (!/^[0-3]$/.test(parts[6])) return null;
  const hintsLeft = Number(parts[6]);
  let lastLaunch: Launch | null = null;
  if (parts[7] !== '-') {
    lastLaunch = parseLaunchPair(parts[7]);
    if (!lastLaunch) return null;
  }
  let live: LiveFlightSave | null = null;
  if (parts[8] !== '-') {
    const idx = parts[8].lastIndexOf(':');
    if (idx <= 0) return null;
    const launch = parseLaunchPair(parts[8].slice(0, idx));
    const stepsTok = parts[8].slice(idx + 1);
    if (!launch || !/^\d{1,4}$/.test(stepsTok)) return null;
    const steps = Number(stepsTok);
    if (!Number.isSafeInteger(steps) || steps < 0 || steps > MAX_STEPS) return null;
    live = { launch, steps };
  }
  return {
    chapter: Number(parts[1]) as ChapterId,
    levelIndex: Number(parts[2]),
    diff,
    tries,
    stars,
    hintsLeft,
    lastLaunch,
    live,
  };
}

export type BestStars = Partial<Record<ChapterId, Partial<Record<DiffId, number>>>>;

const PROGRESS_SLOTS = CHAPTER_COUNT * DIFF_IDS.length;

export function decodeProgress(text: string | undefined): BestStars {
  const best: BestStars = {};
  if (!text || text.length > 160) return best;
  const parts = text.split('|');
  if (parts.length !== 2 || parts[0] !== '1') return best;
  const slots = parts[1].split(',');
  if (slots.length !== PROGRESS_SLOTS) return best;
  for (let c = 1; c <= CHAPTER_COUNT; c++) {
    for (let d = 0; d < DIFF_IDS.length; d++) {
      const tok = slots[(c - 1) * DIFF_IDS.length + d];
      if (!/^\d{1,2}$/.test(tok)) continue;
      const n = Number(tok);
      if (!Number.isSafeInteger(n) || n < 0 || n > LEVELS_PER_CHAPTER * 3) continue;
      const ch = c as ChapterId;
      const diff = DIFF_IDS[d];
      const row = best[ch] ?? {};
      row[diff] = n;
      best[ch] = row;
    }
  }
  return best;
}

export function recordBest(progress: string | undefined, chapter: ChapterId, diff: DiffId, stars: number): string {
  const best = decodeProgress(progress);
  const clamped = Math.max(0, Math.min(LEVELS_PER_CHAPTER * 3, Math.floor(stars)));
  const row = best[chapter] ?? {};
  if (row[diff] === undefined || clamped > row[diff]!) {
    row[diff] = clamped;
    best[chapter] = row;
  }
  const slots: string[] = [];
  for (let c = 1; c <= CHAPTER_COUNT; c++) {
    const ch = c as ChapterId;
    for (let d = 0; d < DIFF_IDS.length; d++) {
      const val = best[ch]?.[DIFF_IDS[d]];
      slots.push(val !== undefined ? String(val) : '');
    }
  }
  return `1|${slots.join(',')}`;
}

export function totalStarsOf(stars: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < stars.length; i++) sum += stars[i];
  return sum;
}
