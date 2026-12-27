/** Pure Ackermann steering rules, SAT collisions, stage definitions, saves and progress. Zero DOM, zero GL. */

export const DT = 1 / 60;
export const MAX_STEER = (36 * Math.PI) / 180;
export const HALF_STEER = MAX_STEER / 2;
export const WHEEL_SLEW = 3.0; // rad/s (reaches 18 deg in 7 ticks, 36 deg in 13 ticks)
export const HOLD_SLEW = 2.4; // rad/s when holding steering continuously
export const MAX_FWD = 5.2;
export const MAX_REV = -3.8;
export const ACCEL_FWD = 4.6;
export const ACCEL_REV = 3.8;
export const BRAKE_DECEL = 9.0;

/** Pulse driving (single tap on Forward / Reverse button): exactly 0.600 m in 18 ticks (0.300 s). */
export const PULSE_TICKS = 12;
export const PULSE_SPEED = 3.0;
export const PULSE_ACCEL = 30.0; // 0.5 m/s per tick -> 6 ramp + 6 cruise + 6 brake = 0.600 m!
const PULSE_BRAKE_DISTANCE = PULSE_SPEED * (PULSE_SPEED / PULSE_ACCEL - DT) / 2;
const PULSE_DISTANCE = PULSE_SPEED * PULSE_TICKS * DT;
const DISTANCE_EPSILON = 1e-9;

export const PARK_SPEED = 0.08;
export const PARK_HOLD = 0.45;
export const GEAR_MIN_DIST = 0.25;
export const ROUND_STAGES = 3;
export const STAGES_PER_LEVEL = 4;
export const QUAY_HALF_W = 7.2;
export const QUAY_HALF_D = 4.8;

export type LevelId = 'facile' | 'moyen' | 'difficile';
export type VehicleId = 'epingle' | 'grande' | 'bourrasque';
export type ObstacleKind = 'bollard' | 'kerb' | 'car' | 'wall';

export interface VehicleSpec {
  readonly id: VehicleId;
  readonly wheelbase: number;
  readonly width: number;
  readonly frontOverhang: number;
  readonly rearOverhang: number;
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly centerOffset: number;
  readonly maxSteer: number;
}

function makeVehicle(id: VehicleId, wheelbase: number, width: number, frontOverhang: number, rearOverhang: number): VehicleSpec {
  const total = wheelbase + frontOverhang + rearOverhang;
  return {
    id,
    wheelbase,
    width,
    frontOverhang,
    rearOverhang,
    halfWidth: width / 2,
    halfLength: total / 2,
    centerOffset: (wheelbase + frontOverhang - rearOverhang) / 2,
    maxSteer: MAX_STEER,
  };
}

export const VEHICLES: Readonly<Record<VehicleId, VehicleSpec>> = {
  epingle: makeVehicle('epingle', 2.55, 1.74, 0.75, 0.65),
  grande: makeVehicle('grande', 2.95, 1.84, 0.85, 0.8),
  bourrasque: makeVehicle('bourrasque', 3.1, 1.92, 0.9, 0.85),
};

export interface Pose {
  x: number;
  z: number;
  theta: number;
}

export interface BerthDef {
  readonly cx: number;
  readonly cz: number;
  readonly theta: number;
  readonly length: number;
  readonly width: number;
  readonly orientation: 'any' | 'exact';
}

export type Obstacle =
  | { readonly kind: 'bollard'; readonly x: number; readonly z: number; readonly radius: number }
  | { readonly kind: 'kerb' | 'wall'; readonly cx: number; readonly cz: number; readonly theta: number; readonly length: number; readonly width: number }
  | { readonly kind: 'car'; readonly cx: number; readonly cz: number; readonly theta: number; readonly length: number; readonly width: number; readonly tint: number };

export interface HintGhost {
  readonly x: number;
  readonly z: number;
  readonly theta: number;
  readonly delta: number;
}

export interface StageDef {
  readonly index: number;
  readonly nameIndex: number;
  readonly level: LevelId;
  readonly vehicle: VehicleId;
  readonly par: number;
  readonly start: Pose;
  readonly berth: BerthDef;
  readonly obstacles: readonly Obstacle[];
  readonly hint: HintGhost;
}

export const LEVELS: readonly LevelId[] = ['facile', 'moyen', 'difficile'];

export function isLevelId(value: string): value is LevelId {
  return value === 'facile' || value === 'moyen' || value === 'difficile';
}

export const LEVEL_TOLERANCE: Readonly<Record<LevelId, number>> = {
  facile: (8 * Math.PI) / 180,
  moyen: (6.5 * Math.PI) / 180,
  difficile: (5 * Math.PI) / 180,
};

export const LEVEL_GUIDE_LENGTH: Readonly<Record<LevelId, number>> = {
  facile: 4.2,
  moyen: 1.8,
  difficile: 0,
};

/** Perimeter granite walls framing the quay (inner face at ±7.2 x ±4.8). */
const PERIMETER: readonly Obstacle[] = [
  { kind: 'wall', cx: 0, cz: -5.05, theta: 0, length: 15.4, width: 0.5 },
  { kind: 'wall', cx: 0, cz: 5.05, theta: 0, length: 15.4, width: 0.5 },
  { kind: 'wall', cx: -7.45, cz: 0, theta: 0, length: 0.5, width: 10.6 },
  { kind: 'wall', cx: 7.45, cz: 0, theta: 0, length: 0.5, width: 10.6 },
];

export const STAGES: readonly StageDef[] = [
  // --- FACILE (Épingle, L = 2.55, R_min = 3.5098 m) ---
  {
    index: 0, nameIndex: 0, level: 'facile', vehicle: 'epingle', par: 1,
    start: { x: -5.2, z: -1.0, theta: 0 },
    berth: { cx: 1.71, cz: 0.58, theta: 0, length: 5.4, width: 2.8, orientation: 'any' },
    obstacles: [
      { kind: 'car', cx: 2.0, cz: -2.35, theta: 0, length: 3.6, width: 1.72, tint: 0 },
      { kind: 'bollard', x: -1.2, z: 2.25, radius: 0.18 },
      { kind: 'bollard', x: 4.75, z: 2.25, radius: 0.18 },
      { kind: 'bollard', x: 4.75, z: -1.05, radius: 0.18 },
      ...PERIMETER,
    ],
    hint: { x: -2.98, z: -0.21, theta: 0.6838, delta: -MAX_STEER },
  },
  {
    index: 1, nameIndex: 1, level: 'facile', vehicle: 'epingle', par: 1,
    start: { x: 3.1, z: -1.45, theta: 0 },
    berth: { cx: -0.92, cz: 0.96, theta: 0, length: 5.0, width: 2.8, orientation: 'any' },
    obstacles: [
      { kind: 'car', cx: -5.15, cz: 0.96, theta: 0, length: 3.4, width: 1.72, tint: 1 },
      { kind: 'car', cx: 4.55, cz: 0.96, theta: 0, length: 3.4, width: 1.72, tint: 0 },
      { kind: 'bollard', x: -3.2, z: 2.85, radius: 0.18 },
      { kind: 'bollard', x: -0.9, z: 2.85, radius: 0.18 },
      { kind: 'bollard', x: 1.4, z: 2.85, radius: 0.18 },
      ...PERIMETER,
    ],
    hint: { x: 0.45, z: -0.24, theta: -0.8548, delta: -MAX_STEER },
  },
  {
    index: 2, nameIndex: 2, level: 'facile', vehicle: 'epingle', par: 1,
    start: { x: 2.9, z: 1.55, theta: 0 },
    berth: { cx: -0.57, cz: -0.57, theta: Math.PI / 2, length: 5.4, width: 2.8, orientation: 'exact' },
    obstacles: [
      { kind: 'car', cx: 4.1, cz: -2.2, theta: Math.PI / 2, length: 3.4, width: 1.72, tint: 2 },
      { kind: 'bollard', x: 1.4, z: -0.65, radius: 0.18 },
      { kind: 'bollard', x: -2.75, z: -0.55, radius: 0.18 },
      { kind: 'bollard', x: -2.75, z: -3.25, radius: 0.18 },
      { kind: 'bollard', x: 1.4, z: -3.25, radius: 0.18 },
      ...PERIMETER,
    ],
    hint: { x: -0.61, z: -1.85, theta: Math.PI / 2, delta: -MAX_STEER },
  },
  {
    index: 3, nameIndex: 3, level: 'facile', vehicle: 'epingle', par: 1,
    start: { x: -4.6, z: 1.8, theta: 0 },
    berth: { cx: 3.77, cz: -0.61, theta: 0, length: 5.4, width: 2.8, orientation: 'any' },
    obstacles: [
      { kind: 'car', cx: -3.8, cz: -1.8, theta: 0, length: 3.4, width: 1.72, tint: 1 },
      { kind: 'kerb', cx: 2.2, cz: 2.6, theta: 0, length: 3.6, width: 0.7 },
      { kind: 'bollard', x: 1.1, z: -2.55, radius: 0.18 },
      { kind: 'bollard', x: 6.55, z: -2.55, radius: 0.18 },
      { kind: 'bollard', x: 6.55, z: 1.35, radius: 0.18 },
      ...PERIMETER,
    ],
    hint: { x: -0.15, z: 0.59, theta: -0.8548, delta: MAX_STEER },
  },

  // --- MOYEN (Grande Route, L = 2.95, R_min = 4.06 m) ---
  {
    index: 4, nameIndex: 4, level: 'moyen', vehicle: 'grande', par: 2,
    start: { x: 2.4, z: -1.7, theta: 0 },
    berth: { cx: -1.35, cz: 1.55, theta: 0, length: 5.6, width: 2.9, orientation: 'any' },
    obstacles: [
      { kind: 'car', cx: -5.5, cz: 1.55, theta: 0, length: 3.4, width: 1.76, tint: 0 },
      { kind: 'car', cx: 4.3, cz: 1.55, theta: 0, length: 3.6, width: 1.76, tint: 2 },
      { kind: 'bollard', x: -3.0, z: 3.5, radius: 0.18 },
      { kind: 'bollard', x: 0.4, z: 3.5, radius: 0.18 },
      { kind: 'kerb', cx: -4.2, cz: -3.6, theta: 0, length: 3.8, width: 0.6 },
      ...PERIMETER,
    ],
    hint: { x: -0.2, z: 0.1, theta: -0.62, delta: -MAX_STEER },
  },
  {
    index: 5, nameIndex: 5, level: 'moyen', vehicle: 'grande', par: 2,
    start: { x: -4.6, z: -1.8, theta: 0 },
    berth: { cx: -0.4, cz: 2.1, theta: Math.PI, length: 5.6, width: 2.9, orientation: 'exact' },
    obstacles: [
      { kind: 'kerb', cx: 5.4, cz: -2.2, theta: 0, length: 1.2, width: 3.2 },
      { kind: 'bollard', x: 3.2, z: -0.2, radius: 0.18 },
      { kind: 'bollard', x: -3.8, z: 3.6, radius: 0.18 },
      { kind: 'bollard', x: 3.0, z: 3.6, radius: 0.18 },
      ...PERIMETER,
    ],
    hint: { x: 0.2, z: -1.2, theta: 0.42, delta: MAX_STEER },
  },
  {
    index: 6, nameIndex: 6, level: 'moyen', vehicle: 'grande', par: 2,
    start: { x: 2.6, z: 2.0, theta: 0 },
    berth: { cx: -1.8, cz: -1.1, theta: Math.PI / 2, length: 5.6, width: 2.9, orientation: 'exact' },
    obstacles: [
      { kind: 'car', cx: 2.4, cz: -2.1, theta: Math.PI / 2, length: 3.8, width: 1.76, tint: 1 },
      { kind: 'bollard', x: 0.3, z: -0.6, radius: 0.18 },
      { kind: 'bollard', x: -3.9, z: -0.6, radius: 0.18 },
      { kind: 'bollard', x: -3.9, z: -3.6, radius: 0.18 },
      { kind: 'kerb', cx: 5.2, cz: 3.6, theta: 0, length: 3.0, width: 0.6 },
      ...PERIMETER,
    ],
    hint: { x: -1.6, z: -1.6, theta: Math.PI / 2, delta: 0 },
  },
  {
    index: 7, nameIndex: 7, level: 'moyen', vehicle: 'grande', par: 2,
    start: { x: -5.2, z: 2.0, theta: 0 },
    berth: { cx: 3.4, cz: -1.5, theta: 0, length: 5.6, width: 2.9, orientation: 'any' },
    obstacles: [
      { kind: 'kerb', cx: -1.4, cz: -0.4, theta: 0, length: 2.0, width: 0.8 },
      { kind: 'bollard', x: -0.4, z: 3.4, radius: 0.18 },
      { kind: 'bollard', x: 2.0, z: 2.4, radius: 0.18 },
      { kind: 'car', cx: -4.2, cz: -2.3, theta: 0, length: 3.6, width: 1.76, tint: 0 },
      { kind: 'bollard', x: 6.4, z: -3.3, radius: 0.18 },
      ...PERIMETER,
    ],
    hint: { x: -0.6, z: 1.5, theta: -0.45, delta: MAX_STEER },
  },

  // --- DIFFICILE (Bourrasque, L = 3.10, R_min = 4.27 m, zero scrape) ---
  {
    index: 8, nameIndex: 8, level: 'difficile', vehicle: 'bourrasque', par: 2,
    start: { x: 2.3, z: -1.9, theta: 0 },
    berth: { cx: -1.6, cz: 1.65, theta: 0, length: 5.8, width: 2.95, orientation: 'any' },
    obstacles: [
      { kind: 'car', cx: -5.65, cz: 1.65, theta: 0, length: 3.2, width: 1.8, tint: 2 },
      { kind: 'car', cx: 4.35, cz: 1.65, theta: 0, length: 3.6, width: 1.8, tint: 0 },
      { kind: 'bollard', x: -3.4, z: 3.65, radius: 0.18 },
      { kind: 'bollard', x: 0.4, z: 3.65, radius: 0.18 },
      { kind: 'bollard', x: 5.8, z: -3.3, radius: 0.18 },
      ...PERIMETER,
    ],
    hint: { x: -0.2, z: 0.0, theta: -0.6, delta: -MAX_STEER },
  },
  {
    index: 9, nameIndex: 9, level: 'difficile', vehicle: 'bourrasque', par: 2,
    start: { x: -5.2, z: -2.0, theta: 0 },
    berth: { cx: 3.2, cz: 1.35, theta: Math.PI / 2, length: 5.8, width: 2.95, orientation: 'exact' },
    obstacles: [
      { kind: 'kerb', cx: -1.5, cz: 1.6, theta: 0, length: 2.4, width: 0.85 },
      { kind: 'car', cx: -4.8, cz: 2.5, theta: 0, length: 3.4, width: 1.8, tint: 1 },
      { kind: 'bollard', x: 1.0, z: 0.2, radius: 0.18 },
      { kind: 'bollard', x: 5.5, z: 0.2, radius: 0.18 },
      { kind: 'bollard', x: 5.5, z: -3.1, radius: 0.18 },
      ...PERIMETER,
    ],
    hint: { x: 0.6, z: -1.4, theta: 0.55, delta: MAX_STEER },
  },
  {
    index: 10, nameIndex: 10, level: 'difficile', vehicle: 'bourrasque', par: 3,
    start: { x: -4.8, z: 1.8, theta: 0 },
    berth: { cx: -0.8, cz: -1.9, theta: Math.PI, length: 5.8, width: 2.95, orientation: 'exact' },
    obstacles: [
      { kind: 'car', cx: 5.0, cz: 2.1, theta: Math.PI / 2, length: 3.6, width: 1.8, tint: 0 },
      { kind: 'bollard', x: 2.2, z: -3.5, radius: 0.18 },
      { kind: 'bollard', x: -3.8, z: -3.5, radius: 0.18 },
      { kind: 'kerb', cx: -4.8, cz: -1.9, theta: 0, length: 1.4, width: 1.4 },
      ...PERIMETER,
    ],
    hint: { x: 0.4, z: 1.2, theta: -0.5, delta: -MAX_STEER },
  },
  {
    index: 11, nameIndex: 11, level: 'difficile', vehicle: 'bourrasque', par: 3,
    start: { x: -4.6, z: -2.0, theta: 0 },
    berth: { cx: 3.2, cz: 1.7, theta: Math.PI, length: 5.8, width: 2.95, orientation: 'exact' },
    obstacles: [
      { kind: 'car', cx: 4.5, cz: -2.1, theta: 0, length: 3.8, width: 1.8, tint: 2 },
      { kind: 'bollard', x: 0.2, z: 0.0, radius: 0.18 },
      { kind: 'bollard', x: -2.8, z: 3.4, radius: 0.18 },
      { kind: 'bollard', x: -0.6, z: 3.4, radius: 0.18 },
      { kind: 'kerb', cx: -5.4, cz: 1.8, theta: 0, length: 1.6, width: 2.0 },
      ...PERIMETER,
    ],
    hint: { x: -2.0, z: -2.5, theta: 0.35, delta: MAX_STEER },
  },
];

export function stagesOfLevel(level: LevelId): readonly StageDef[] {
  const start = level === 'facile' ? 0 : level === 'moyen' ? 4 : 8;
  return STAGES.slice(start, start + STAGES_PER_LEVEL);
}

export function pickRoundStages(level: LevelId, seed: number): number[] {
  const base = level === 'facile' ? 0 : level === 'moyen' ? 4 : 8;
  const shift = ((seed % STAGES_PER_LEVEL) + STAGES_PER_LEVEL) % STAGES_PER_LEVEL;
  return [
    base + shift,
    base + ((shift + 1) % STAGES_PER_LEVEL),
    base + ((shift + 2) % STAGES_PER_LEVEL),
  ];
}

export interface Checkpoint {
  readonly x: number;
  readonly z: number;
  readonly theta: number;
  readonly manoeuvres: number;
  readonly scrapes: number;
}

export interface Contact {
  hit: boolean;
  kind: ObstacleKind;
  nx: number;
  nz: number;
  cx: number;
  cz: number;
  depth: number;
  normalSpeed: number;
}

export interface CarState {
  x: number;
  z: number;
  theta: number;
  v: number;
  delta: number;
  targetDelta: number;
  wheelSpin: number;
  manoeuvres: number;
  scrapes: number;
  gearDir: -1 | 0 | 1;
  gearDist: number;
  parkTimer: number;
  bumpFlash: number;
  bumpX: number;
  bumpZ: number;
  bumpNx: number;
  bumpNz: number;
  bumpedStrict: boolean;
  inContact: boolean;
  lastEvent: 'none' | 'kerb' | 'bump' | 'shift' | 'parked';
  pulseDistance: number;
  pulseDir: -1 | 0 | 1;
  heldSteer: -1 | 0 | 1;
  heldDrive: -1 | 0 | 1;
  holdSteerTimer: number;
  holdDriveTimer: number;
}

export function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= 2 * Math.PI;
  while (r < -Math.PI) r += 2 * Math.PI;
  return r;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createCarState(start: Pose): CarState {
  return {
    x: start.x,
    z: start.z,
    theta: start.theta,
    v: 0,
    delta: 0,
    targetDelta: 0,
    wheelSpin: 0,
    manoeuvres: 0,
    scrapes: 0,
    gearDir: 0,
    gearDist: 0,
    parkTimer: 0,
    bumpFlash: 0,
    bumpX: 0,
    bumpZ: 0,
    bumpNx: 0,
    bumpNz: 0,
    bumpedStrict: false,
    inContact: false,
    lastEvent: 'none',
    pulseDistance: 0,
    pulseDir: 0,
    heldSteer: 0,
    heldDrive: 0,
    holdSteerTimer: 0,
    holdDriveTimer: 0,
  };
}

export function resetControls(car: CarState): void {
  car.heldSteer = 0;
  car.heldDrive = 0;
  car.holdSteerTimer = 0;
  car.holdDriveTimer = 0;
  stopDrive(car);
}

export function stopDrive(car: CarState): void {
  car.v = 0;
  stopDrivePulse(car);
}

export function isBraking(car: CarState): boolean {
  return car.heldDrive === 0 && car.pulseDistance <= PULSE_BRAKE_DISTANCE && Math.abs(car.v) > 0.05;
}

function stopDrivePulse(car: CarState): void {
  car.pulseDistance = 0;
  car.pulseDir = 0;
}

export function checkpointOf(car: CarState): Checkpoint {
  return {
    x: round3(car.x),
    z: round3(car.z),
    theta: round3(car.theta),
    manoeuvres: car.manoeuvres,
    scrapes: car.scrapes,
  };
}

export function restoreCheckpoint(car: CarState, cp: Checkpoint): void {
  car.x = cp.x;
  car.z = cp.z;
  car.theta = cp.theta;
  car.delta = 0;
  car.targetDelta = 0;
  car.gearDir = 0;
  car.gearDist = 0;
  car.parkTimer = 0;
  car.bumpFlash = 0;
  car.bumpedStrict = false;
  car.inContact = false;
  car.manoeuvres = cp.manoeuvres;
  car.scrapes = cp.scrapes;
  resetControls(car);
  car.lastEvent = 'none';
}

export function tapSteer(car: CarState, dir: -1 | 1): void {
  const next = Math.round(car.targetDelta / HALF_STEER) + dir;
  car.targetDelta = clamp(next * HALF_STEER, -MAX_STEER, MAX_STEER);
}

export function tapDrive(car: CarState, dir: -1 | 1): void {
  if (car.bumpedStrict) return;
  if (car.pulseDir === -dir || car.v * dir < 0) stopDrive(car);
  if (car.pulseDistance <= 2 * PULSE_DISTANCE + DISTANCE_EPSILON) {
    car.pulseDir = dir;
    car.pulseDistance += PULSE_DISTANCE;
  }
}

/** SAT OBB-vs-OBB and OBB-vs-circle test writing into `out` (zero allocation). */
export function testVehicleCollision(
  x: number,
  z: number,
  theta: number,
  v: number,
  spec: VehicleSpec,
  obstacles: readonly Obstacle[],
  out: Contact,
): boolean {
  out.hit = false;
  out.depth = 0;
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const cx = x + spec.centerOffset * ct;
  const cz = z + spec.centerOffset * st;
  const axX = ct, axZ = st;
  const ayX = -st, ayZ = ct;
  const hL = spec.halfLength;
  const hW = spec.halfWidth;
  const vx = v * ct;
  const vz = v * st;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (obs.kind === 'bollard') {
      const dx = obs.x - cx;
      const dz = obs.z - cz;
      const lx = dx * axX + dz * axZ;
      const lz = dx * ayX + dz * ayZ;
      const qx = clamp(lx, -hL, hL);
      const qz = clamp(lz, -hW, hW);
      const ex = lx - qx;
      const ez = lz - qz;
      const dist = Math.hypot(ex, ez);
      if (dist < obs.radius) {
        const depth = obs.radius - dist;
        if (depth > out.depth) {
          const ux = dist > 1e-6 ? ex / dist : 1;
          const uz = dist > 1e-6 ? ez / dist : 0;
          const nx = -(ux * axX + uz * ayX);
          const nz = -(ux * axZ + uz * ayZ);
          out.hit = true;
          out.kind = 'bollard';
          out.depth = depth;
          out.nx = nx;
          out.nz = nz;
          out.cx = cx + qx * axX + qz * ayX;
          out.cz = cz + qx * axZ + qz * ayZ;
          out.normalSpeed = Math.abs(vx * nx + vz * nz);
        }
      }
      continue;
    }

    const oc = Math.cos(obs.theta);
    const os = Math.sin(obs.theta);
    const bxX = oc, bxZ = os;
    const byX = -os, byZ = oc;
    const bhL = obs.length / 2;
    const bhW = obs.width / 2;
    const dx = obs.cx - cx;
    const dz = obs.cz - cz;

    let minOverlap = Infinity;
    let bestNx = 0;
    let bestNz = 0;
    let separated = false;

    for (let a = 0; a < 4; a++) {
      const nx = a === 0 ? axX : a === 1 ? axZ === 0 ? ayX : ayX : a === 2 ? bxX : byX;
      const nz = a === 0 ? axZ : a === 1 ? ayZ : a === 2 ? bxZ : byZ;
      const rA = hL * Math.abs(axX * nx + axZ * nz) + hW * Math.abs(ayX * nx + ayZ * nz);
      const rB = bhL * Math.abs(bxX * nx + bxZ * nz) + bhW * Math.abs(byX * nx + byZ * nz);
      const dist = dx * nx + dz * nz;
      const overlap = rA + rB - Math.abs(dist);
      if (overlap <= 0) {
        separated = true;
        break;
      }
      if (overlap < minOverlap) {
        minOverlap = overlap;
        const sign = dist < 0 ? 1 : -1;
        bestNx = nx * sign;
        bestNz = nz * sign;
      }
    }

    if (!separated && minOverlap > out.depth) {
      out.hit = true;
      out.kind = obs.kind;
      out.depth = minOverlap;
      out.nx = bestNx;
      out.nz = bestNz;
      out.cx = cx - bestNx * Math.min(hL, hW) * 0.8;
      out.cz = cz - bestNz * Math.min(hL, hW) * 0.8;
      out.normalSpeed = Math.abs(vx * bestNx + vz * bestNz);
    }
  }
  return out.hit;
}

const WHEEL_LOCAL: readonly (readonly [number, number])[] = [
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 1],
];

export function isParked(car: CarState, stage: StageDef): boolean {
  if (car.bumpedStrict || Math.abs(car.v) >= PARK_SPEED) return false;
  const spec = VEHICLES[stage.vehicle];
  const { berth } = stage;
  const tol = LEVEL_TOLERANCE[stage.level];
  const rawDiff = wrapAngle(car.theta - berth.theta);
  const angleErr = berth.orientation === 'exact'
    ? Math.abs(rawDiff)
    : Math.min(Math.abs(rawDiff), Math.abs(wrapAngle(rawDiff + Math.PI)));
  if (angleErr > tol) return false;

  const ct = Math.cos(car.theta);
  const st = Math.sin(car.theta);
  const bc = Math.cos(berth.theta);
  const bs = Math.sin(berth.theta);
  const halfL = berth.length / 2;
  const halfW = berth.width / 2;
  const trackHalf = spec.halfWidth - 0.14;

  for (let i = 0; i < 4; i++) {
    const lx = WHEEL_LOCAL[i][0] * spec.wheelbase;
    const lz = WHEEL_LOCAL[i][1] * trackHalf;
    const wx = car.x + lx * ct - lz * st - berth.cx;
    const wz = car.z + lx * st + lz * ct - berth.cz;
    const bx = wx * bc + wz * bs;
    const bz = -wx * bs + wz * bc;
    if (Math.abs(bx) > halfL || Math.abs(bz) > halfW) return false;
  }
  return true;
}

/** Distance from car bumpers to nearest obstacle (for bumper sonar rings). */
export function nearestObstacleDistance(car: CarState, stage: StageDef): number {
  const spec = VEHICLES[stage.vehicle];
  const ct = Math.cos(car.theta);
  const st = Math.sin(car.theta);
  const cx = car.x + spec.centerOffset * ct;
  const cz = car.z + spec.centerOffset * st;
  let best = 9;
  for (let i = 0; i < stage.obstacles.length; i++) {
    const obs = stage.obstacles[i];
    if (obs.kind === 'bollard') {
      const lx = (obs.x - cx) * ct + (obs.z - cz) * st;
      const lz = -(obs.x - cx) * st + (obs.z - cz) * ct;
      const dx = Math.max(0, Math.abs(lx) - spec.halfLength);
      const dz = Math.max(0, Math.abs(lz) - spec.halfWidth);
      const d = Math.hypot(dx, dz) - obs.radius;
      if (d < best) best = d;
    } else if (obs.kind !== 'wall') {
      const dx = obs.cx - cx;
      const dz = obs.cz - cz;
      const d = Math.hypot(dx, dz) - Math.max(spec.halfLength, spec.halfWidth) - Math.max(obs.length, obs.width) * 0.42;
      if (d < best) best = d;
    }
  }
  return Math.max(0, best);
}

/** Reusable scratch contact to keep `stepCar` allocation-free. */
const scratchContact: Contact = { hit: false, kind: 'wall', nx: 0, nz: 0, cx: 0, cz: 0, depth: 0, normalSpeed: 0 };

/** Advances car physics by one fixed step `dt = 1/60 s`. Zero allocations. */
export function stepCar(
  car: CarState,
  stage: StageDef,
  dt: number,
  onCheckpoint?: () => void,
): void {
  const spec = VEHICLES[stage.vehicle];
  car.lastEvent = 'none';
  if (car.bumpFlash > 0) car.bumpFlash = Math.max(0, car.bumpFlash - dt * 2.5);

  // Steering: hold slews targetDelta continuously after 0.16 s hold; otherwise targetDelta stays at stepped stop.
  if (car.heldSteer !== 0) {
    car.holdSteerTimer += dt;
    if (car.holdSteerTimer >= 0.16) {
      car.targetDelta = clamp(car.targetDelta + car.heldSteer * HOLD_SLEW * dt, -MAX_STEER, MAX_STEER);
    }
  } else {
    car.holdSteerTimer = 0;
  }

  const deltaDiff = car.targetDelta - car.delta;
  const maxStep = WHEEL_SLEW * dt;
  car.delta += clamp(deltaDiff, -maxStep, maxStep);

  // A hold takes over its pulse once any earlier taps have run.
  car.holdDriveTimer = car.heldDrive === 0 ? 0 : car.holdDriveTimer + dt;
  if (car.bumpedStrict) {
    stopDrive(car);
  } else if (car.heldDrive !== 0 && car.holdDriveTimer >= 0.16 && car.pulseDistance <= PULSE_DISTANCE
    && (car.pulseDir === 0 || car.pulseDir === car.heldDrive)) {
    stopDrivePulse(car);
    const target = car.heldDrive > 0 ? MAX_FWD : MAX_REV;
    const rate = (car.heldDrive > 0 ? ACCEL_FWD : ACCEL_REV) * dt;
    car.v += clamp(target - car.v, -rate, rate);
  } else if (car.pulseDir !== 0) {
    const rate = PULSE_ACCEL * dt;
    // The stopping distance sums the speeds of this tick and each following braking tick.
    const distance = car.pulseDistance / dt;
    const brakingTicks = Math.floor((Math.sqrt(1 + 8 * distance / rate) - 1) / 2);
    const stopSpeed = distance / (brakingTicks + 1) + rate * brakingTicks / 2;
    const speed = Math.min(Math.abs(car.v) + rate, PULSE_SPEED, stopSpeed);
    car.v = car.pulseDir * speed;
    car.pulseDistance -= speed * dt;
    if (car.pulseDistance < DISTANCE_EPSILON) car.pulseDistance = 0;
    if (speed === 0) stopDrivePulse(car);
  } else {
    car.v -= clamp(car.v, -BRAKE_DECEL * dt, BRAKE_DECEL * dt);
  }

  // Exact Ackermann kinematics: heading cannot change when v === 0!
  const prevX = car.x;
  const prevZ = car.z;
  const prevTheta = car.theta;
  const travel = car.v * dt;

  if (travel !== 0) {
    const nextX = car.x + travel * Math.cos(car.theta);
    const nextZ = car.z + travel * Math.sin(car.theta);
    const nextTheta = wrapAngle(car.theta + (travel / spec.wheelbase) * Math.tan(car.delta));

    if (testVehicleCollision(nextX, nextZ, nextTheta, car.v, spec, stage.obstacles, scratchContact)) {
      // Advance to contact on impact, stop cleanly, and record bump/kerb brush once per contact.
      if (!car.inContact) {
        car.inContact = true;
        car.bumpFlash = 1;
        car.bumpX = scratchContact.cx;
        car.bumpZ = scratchContact.cz;
        car.bumpNx = scratchContact.nx;
        car.bumpNz = scratchContact.nz;
        car.scrapes++;
        if (stage.level === 'difficile') car.bumpedStrict = true;
        car.lastEvent = scratchContact.kind === 'kerb' && scratchContact.normalSpeed < 0.6 ? 'kerb' : 'bump';
        let lo = 0;
        let hi = 1;
        let bestX = prevX;
        let bestZ = prevZ;
        let bestTheta = prevTheta;
        const k = Math.tan(car.delta) / spec.wheelbase;
        const cosPrev = Math.cos(prevTheta);
        const sinPrev = Math.sin(prevTheta);
        for (let iter = 0; iter < 16; iter++) {
          const mid = (lo + hi) * 0.5;
          const mTravel = travel * mid;
          const mx = prevX + mTravel * cosPrev;
          const mz = prevZ + mTravel * sinPrev;
          const mt = wrapAngle(prevTheta + mTravel * k);
          if (testVehicleCollision(mx, mz, mt, car.v, spec, stage.obstacles, scratchContact)) {
            hi = mid;
          } else {
            lo = mid;
            bestX = mx;
            bestZ = mz;
            bestTheta = mt;
          }
        }
        car.x = bestX;
        car.z = bestZ;
        car.theta = bestTheta;
      } else {
        car.x = prevX;
        car.z = prevZ;
        car.theta = prevTheta;
      }
      stopDrive(car);
    } else {
      car.inContact = false;
      const moveDir: -1 | 1 = travel > 0 ? 1 : -1;
      if (car.gearDir === 0) {
        onCheckpoint?.();
        car.gearDir = moveDir;
        car.gearDist = Math.abs(travel);
      } else if (car.gearDir === moveDir) {
        car.gearDist += Math.abs(travel);
      } else {
        if (car.gearDist >= GEAR_MIN_DIST) {
          onCheckpoint?.();
          car.manoeuvres++;
          car.lastEvent = 'shift';
        }
        car.gearDir = moveDir;
        car.gearDist = Math.abs(travel);
      }
      car.x = nextX;
      car.z = nextZ;
      car.theta = nextTheta;
      car.wheelSpin += travel / 0.34;
    }
  }

  // Berth lock timer
  if (car.pulseDir === 0 && isParked(car, stage)) {
    car.parkTimer += dt;
    if (car.parkTimer >= PARK_HOLD) car.lastEvent = 'parked';
  } else {
    car.parkTimer = 0;
  }
}

export function starsForStage(stage: StageDef, scrapes: number, manoeuvres: number, helped: boolean): 1 | 2 | 3 {
  if (scrapes === 0 && manoeuvres <= stage.par && !helped) return 3;
  if (scrapes === 0 && manoeuvres <= stage.par + 2) return 2;
  return 1;
}

// --- Save / Load & Progress (strictly validated, Object.hasOwn / closed lists only) ---

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function parseNum(s: string, min: number, max: number): number | null {
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) && v >= min && v <= max ? v : null;
}

function parseIntIn(s: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(s)) return null;
  const v = Number(s);
  return Number.isInteger(v) && v >= min && v <= max ? v : null;
}

export interface SaveData {
  level: LevelId;
  roundStages: number[];
  stagePos: number;
  x: number;
  z: number;
  theta: number;
  v: number;
  delta: number;
  targetDelta: number;
  manoeuvres: number;
  scrapes: number;
  hints: number;
  helped: boolean;
  gearDir: -1 | 0 | 1;
  gearDist: number;
  totalMoves: number;
  totalScrapes: number;
  totalStars: number;
  undo: Checkpoint[];
}

export function encodeSave(d: SaveData): string {
  const undoStr = d.undo.length === 0
    ? '-'
    : d.undo.slice(-40).map((c) => `${round3(c.x)},${round3(c.z)},${round3(c.theta)},${c.manoeuvres},${c.scrapes}`).join(';');
  return [
    'p1',
    d.level,
    d.roundStages.join(','),
    d.stagePos,
    round3(d.x),
    round3(d.z),
    round3(d.theta),
    round3(d.v),
    round3(d.delta),
    round3(d.targetDelta),
    d.manoeuvres,
    d.scrapes,
    d.hints,
    d.helped ? 1 : 0,
    d.gearDir,
    round3(d.gearDist),
    d.totalMoves,
    d.totalScrapes,
    d.totalStars,
    undoStr,
  ].join('|');
}

export function decodeSave(raw: string): SaveData | null {
  if (raw.length === 0 || raw.length > 4000) return null;
  const parts = raw.split('|');
  if (parts.length !== 20 || parts[0] !== 'p1') return null;
  const level = parts[1];
  if (!isLevelId(level)) return null;
  const base = level === 'facile' ? 0 : level === 'moyen' ? 4 : 8;
  const stageTokens = parts[2].split(',');
  if (stageTokens.length !== ROUND_STAGES) return null;
  const roundStages: number[] = [];
  for (const tok of stageTokens) {
    const idx = parseIntIn(tok, base, base + STAGES_PER_LEVEL - 1);
    if (idx === null || roundStages.includes(idx)) return null;
    roundStages.push(idx);
  }
  const stagePos = parseIntIn(parts[3], 0, ROUND_STAGES - 1);
  const x = parseNum(parts[4], -QUAY_HALF_W - 0.5, QUAY_HALF_W + 0.5);
  const z = parseNum(parts[5], -QUAY_HALF_D - 0.5, QUAY_HALF_D + 0.5);
  const theta = parseNum(parts[6], -Math.PI - 0.01, Math.PI + 0.01);
  const v = parseNum(parts[7], MAX_REV - 0.05, MAX_FWD + 0.05);
  const delta = parseNum(parts[8], -MAX_STEER - 0.01, MAX_STEER + 0.01);
  const targetDelta = parseNum(parts[9], -MAX_STEER - 0.01, MAX_STEER + 0.01);
  const manoeuvres = parseIntIn(parts[10], 0, 500);
  const scrapes = parseIntIn(parts[11], 0, 500);
  const hints = parseIntIn(parts[12], 0, 500);
  const helped = parts[13] === '1' ? true : parts[13] === '0' ? false : null;
  const gearDir = parts[14] === '-1' ? -1 : parts[14] === '0' ? 0 : parts[14] === '1' ? 1 : null;
  const gearDist = parseNum(parts[15], 0, 500);
  const totalMoves = parseIntIn(parts[16], 0, 1500);
  const totalScrapes = parseIntIn(parts[17], 0, 1500);
  const totalStars = parseIntIn(parts[18], 0, ROUND_STAGES * 3);
  if (
    stagePos === null || x === null || z === null || theta === null || v === null ||
    delta === null || targetDelta === null || manoeuvres === null || scrapes === null ||
    hints === null || helped === null || gearDir === null || gearDist === null ||
    totalMoves === null || totalScrapes === null || totalStars === null
  ) return null;

  const undo: Checkpoint[] = [];
  if (parts[19] !== '-') {
    const items = parts[19].split(';');
    if (items.length > 40) return null;
    for (const item of items) {
      const f = item.split(',');
      if (f.length !== 5) return null;
      const cx = parseNum(f[0], -QUAY_HALF_W - 0.5, QUAY_HALF_W + 0.5);
      const cz = parseNum(f[1], -QUAY_HALF_D - 0.5, QUAY_HALF_D + 0.5);
      const ct = parseNum(f[2], -Math.PI - 0.01, Math.PI + 0.01);
      const cm = parseIntIn(f[3], 0, 500);
      const cs = parseIntIn(f[4], 0, 500);
      if (cx === null || cz === null || ct === null || cm === null || cs === null) return null;
      undo.push({ x: cx, z: cz, theta: ct, manoeuvres: cm, scrapes: cs });
    }
  }

  return {
    level, roundStages, stagePos, x, z, theta, v, delta, targetDelta,
    manoeuvres, scrapes, hints, helped, gearDir, gearDist,
    totalMoves, totalScrapes, totalStars, undo,
  };
}

export interface ProgressData {
  stars: number[]; // 12 entries (0..3)
}

export function decodeProgress(raw: string): ProgressData {
  const stars = Array<number>(STAGES.length).fill(0);
  if (!raw || raw.length > 100) return { stars };
  const parts = raw.split('|');
  if (parts.length !== 2 || parts[0] !== 'b1' || parts[1].length !== STAGES.length) return { stars };
  for (let i = 0; i < STAGES.length; i++) {
    const c = parts[1][i];
    if (c === '0' || c === '1' || c === '2' || c === '3') stars[i] = Number(c);
  }
  return { stars };
}

export function encodeProgress(data: ProgressData): string {
  let digits = '';
  for (let i = 0; i < STAGES.length; i++) {
    const s = data.stars[i] ?? 0;
    digits += s >= 3 ? '3' : s === 2 ? '2' : s === 1 ? '1' : '0';
  }
  return `b1|${digits}`;
}

export function totalProgressStars(data: ProgressData): number {
  let sum = 0;
  for (let i = 0; i < data.stars.length; i++) sum += data.stars[i];
  return sum;
}
