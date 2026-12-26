export type LevelId = 'facile' | 'moyen' | 'difficile';
export type TableId = 'glace' | 'laiton' | 'neon';
export type Side = 0 | 1;

export const TABLE_W = 1.0;
export const TABLE_L = 1.8;
export const HW = TABLE_W / 2;
export const HL = TABLE_L / 2;
export const GOAL_W = 0.36;
export const GOAL_HALF_W = GOAL_W / 2;
export const CORNER_R = 0.08;
export const POST_R = 0.012;
export const PUCK_R = 0.044;
export const MALLET_R = 0.068;
export const WIN_SCORE = 7;

export const PHYS_DT = 1 / 240;
export const MAX_SUBSTEPS = 8;
export const PUCK_DRAG = 0.9982;
export const RAIL_RESTITUTION = 0.92;
export const MALLET_RESTITUTION = 0.88;
export const BASE_MAX_PUCK_SPEED = 2.65;
export const MALLET_MAX_SPEED = 2.05;
export const GOAL_QUIET_S = 1.0;
export const HOT_START_HITS = 8;
export const HOT_STEP_HITS = 4;
export const MAX_HEAT = 6;
export const TRAIL_LEN = 10;

export const LEVELS: Readonly<Record<LevelId, { code: 'f' | 'm' | 'd'; react: number; gain: number; bounces: number; jitter: number }>> = {
  facile: { code: 'f', react: 0.4, gain: 3.2, bounces: 0, jitter: 0.2 },
  moyen: { code: 'm', react: 0.32, gain: 4, bounces: 1, jitter: 0.18 },
  difficile: { code: 'd', react: 0.11, gain: 28, bounces: 2, jitter: 0.018 },
};
export const TABLES: Readonly<Record<TableId, 'g' | 'l' | 'n'>> = { glace: 'g', laiton: 'l', neon: 'n' };

export interface Disc { x: number; z: number; vx: number; vz: number }
export interface Target { active: boolean; x: number; z: number }
export interface StepEvents { hitForce: number; railForce: number; railX: number; railZ: number; goal: -1 | 0 | 1; hotUp: boolean }
export interface SavedLive {
  readonly px: number;
  readonly pz: number;
  readonly pvx: number;
  readonly pvz: number;
  readonly m0x: number;
  readonly m0z: number;
  readonly m0vx: number;
  readonly m0vz: number;
  readonly m1x: number;
  readonly m1z: number;
  readonly m1vx: number;
  readonly m1vz: number;
  readonly goalPause: number;
  readonly heat: number;
  readonly rallyHits: number;
}
export interface SavedMatch {
  readonly players: 1 | 2;
  readonly level: LevelId;
  readonly table: TableId;
  readonly score0: number;
  readonly score1: number;
  readonly server: Side;
  readonly longestRally: number;
  readonly rng: number;
  readonly live: SavedLive | null;
}
export interface ProgressStats { wins: number; losses: number; bestRally: number }

export interface MatchState {
  players: 1 | 2;
  level: LevelId;
  table: TableId;
  teaching: boolean;
  px: number; pz: number; pvx: number; pvz: number;
  m: [Disc, Disc];
  t: [Target, Target];
  score0: number; score1: number;
  server: Side;
  lastGoal: -1 | 0 | 1;
  goalPause: number;
  rallyHits: number;
  longestRally: number;
  heat: number;
  hitCool: [number, number];
  pinchTimer: number;
  cornerTimer: number;
  idleTimer: number;
  aiTimer: number;
  aiX: number; aiZ: number;
  aiAttack: boolean;
  rng: number;
  accum: number;
  time: number;
  maxPinch: number;
  maxCorner: number;
  trailX: Float32Array;
  trailZ: Float32Array;
  trailHead: number;
  trailTimer: number;
  ringTimer: number;
  ringX: number;
  ringZ: number;
  goalGlow0: number;
  goalGlow1: number;
}

const nextRand = (s: MatchState): number => {
  let x = s.rng | 0;
  if (!x) x = 0x6d2b79f5;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  s.rng = x >>> 0;
  return s.rng / 4294967296;
};

export const maxPuckSpeedOf = (heat: number): number => BASE_MAX_PUCK_SPEED * (1.06 ** heat);

export function clampMallet(side: Side, x: number, z: number): [number, number] {
  const cx = Math.max(-HW + MALLET_R, Math.min(HW - MALLET_R, x));
  const cz = side === 0
    ? Math.max(MALLET_R + 0.004, Math.min(HL - MALLET_R, z))
    : Math.max(-HL + MALLET_R, Math.min(-MALLET_R - 0.004, z));
  return [cx, cz];
}

export function clearTrail(s: MatchState): void {
  for (let i = 0; i < TRAIL_LEN; i++) { s.trailX[i] = s.px; s.trailZ[i] = s.pz; }
  s.trailHead = 0;
}

export function resetRally(s: MatchState, server: Side | 'center'): void {
  s.px = 0;
  s.pz = server === 'center' ? 0 : server === 0 ? 0.34 : -0.34;
  s.pvx = 0; s.pvz = 0;
  s.m[0].x = 0; s.m[0].z = 0.70; s.m[0].vx = 0; s.m[0].vz = 0;
  s.m[1].x = 0; s.m[1].z = -0.70; s.m[1].vx = 0; s.m[1].vz = 0;
  s.t[0].active = false; s.t[1].active = false;
  s.rallyHits = 0; s.heat = 0; s.hitCool[0] = 0; s.hitCool[1] = 0;
  s.pinchTimer = 0; s.cornerTimer = 0; s.idleTimer = 0;
  s.aiTimer = 0; s.aiX = 0; s.aiZ = -0.68; s.aiAttack = false;
  clearTrail(s);
}

export function createMatch(players: 1 | 2, level: LevelId, table: TableId, seed: number, teaching = false): MatchState {
  const s: MatchState = {
    players, level, table, teaching,
    px: 0, pz: 0, pvx: 0, pvz: 0,
    m: [{ x: 0, z: 0.70, vx: 0, vz: 0 }, { x: 0, z: -0.70, vx: 0, vz: 0 }],
    t: [{ active: false, x: 0, z: 0.70 }, { active: false, x: 0, z: -0.70 }],
    score0: 0, score1: 0, server: 0, lastGoal: 0, goalPause: 0,
    rallyHits: 0, longestRally: 0, heat: 0, hitCool: [0, 0],
    pinchTimer: 0, cornerTimer: 0, idleTimer: 0,
    aiTimer: 0, aiX: 0, aiZ: -0.68, aiAttack: false,
    rng: (seed | 0) || 1, accum: 0, time: 0, maxPinch: 0, maxCorner: 0,
    trailX: new Float32Array(TRAIL_LEN), trailZ: new Float32Array(TRAIL_LEN), trailHead: 0, trailTimer: 0,
    ringTimer: 0, ringX: 0, ringZ: 0, goalGlow0: 0, goalGlow1: 0,
  };
  resetRally(s, 'center');
  return s;
}

export function applyTutorialScene(s: MatchState, scene: string): void {
  s.teaching = true;
  resetRally(s, 'center');
  if (scene === 'tut-move') { s.px = 0; s.pz = 0.25; }
  else if (scene === 'tut-hit') { s.px = 0; s.pz = 0.44; }
  else if (scene === 'tut-goal') { s.px = 0; s.pz = 0.42; s.m[1].x = 0.38; s.m[1].z = -0.78; }
}

/** Predicts where the puck crosses targetZ using up to maxBounces wall reflections. */
export function predictCrossX(px: number, pz: number, vx: number, vz: number, targetZ: number, maxBounces: number): number | null {
  if (Math.abs(vz) < 0.04) return null;
  const t = (targetZ - pz) / vz;
  if (t <= 0 || t > 3.5) return null;
  const span = HW - PUCK_R;
  let x = px + vx * t;
  let bounces = 0;
  while (x > span || x < -span) {
    bounces++;
    if (bounces > maxBounces) return Math.max(-span, Math.min(span, x));
    if (x > span) x = 2 * span - x;
    else if (x < -span) x = -2 * span - x;
  }
  return x;
}

function updateAI(s: MatchState, dt: number): void {
  if (s.players === 2 || s.teaching) return;
  const cfg = LEVELS[s.level];
  s.aiTimer -= dt;
  if (s.aiTimer <= 0) {
    s.aiTimer = cfg.react;
    const jitter = (nextRand(s) * 2 - 1) * cfg.jitter;
    const guardZ = s.level === 'facile' ? -0.79 : s.level === 'moyen' ? -0.69 : -0.66;
    const coming = s.pvz < -0.08 && s.pz < 0.6;
    const predX = coming ? predictCrossX(s.px, s.pz, s.pvx, s.pvz, guardZ, cfg.bounces) : null;

    if (s.level === 'facile') {
      s.aiAttack = s.pz < -0.50 && Math.abs(s.px) < 0.28 && s.pvz < 0.3;
      if (s.aiAttack) { s.aiX = s.px + jitter * 0.6; s.aiZ = s.pz - 0.02; }
      else { s.aiX = Math.max(-0.34, Math.min(0.34, s.px * 0.72 + jitter)); s.aiZ = guardZ; }
    } else if (s.level === 'moyen') {
      const inReach = s.pz < -0.24 && s.pz > -0.82 && (s.pvz > -0.9 || Math.abs(s.pvx) < 0.5);
      s.aiAttack = inReach;
      if (inReach) {
        const aimSide = s.m[0].x >= 0 ? -0.14 : 0.14;
        const dx = aimSide - s.px, dz = HL - s.pz;
        const len = Math.hypot(dx, dz) || 1;
        s.aiX = s.px - (dx / len) * 0.05 + jitter * 0.5;
        s.aiZ = s.pz - (dz / len) * 0.05;
      } else {
        s.aiX = Math.max(-0.38, Math.min(0.38, (predX ?? s.px * 0.55) + jitter));
        s.aiZ = guardZ;
      }
    } else {
      const canStrike = s.pz < -0.03 && s.pz > -0.82 && s.pvz < 0.45;
      s.aiAttack = canStrike;
      if (canStrike) {
        const useBank = Math.abs(s.m[0].x - s.px) < 0.16;
        const aimX = useBank ? (s.px >= 0 ? HW * 1.45 : -HW * 1.45) : (s.m[0].x >= 0 ? -GOAL_HALF_W + 0.06 : GOAL_HALF_W - 0.06);
        const dx = aimX - s.px, dz = HL - s.pz;
        const len = Math.hypot(dx, dz) || 1;
        s.aiX = s.px - (dx / len) * 0.045 + jitter * 0.35;
        s.aiZ = Math.min(-MALLET_R - 0.01, s.pz - (dz / len) * 0.045);
        if (Math.hypot(s.m[1].x - s.px, s.m[1].z - s.pz) < 0.19 && s.m[1].z < s.pz) {
          s.aiX = s.px + (dx / len) * 0.12;
          s.aiZ = Math.min(-MALLET_R - 0.01, s.pz + 0.14);
        }
      } else {
        const guardTarget = predX ?? s.px * 0.42;
        s.aiX = Math.max(-0.38, Math.min(0.38, guardTarget + jitter));
        s.aiZ = guardZ;
      }
    }
  }
  const [tx, tz] = clampMallet(1, s.aiX, s.aiZ);
  s.t[1].active = true; s.t[1].x = tx; s.t[1].z = tz;
}

function moveMallet(s: MatchState, side: Side, dt: number): void {
  const m = s.m[side], t = s.t[side];
  if (!t.active) {
    m.vx *= 0.85; m.vz *= 0.85;
    if (Math.hypot(m.vx, m.vz) < 0.005) { m.vx = 0; m.vz = 0; }
    return;
  }
  const [tx, tz] = clampMallet(side, t.x, t.z);
  const dx = tx - m.x, dz = tz - m.z;
  const dist = Math.hypot(dx, dz);
  const gain = side === 1 && s.players === 1 ? LEVELS[s.level].gain : 28;
  const want = Math.min(MALLET_MAX_SPEED, dist * gain);
  if (dist > 0.0002) {
    const step = Math.min(dist, want * dt);
    m.vx = (dx / dist) * (step / dt);
    m.vz = (dz / dist) * (step / dt);
    m.x += (dx / dist) * step;
    m.z += (dz / dist) * step;
  } else { m.vx = 0; m.vz = 0; }
  const [fx, fz] = clampMallet(side, m.x, m.z);
  m.x = fx; m.z = fz;
}

function resolvePost(s: MatchState, cx: number, cz: number, ev: StepEvents): void {
  const dx = s.px - cx, dz = s.pz - cz;
  const dist = Math.hypot(dx, dz);
  const minD = PUCK_R + POST_R;
  if (dist >= minD || dist < 1e-6) return;
  const nx = dx / dist, nz = dz / dist;
  s.px = cx + nx * minD; s.pz = cz + nz * minD;
  const vn = s.pvx * nx + s.pvz * nz;
  if (vn < 0) {
    s.pvx -= (1 + RAIL_RESTITUTION) * vn * nx;
    s.pvz -= (1 + RAIL_RESTITUTION) * vn * nz;
    const f = Math.min(1, -vn / BASE_MAX_PUCK_SPEED);
    if (f > ev.railForce) { ev.railForce = f; ev.railX = s.px; ev.railZ = s.pz; }
  }
}

function resolveRails(s: MatchState, ev: StepEvents): -1 | 0 | 1 {
  const maxX = HW - PUCK_R, maxZ = HL - PUCK_R;
  const cX = HW - CORNER_R, cZ = HL - CORNER_R;
  const hitRail = (vn: number) => {
    const f = Math.min(1, Math.abs(vn) / BASE_MAX_PUCK_SPEED);
    if (f > ev.railForce) { ev.railForce = f; ev.railX = s.px; ev.railZ = s.pz; }
  };

  if (Math.abs(s.px) > cX && Math.abs(s.pz) > cZ) {
    const ccx = Math.sign(s.px) * cX, ccz = Math.sign(s.pz) * cZ;
    const dx = s.px - ccx, dz = s.pz - ccz;
    const d = Math.hypot(dx, dz);
    const lim = CORNER_R - PUCK_R;
    if (d > lim && d > 1e-6) {
      const nx = -dx / d, nz = -dz / d;
      s.px = ccx - nx * lim; s.pz = ccz - nz * lim;
      const vn = s.pvx * nx + s.pvz * nz;
      if (vn < 0) {
        s.pvx -= (1 + RAIL_RESTITUTION) * vn * nx;
        s.pvz -= (1 + RAIL_RESTITUTION) * vn * nz;
        hitRail(vn);
      }
    }
  }

  if (s.px > maxX) { s.px = maxX; if (s.pvx > 0) { hitRail(s.pvx); s.pvx = -s.pvx * RAIL_RESTITUTION; } }
  else if (s.px < -maxX) { s.px = -maxX; if (s.pvx < 0) { hitRail(s.pvx); s.pvx = -s.pvx * RAIL_RESTITUTION; } }

  if (Math.abs(s.pz) > HL - PUCK_R) {
    resolvePost(s, -GOAL_HALF_W, s.pz > 0 ? HL : -HL, ev);
    resolvePost(s, GOAL_HALF_W, s.pz > 0 ? HL : -HL, ev);
    if (Math.abs(s.px) < GOAL_HALF_W - PUCK_R * 0.15) {
      const slotX = GOAL_HALF_W - PUCK_R;
      if (s.px > slotX && s.pz > HL - PUCK_R * 0.4) { s.px = slotX; s.pvx = -Math.abs(s.pvx) * 0.6; }
      else if (s.px < -slotX && s.pz < -HL + PUCK_R * 0.4) { s.px = -slotX; s.pvx = Math.abs(s.pvx) * 0.6; }
      if (s.pz <= -HL - PUCK_R * 0.28) return 0; // player 0 scored in top slot
      if (s.pz >= HL + PUCK_R * 0.28) return 1; // player 1 scored in bottom slot
      return -1;
    }
  }
  if (s.pz > maxZ) { s.pz = maxZ; if (s.pvz > 0) { hitRail(s.pvz); s.pvz = -s.pvz * RAIL_RESTITUTION; } }
  else if (s.pz < -maxZ) { s.pz = -maxZ; if (s.pvz < 0) { hitRail(s.pvz); s.pvz = -s.pvz * RAIL_RESTITUTION; } }
  return -1;
}

function resolveMallet(s: MatchState, side: Side, ev: StepEvents): boolean {
  const m = s.m[side];
  const dx = s.px - m.x, dz = s.pz - m.z;
  const dist = Math.hypot(dx, dz);
  const minD = PUCK_R + MALLET_R;
  if (dist >= minD) return false;
  let nx = dist > 1e-6 ? dx / dist : 0;
  let nz = dist > 1e-6 ? dz / dist : (side === 0 ? -1 : 1);
  s.px = m.x + nx * (minD + 0.0006);
  s.pz = m.z + nz * (minD + 0.0006);
  const rvx = s.pvx - m.vx, rvz = s.pvz - m.vz;
  const vn = rvx * nx + rvz * nz;
  if (vn < 0) {
    const j = -(1 + MALLET_RESTITUTION) * vn;
    s.pvx += j * nx; s.pvz += j * nz;
    const tx = -nz, tz = nx;
    const vt = rvx * tx + rvz * tz;
    s.pvx -= vt * 0.1 * tx; s.pvz -= vt * 0.1 * tz;
    const f = Math.min(1, Math.max(0.18, -vn / BASE_MAX_PUCK_SPEED));
    if (f > ev.hitForce) ev.hitForce = f;
    if (s.hitCool[side] <= 0) {
      s.hitCool[side] = 0.065;
      s.rallyHits++;
      if (s.rallyHits > s.longestRally) s.longestRally = s.rallyHits;
      if (s.rallyHits >= HOT_START_HITS) {
        const nextHeat = Math.min(MAX_HEAT, 1 + Math.floor((s.rallyHits - HOT_START_HITS) / HOT_STEP_HITS));
        if (nextHeat > s.heat) {
          s.heat = nextHeat;
          s.pvx *= 1.06; s.pvz *= 1.06;
          ev.hotUp = true;
        }
      }
    }
  }
  const nearRail = Math.abs(s.px) > HW - PUCK_R - 0.018 || Math.abs(s.pz) > HL - PUCK_R - 0.018;
  if (nearRail) {
    s.pvx += -Math.sign(s.px || 1) * 0.25;
    s.pvz += -Math.sign(s.pz || 1) * 0.25;
  }
  const cap = maxPuckSpeedOf(s.heat);
  const spd = Math.hypot(s.pvx, s.pvz);
  if (spd > cap) { s.pvx = (s.pvx / spd) * cap; s.pvz = (s.pvz / spd) * cap; }
  return true;
}

export function stepPhysics(s: MatchState, dt: number, ev: StepEvents): void {
  if (s.hitCool[0] > 0) s.hitCool[0] -= dt;
  if (s.hitCool[1] > 0) s.hitCool[1] -= dt;
  updateAI(s, dt);
  moveMallet(s, 0, dt);
  moveMallet(s, 1, dt);

  const speed = Math.hypot(s.pvx, s.pvz);
  const sub = Math.min(12, Math.max(1, Math.ceil((speed * dt) / (PUCK_R * 0.18))));
  const h = dt / sub;
  let touching = false;
  for (let i = 0; i < sub; i++) {
    s.px += s.pvx * h;
    s.pz += s.pvz * h;
    if (resolveMallet(s, 0, ev)) touching = true;
    if (resolveMallet(s, 1, ev)) touching = true;
    const scored = resolveRails(s, ev);
    if (scored !== -1) { ev.goal = scored; break; }
  }
  if (ev.goal !== -1) return;

  s.pvx *= PUCK_DRAG; s.pvz *= PUCK_DRAG;
  const cap = maxPuckSpeedOf(s.heat);
  const endSpd = Math.hypot(s.pvx, s.pvz);
  if (endSpd > cap) { s.pvx = (s.pvx / endSpd) * cap; s.pvz = (s.pvz / endSpd) * cap; }

  const nearRail = Math.abs(s.px) > HW - PUCK_R - 0.025 || Math.abs(s.pz) > HL - PUCK_R - 0.025;
  if (touching && nearRail) {
    s.pinchTimer += dt;
    if (s.pinchTimer > s.maxPinch) s.maxPinch = s.pinchTimer;
    if (s.pinchTimer >= 0.35) {
      s.px += -Math.sign(s.px || 1) * 0.03;
      s.pz += -Math.sign(s.pz || 1) * 0.03;
      s.pvx = -Math.sign(s.px || 1) * 0.75;
      s.pvz = -Math.sign(s.pz || 1) * 0.55;
      s.pinchTimer = 0;
    }
  } else { s.pinchTimer = 0; }

  const inCorner = Math.abs(s.px) > HW - 0.22 && Math.abs(s.pz) > HL - 0.26;
  if (inCorner && endSpd < 0.30) {
    s.cornerTimer += dt;
    if (s.cornerTimer > s.maxCorner) s.maxCorner = s.cornerTimer;
    if (s.cornerTimer >= 1.4) {
      const zBias = s.score0 < s.score1 ? 1 : s.score1 < s.score0 ? -1 : -Math.sign(s.pz || 1);
      s.pvx += -Math.sign(s.px || 1) * 0.65;
      s.pvz += zBias * 0.75;
      s.cornerTimer = 0;
    }
  } else { s.cornerTimer = 0; }

  if (!s.teaching && endSpd < 0.08) {
    s.idleTimer += dt;
    if (s.idleTimer >= 1.45) {
      const zDir = s.pz >= -0.05 ? -1 : 1;
      s.pvx += (s.px > 0 ? -0.18 : 0.18);
      s.pvz += zDir * 0.65;
      s.idleTimer = 0;
    }
  } else { s.idleTimer = 0; }
}

export function advanceMatch(s: MatchState, dt: number, ev: StepEvents): void {
  ev.hitForce = 0; ev.railForce = 0; ev.goal = -1; ev.hotUp = false;
  s.time += dt;
  if (s.ringTimer > 0) s.ringTimer = Math.max(0, s.ringTimer - dt);
  if (s.goalGlow0 > 0) s.goalGlow0 = Math.max(0, s.goalGlow0 - dt);
  if (s.goalGlow1 > 0) s.goalGlow1 = Math.max(0, s.goalGlow1 - dt);
  if (s.goalPause > 0) {
    s.goalPause -= dt;
    if (s.goalPause <= 0) { s.goalPause = 0; resetRally(s, s.server); }
    return;
  }
  s.accum += Math.min(dt, MAX_SUBSTEPS * PHYS_DT);
  const steps = Math.min(MAX_SUBSTEPS, Math.floor(s.accum / PHYS_DT));
  s.accum -= steps * PHYS_DT;
  if (s.accum > MAX_SUBSTEPS * PHYS_DT) s.accum = 0;
  for (let i = 0; i < steps; i++) {
    stepPhysics(s, PHYS_DT, ev);
    if (ev.goal !== -1) {
      s.lastGoal = ev.goal;
      if (ev.goal === 0) { s.score0++; s.server = 1; s.goalGlow1 = GOAL_QUIET_S; }
      else { s.score1++; s.server = 0; s.goalGlow0 = GOAL_QUIET_S; }
      s.goalPause = GOAL_QUIET_S;
      s.heat = 0; s.rallyHits = 0;
      clearTrail(s);
      break;
    }
  }
  if (ev.railForce > 0.12) { s.ringTimer = 0.28; s.ringX = ev.railX; s.ringZ = ev.railZ; }
  s.trailTimer += dt;
  if (s.trailTimer >= 0.016) {
    s.trailTimer = 0;
    s.trailHead = (s.trailHead + 1) % TRAIL_LEN;
    s.trailX[s.trailHead] = s.px;
    s.trailZ[s.trailHead] = s.pz;
  }
}

const trunc3 = (v: number): number => (Number.isFinite(v) ? (Math.trunc(v * 1000) / 1000) || 0 : 0);
const NUM_RE = /^-?\d{1,2}(?:\.\d{1,3})?$/;

function parseNum(s: string): number | null {
  if (!NUM_RE.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseLive(p: readonly string[]): SavedLive | null {
  if (p.length !== 23 && p.length !== 24) return null;
  if (!/^[0-6]$/.test(p[22])) return null;
  const heat = Number(p[22]);
  if (heat > MAX_HEAT) return null;
  let rallyHits = 0;
  if (p.length === 24) {
    if (!/^\d{1,4}$/.test(p[23])) return null;
    rallyHits = Number(p[23]);
  }
  const px = parseNum(p[9]), pz = parseNum(p[10]), pvx = parseNum(p[11]), pvz = parseNum(p[12]);
  const m0x = parseNum(p[13]), m0z = parseNum(p[14]), m0vx = parseNum(p[15]), m0vz = parseNum(p[16]);
  const m1x = parseNum(p[17]), m1z = parseNum(p[18]), m1vx = parseNum(p[19]), m1vz = parseNum(p[20]);
  const goalPause = parseNum(p[21]);
  if (
    px === null || pz === null || pvx === null || pvz === null ||
    m0x === null || m0z === null || m0vx === null || m0vz === null ||
    m1x === null || m1z === null || m1vx === null || m1vz === null ||
    goalPause === null
  ) return null;
  if (Math.abs(px) > HW || Math.abs(pz) > HL + PUCK_R) return null;
  if (Math.abs(m0x) > HW - MALLET_R || m0z < MALLET_R || m0z > HL - MALLET_R) return null;
  if (Math.abs(m1x) > HW - MALLET_R || m1z > -MALLET_R || m1z < -HL + MALLET_R) return null;
  if (goalPause < 0 || goalPause > GOAL_QUIET_S) return null;
  const maxPuck = goalPause > 0 ? maxPuckSpeedOf(MAX_HEAT) : maxPuckSpeedOf(heat);
  if (Math.hypot(pvx, pvz) > maxPuck + 0.001) return null;
  if (Math.hypot(m0vx, m0vz) > MALLET_MAX_SPEED + 0.001) return null;
  if (Math.hypot(m1vx, m1vz) > MALLET_MAX_SPEED + 0.001) return null;
  return { px, pz, pvx, pvz, m0x, m0z, m0vx, m0vz, m1x, m1z, m1vx, m1vz, goalPause, heat, rallyHits };
}

export function encodeMatch(s: MatchState): string {
  return [
    '1', String(s.players), LEVELS[s.level].code, TABLES[s.table],
    String(s.score0), String(s.score1), String(s.server),
    String(s.longestRally), (s.rng >>> 0).toString(36),
    String(trunc3(s.px)), String(trunc3(s.pz)), String(trunc3(s.pvx)), String(trunc3(s.pvz)),
    String(trunc3(s.m[0].x)), String(trunc3(s.m[0].z)), String(trunc3(s.m[0].vx)), String(trunc3(s.m[0].vz)),
    String(trunc3(s.m[1].x)), String(trunc3(s.m[1].z)), String(trunc3(s.m[1].vx)), String(trunc3(s.m[1].vz)),
    String(Math.max(0, Math.min(GOAL_QUIET_S, trunc3(s.goalPause)))),
    String(Math.max(0, Math.min(MAX_HEAT, Math.trunc(s.heat)))),
    String(Math.max(0, Math.min(9999, Math.trunc(s.rallyHits)))),
  ].join('|');
}

export function decodeMatch(text: string | undefined): SavedMatch | null {
  if (!text || text.length > 2000) return null;
  const p = text.split('|');
  if (p.length < 9 || p[0] !== '1') return null;
  if (p[1] !== '1' && p[1] !== '2') return null;
  const level: LevelId | null = p[2] === 'f' ? 'facile' : p[2] === 'm' ? 'moyen' : p[2] === 'd' ? 'difficile' : null;
  const table: TableId | null = p[3] === 'g' ? 'glace' : p[3] === 'l' ? 'laiton' : p[3] === 'n' ? 'neon' : null;
  if (!level || !table) return null;
  if (!/^[0-6]$/.test(p[4]) || !/^[0-6]$/.test(p[5]) || (p[6] !== '0' && p[6] !== '1')) return null;
  if (!/^\d{1,4}$/.test(p[7]) || !/^[0-9a-z]{1,8}$/.test(p[8])) return null;
  const rng = parseInt(p[8], 36);
  if (!Number.isSafeInteger(rng) || rng < 1) return null;
  return {
    players: Number(p[1]) as 1 | 2, level, table,
    score0: Number(p[4]), score1: Number(p[5]), server: Number(p[6]) as Side,
    longestRally: Number(p[7]), rng,
    live: p.length === 9 ? null : parseLive(p),
  };
}

export function decodeProgress(text: string | undefined): ProgressStats {
  const empty: ProgressStats = { wins: 0, losses: 0, bestRally: 0 };
  if (!text) return empty;
  const p = text.split('|');
  if (p.length !== 4 || p[0] !== '1') return empty;
  if (!/^\d{1,6}$/.test(p[1]) || !/^\d{1,6}$/.test(p[2]) || !/^\d{1,5}$/.test(p[3])) return empty;
  return { wins: Number(p[1]), losses: Number(p[2]), bestRally: Number(p[3]) };
}

export function encodeProgress(st: ProgressStats): string {
  return ['1', String(Math.max(0, Math.round(st.wins))), String(Math.max(0, Math.round(st.losses))), String(Math.max(0, Math.round(st.bestRally)))].join('|');
}
