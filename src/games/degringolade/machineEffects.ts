import { bake } from '../../gl3d/bake';
import type { Renderer3D } from '../../gl3d/types';
import { latheFaces } from '../../gl3d/faces';
import { soup } from '../../gl3d/surfaces';
import type { Color } from '../../gl/types';
import { approach } from '../../gl3d/camera';
import { stand, type Pose, type Show } from './show';
import { clampPlate, link, type Architecture, type Motion } from './kartMachines';
import { CHAINS } from './karts3d';
import { clamp } from './maths';
import { hex } from './solid';
import type { Kart, KartId, PilotId } from './state';
import { groundAt, isWater, placeAt, read, slopeAt, wrap, type Place, type Track } from './track';

type Kind = 'smoke' | 'exhaust' | 'food' | 'spark' | 'water' | 'puddle' | 'sock' | 'clank';
interface Particle {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  turn: number;
  bounces: number;
  color: [number, number, number, number];
}

export const machinePool = (player: boolean) => Array.from({ length: player ? 40 : 6 }, (): Particle => ({
  kind: 'smoke', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0, turn: 0, bounces: 0, color: [0.98, 0.98, 0.96, 0],
}));

function nearMachine(track: Track, kart: Kart, player: Kart) {
  return Math.min(wrap(track, kart.s - player.s), wrap(track, player.s - kart.s)) < 28;
}

function emit(pool: Particle[], limit: number, kind: Kind, life: number): Particle | undefined {
  for (let i = 0; i < limit; i++) {
    const p = pool[i];
    const replaces = (kind === 'food' && p.kind !== 'food') || (kind === 'clank' && p.kind === 'exhaust');
    if (p.life > p.age && !replaces) continue;
    p.kind = kind;
    p.age = 0;
    p.life = life;
    p.turn = 0;
    p.bounces = 0;
    return p;
  }
  return undefined;
}

function grillSmoke(pool: Particle[], limit: number, kart: Kart, gain: number, clock: number) {
  const p = emit(pool, limit, 'smoke', 0.8);
  if (!p) return;
  const shift = Math.sin(clock * 47);
  p.x = shift * 0.43;
  p.y = 0.81;
  p.z = 1.48;
  p.vx = shift * (0.54 + gain * 0.48) - kart.slide * (1.1 + kart.deep * 2.4);
  p.vy = 0.27;
  p.vz = 1.33 + gain * 0.72;
  p.turn = gain;
}

function grillSparks(pool: Particle[], limit: number) {
  for (let i = 0; i < 3; i++) {
    const p = emit(pool, limit, 'spark', 0.24 + i * 0.04);
    if (!p) return;
    p.x = (i - 1) * 0.23;
    p.y = 0.87;
    p.z = 1.32;
    p.vx = (i - 1) * 1.7;
    p.vy = 1.02 + i * 0.14;
    p.vz = 1.6;
  }
}

function throwFood(pool: Particle[], limit: number, track: Track, kart: Kart) {
  for (let i = 0; i < 3; i++) {
    const p = emit(pool, limit, 'food', 1.85);
    if (!p) return;
    p.x = kart.d + (i - 1) * 0.19;
    p.y = groundAt(track, kart.s, kart.d) + kart.y + 1.03;
    p.z = kart.s - 1.13;
    p.vx = kart.vd + (i - 1) * 1.27;
    p.vy = 3.45 + i * 0.55;
    p.vz = kart.vs - 2.70 - i * 0.34;
    p.turn = 0.8 + i * 1.8;
  }
}

function spillWater(pool: Particle[], limit: number, track: Track, kart: Kart, clock: number, kind: 'sock' | 'water' | 'puddle') {
  const p = emit(pool, limit, kind, kind === 'water' ? 0.60 : 1.2);
  if (!p) return;
  const spread = Math.sin(clock * 67 + (kind === 'sock' ? 1 : 0));
  p.x = kart.d + (kind === 'puddle' ? 0 : spread * 0.36);
  p.z = kart.s - (kind === 'puddle' ? 2.25 : 1.12);
  p.y = groundAt(track, p.z, p.x) + (kind === 'puddle' ? 0.05 : kart.y + 0.54);
  p.vx = kind === 'puddle' ? 0 : kind === 'sock' ? 1.8 : spread * 3.4 + kart.vd * 0.35;
  p.vy = kind === 'puddle' ? 0 : kind === 'sock' ? 3.25 : 0.2 + spread * 2.2;
  p.vz = kart.vs - (kind === 'puddle' ? 0 : kind === 'sock' ? 5.6 : 4.0 + spread * 2.2);
  p.turn = 0.7 + spread * 0.3;
}

const stacks = [-0.444, 0.444] as const;
const ends = [-1, 1] as const;

function puffExhaust(pool: Particle[], limit: number, strength: number) {
  for (const x of stacks) {
    const p = emit(pool, limit, 'exhaust', 0.58);
    if (!p) return;
    p.x = x;
    p.y = 0.94;
    p.z = 0.52;
    p.vx = x * 0.26;
    p.vy = 0.54;
    p.vz = 3.7 + strength;
    p.turn = 0.63 + strength * 0.23;
  }
}

function puffClank(pool: Particle[], limit: number, travel: number, lift: number, bend: number) {
  for (const side of ends) {
    const p = emit(pool, limit, 'clank', 0.44);
    if (!p) return;
    p.x = side * (0.94 + travel);
    p.y = 1.28 + lift + bend * p.x * p.x;
    p.z = 0.91 + bend * 0.35 * p.x * p.x;
    p.vx = side * 0.82;
    p.vy = 0.65;
    p.vz = 2.8;
  }
}

function inAir(kind: Kind) {
  return kind === 'smoke' || kind === 'exhaust' || kind === 'spark' || kind === 'clank';
}

function stepMachineEffects(pool: Particle[], limit: number, track: Track, kart: Kart, dt: number) {
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (i >= limit) { p.life = 0; continue; }
    if (p.age >= p.life) continue;
    p.age += dt;
    if (p.kind === 'puddle') {
      if (p.age < 0.46) {
        p.x = kart.d;
        p.z = kart.s - 2.52;
        p.vz = kart.vs;
      } else {
        p.vz *= Math.exp(-9 * dt);
        p.z += p.vz * dt;
      }
      p.y = groundAt(track, p.z, p.x) + 0.045;
      if (isWater(track, p.z, p.x)) p.life = 0;
      continue;
    }
    if (p.kind === 'food') p.vz = Math.min(p.vz, kart.vs - (p.bounces === 2 && p.age > 0.84 ? 4.7 : 2.7));
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (inAir(p.kind) && p.kind !== 'spark') continue;
    p.vy -= (p.kind === 'spark' ? 9 : p.kind === 'food' ? 26 : 17) * dt;
    if (p.kind === 'spark') continue;
    p.turn += (p.kind === 'food' ? 9 : 9 + p.vz * 0.6) * dt;
    const ground = groundAt(track, p.z, p.x) + (p.kind === 'water' ? 0.027 : p.kind === 'food' ? 0.13 : 0.065);
    if (p.y > ground) continue;
    if (isWater(track, p.z, p.x)) { p.life = 0; continue; }
    p.y = ground;
    if (p.kind === 'water') {
      p.vy = p.bounces++ === 0 ? -p.vy * 0.28 : 0;
      p.vz *= 0.53;
      p.vx *= 0.6;
      continue;
    }
    if (p.kind === 'food') {
      if (p.bounces < 2) {
        p.vy *= p.bounces++ === 0 ? -0.49 : -0.30;
        p.vx *= 0.84;
      } else {
        p.vy = 0;
        p.vx *= 1 - dt;
        p.vz *= 1 - 2 * dt;
      }
      continue;
    }
    p.vy = p.vy < -1.2 ? -p.vy * 0.42 : 0;
    p.vz *= p.vy > 0 ? 0.62 : 1 - 3 * dt;
    p.vx *= p.vy > 0 ? 0.89 : 1 - dt;
  }
}

const ember = hex(0xff8b36);
const sausage = hex(0xcb5427);
const grillMark = hex(0x8b3820);
const sausageMesh = (() => {
  const profile = [[0, -0.41], [0.091, -0.39], [0.139, -0.31], [0.149, -0.13], [0.149, 0.13],
    [0.139, 0.31], [0.091, 0.39], [0, 0.41]] as const;
  const { points, indices } = latheFaces(profile, 8);
  return soup(points.flatMap(point => point.slice(0, 3)), points.flatMap(point => point.slice(3)), indices);
})();
const sockCloth = hex(0xffead1);
const sockStripe = hex(0xe6575e);
const sockHeel = hex(0xdb9e7a);
const sock = (() => {
  // Sections along the cuff, ankle, heel, instep and rounded toe.
  const rings = [
    [0.28, -0.14, 0.077, 0.068], [0.25, -0.14, 0.103, 0.087],
    [0.218, -0.14, 0.101, 0.085], [0.187, -0.14, 0.098, 0.080],
    [0.154, -0.14, 0.095, 0.076], [0.085, -0.15, 0.095, 0.080],
    [0.012, -0.126, 0.104, 0.088], [-0.025, -0.061, 0.098, 0.070],
    [-0.040, 0.043, 0.095, 0.061], [-0.045, 0.146, 0.101, 0.060],
    [-0.040, 0.201, 0.079, 0.048], [-0.036, 0.224, 0.003, 0.003],
  ] as const;
  const segments = rings.slice(1).map((_, i) => {
    const positions: number[] = [], normals: number[] = [], indices: number[] = [];
    for (let at = i; at <= i + 1; at++) {
      const [cy, cz, width, depth] = rings[at];
      const before = rings[Math.max(0, at - 1)], after = rings[Math.min(rings.length - 1, at + 1)];
      const dy = after[0] - before[0], dz = after[1] - before[1];
      const length = Math.hypot(dy, dz);
      for (let side = 0; side < 10; side++) {
        const angle = side * Math.PI / 5, x = Math.cos(angle), a = Math.sin(angle);
        const ny = a * dz / length, nz = -a * dy / length;
        positions.push(width * x, cy + depth * ny, cz + depth * nz);
        normals.push(x, ny, nz);
      }
    }
    for (let side = 0; side < 10; side++) {
      const next = (side + 1) % 10;
      indices.push(side, next, next + 10, side, next + 10, side + 10);
    }
    return soup(positions, normals, indices);
  });
  return (r: Renderer3D) => {
    r.material('cloth');
    segments.forEach((segment, i) => r.mesh(segment, 0, 0, 0,
      i === 1 || i === 3 ? sockStripe : i === 5 || i >= 9 ? sockHeel : sockCloth));
  };
})();
const road: Place = { x: 0, y: 0, z: 0, wayX: 0, wayZ: -1 };
const sheetBlue: [number, number, number, number] = [0.53, 0.78, 0.88, 0];
const dropLight: [number, number, number, number] = [0.55, 0.83, 0.94, 0];
const exhaustTint: [number, number, number, number] = [0.60, 0.64, 0.67, 0];
const dustTint: [number, number, number, number] = [0.69, 0.62, 0.53, 0];

function drawMachineAir(r: Renderer3D, pool: Particle[], limit: number) {
  for (let i = 0; i < limit; i++) {
    const p = pool[i];
    if (p.age >= p.life || !inAir(p.kind)) continue;
    const t = p.age / p.life;
    if (p.kind === 'spark') {
      r.material('matte');
      r.glow(1.5);
      r.box(p.x, p.y, p.z, 0.025, 0.044, 0.025, ember, 0);
      r.glow(0);
    } else if (p.kind === 'clank') {
      dustTint[3] = 0.82 * clamp((1 - t) * 2.1, 0, 1);
      const size = 0.31 + t * 0.44;
      r.halo(p.x, p.y, p.z, size, dustTint, 'mist', size * 0.82, i * 1.73, t);
    } else if (p.kind === 'smoke') {
      const variation = 0.86 + 0.29 * (0.5 + 0.5 * Math.sin(i * 9.41));
      const size = (0.33 + p.turn * 0.58) * (0.52 + 0.60 * Math.sqrt(t)) * variation;
      const warm = (1 - t) ** 3;
      p.color[0] = 0.86 + warm * 0.10;
      p.color[1] = 0.86 - warm * 0.09;
      p.color[2] = 0.84 - warm * 0.26;
      p.color[3] = (0.58 + p.turn * 0.42) * clamp(t * 14 + 0.33, 0, 1) * clamp((1 - t) * 3.3, 0, 1);
      r.halo(p.x, p.y, p.z, size, p.color, 'mist', size * 0.90, i * 1.73, t);
    } else {
      const size = 0.73 + t * 0.34;
      exhaustTint[3] = p.turn * (1 - t) * clamp(0.62 + t * 3.5, 0, 1);
      r.halo(p.x, Math.min(p.y, 1.43 - size / 2), p.z, size, exhaustTint, 'mist', size * 0.72, i * 1.73, t);
    }
  }
}

function drawMachineRoad(r: Renderer3D, pool: Particle[], limit: number, track: Track, player: Kart, own: boolean) {
  for (let i = 0; i < limit; i++) {
    const p = pool[i];
    if (inAir(p.kind) || p.age >= p.life || Math.min(wrap(track, p.z - player.s), wrap(track, player.s - p.z)) > 30) continue;
    placeAt(road, track, p.z, p.x);
    if (p.kind === 'puddle') {
      const grow = clamp((p.age - 0.09) / 0.30, 0, 1);
      const alpha = grow * clamp((p.life - p.age) / 0.45, 0, 1);
      if (alpha > 0) {
        sheetBlue[3] = alpha;
        const dry = clamp((p.age - 0.52) / 0.68, 0, 1);
        r.push();
        r.translate(road.x, p.y, road.z);
        r.rotateY(Math.atan2(-road.wayX, -road.wayZ));
        r.rotateX(Math.atan(slopeAt(track, p.z, p.x)));
        r.halo(0, 0, 0, (0.67 + grow * 0.93) * (1 - 0.36 * dry), sheetBlue,
          'puddle', (0.46 + grow * 3.54) * (1 + 0.20 * dry), 0, p.age);
        r.pop();
      }
      continue;
    }
    if (p.kind === 'water') {
      const size = (0.13 + p.turn * 0.12) * (1 - p.age / p.life);
      const forward = p.vz - player.vs;
      dropLight[3] = 0.77 * (1 - p.age / p.life);
      r.push();
      r.translate(road.x, p.y, road.z);
      r.rotateY(Math.atan2(-road.wayX, -road.wayZ) + Math.atan2(p.vx, -forward));
      r.rotateX(-Math.atan2(p.vy, Math.hypot(p.vx, forward)));
      r.halo(0, 0, 0, size * 0.57, dropLight, 'spray',
        size * (1 + 0.23 * Math.min(8, Math.hypot(p.vx, p.vy, forward))));
      r.pop();
      continue;
    }
    r.push();
    r.translate(road.x, p.y, road.z);
    r.rotateY(Math.atan2(-road.wayX, -road.wayZ));
    r.rotateY(p.turn * 0.8);
    if (p.kind === 'sock') {
      const flap = Math.sin(p.age * 34);
      r.rotateX(p.turn + flap * 0.43);
      r.rotateZ(0.27 * Math.cos(p.age * 29));
      r.scale(1 + 0.09 * flap, 1 - 0.16 * flap, 1 + 0.09 * flap);
      r.still('washer-sock', bake, sock);
    } else {
      r.material('enamel');
      const height = p.y - groundAt(track, p.z, p.x) - 0.13;
      const flip = p.bounces < 2 ? clamp(height / 0.27, 0, 1) : 0;
      r.rotateX(Math.PI / 2 + flip * Math.sin(p.turn) * 1.17);
      r.rotateZ(flip * 0.54);
      r.rotateY(p.turn);
      if (own) {
        r.mesh(sausageMesh, 0, 0, 0, sausage);
        r.material('matte');
        r.box(0, -0.13, 0.134, 0.13, 0.022, 0.022, grillMark, 0);
        r.box(0, 0.10, 0.134, 0.13, 0.022, 0.022, grillMark, 0);
      } else r.cylinder(0, 0, 0, 0.12, 0.67, sausage);
    }
    r.pop();
  }
}

function advanceMachine(show: Show, pose: Pose, track: Track, kart: Kart, player: Kart, dt: number) {
  const { life } = pose;
  const speed = Math.hypot(kart.vs, kart.vd);
  const gain = (speed - pose.speed) / dt;
  const grounded = !kart.air;
  const wasPushing = life.throttle > 0.075;
  pose.speed = speed;
  if (grounded && pose.air) life.impact = 0;
  pose.air = kart.air;
  const hardBrake = grounded && gain < (pose.hardBrake ? -12 : -24);
  life.throttle = approach(life.throttle, grounded ? clamp((gain - 0.5) / 17, 0, 1) : 0, 22, dt);
  life.brake = approach(life.brake, grounded ? clamp(-gain / 30, 0, 1) : 0, 24, dt);
  life.refill = Math.max(0, life.refill - dt);
  if (kart.kart === 'comete') {
    const particles = pose.particles ??= machinePool(kart === player);
    const limit = !show.calm && nearMachine(track, kart, player) ? particles.length / (show.light ? 2 : 1) : 0;
    stepMachineEffects(particles, limit, track, kart, dt);
    if (limit > 0 && hardBrake && !pose.hardBrake && life.refill === 0) {
      life.refill = 2;
      throwFood(particles, limit, track, kart);
    }
    if (life.impact === 0) grillSparks(particles, limit);
    const burst = pose.smokeBurst || (!wasPushing && life.throttle > 0.075 && speed < 8);
    pose.smokeBurst = false;
    if (burst && limit) {
      const count = kart === player && !show.light ? 5 : 3;
      for (let i = 0; i < count; i++) grillSmoke(particles, limit, kart, 1, show.clock + i * 0.024);
      pose.emission = 0.065;
    } else if (grounded && (life.throttle > 0.075 || kart.slide !== 0 || speed > 5)) {
      pose.emission -= dt;
      if (pose.emission <= 0) {
        grillSmoke(particles, limit, kart, Math.max(life.throttle, 0.3 * Math.abs(kart.slide)), show.clock);
        pose.emission = (kart === player ? 0.106 : 0.20) * (show.light ? 2 : 1) / (0.38 + life.throttle);
      }
    } else pose.emission = 0;
  } else if (kart.kart === 'lame') {
    const rate = life.drumRate = approach(life.drumRate ?? 0,
      grounded ? (kart.boost > 0 ? 46 : (speed * 0.13 + life.throttle * 43) * (1 - life.brake * 0.98)) : 0, 11, dt);
    pose.drum = (pose.drum + rate * dt) % (2 * Math.PI);
    const clothes = life.laundryAngle ?? 0;
    const wanted = rate > 3 ? pose.drum : 0.18 * Math.sin(pose.drum);
    const angle = Math.atan2(Math.sin(wanted - clothes), Math.cos(wanted - clothes));
    const next = clothes + angle * (1 - Math.exp(-(rate > 3 ? 24 : 13) * dt));
    life.laundryAngle = Math.atan2(Math.sin(next), Math.cos(next));
    const particles = pose.particles ??= machinePool(kart === player);
    const limit = !show.calm && nearMachine(track, kart, player) ? particles.length / (show.light ? 2 : 1) : 0;
    stepMachineEffects(particles, limit, track, kart, dt);
    if (life.impact === 0) {
      pose.emission = 0;
      for (let i = 0; i < limit; i++) if (particles[i].kind === 'puddle' || particles[i].kind === 'sock') particles[i].life = 0;
      spillWater(particles, limit, track, kart, show.clock, 'puddle');
    }
    if (life.impact < 0.065 && life.impact + dt >= 0.065) spillWater(particles, limit, track, kart, show.clock, 'sock');
    if (life.impact < 0.45) {
      pose.emission -= dt;
      if (pose.emission <= 0) {
        spillWater(particles, limit, track, kart, show.clock, 'water');
        if (kart === player && !show.light) spillWater(particles, limit, track, kart, show.clock + 0.047, 'water');
        pose.emission = (kart === player ? 0.034 : 0.095) * (show.light ? 2 : 1);
      }
    }
  } else if (kart.kart === 'frelon') {
    life.armRecovery = hardBrake ? 0 : Math.min(1, (life.armRecovery ?? 1) + dt);
  } else if (kart.kart === 'bulldog') {
    const particles = pose.particles ??= machinePool(kart === player);
    const limit = !show.calm && nearMachine(track, kart, player) ? particles.length / (show.light ? 2 : 1) : 0;
    stepMachineEffects(particles, limit, track, kart, dt);
    const push = kart.boost > 0 ? 1 : life.throttle;
    const before = life.weightTravel ?? 0;
    const travel = life.weightTravel = approach(before, 0.29 * clamp(push / 0.80, 0, 1) - 0.25 * life.brake, 12, dt);
    const contact = (before < 0.21 && travel >= 0.21) || (before > -0.17 && travel <= -0.17)
      || (before > 0.045 && travel <= 0.045) || (before < -0.045 && travel >= -0.045);
    const impact = life.impact;
    const knock = (impact < 0.07 && impact + dt >= 0.07) || (impact < 0.20 && impact + dt >= 0.20);
    if (contact || knock) {
      const rebound = knock ? -0.24 * Math.sin(impact * 23) * (1 - impact / 0.48) : 0;
      const bend = 0.48 * life.throttle - 0.35 * life.brake + rebound * 1.86 + (kart.boost > 0 ? 0.39 : 0);
      puffClank(particles, limit, travel, rebound, bend);
    }
    if (push > 0.11) {
      pose.emission -= dt;
      if (pose.emission <= 0) {
        puffExhaust(particles, limit, push);
        pose.emission = (kart === player ? 0.13 : 0.24) * (show.light ? 2 : 1);
      }
    } else pose.emission = 0;
  }
  pose.hardBrake = hardBrake;
  life.impact += dt;
}

const TAU = Math.PI * 2;
const smooth = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export function armState() {
  return { x: 0, y: 0, z: 0, pitch: 0, cuff: 1 };
}

export function armPose(m: Motion, t: number, side: number, out = armState()) {
  const { action, age, calm, clock, life, speed, steer } = m;
  const push = calm ? Number((life?.throttle ?? 0) > 0.12) : life?.throttle ?? 0;
  const brake = calm ? Number((life?.brake ?? 0) > 0.26) : life?.brake ?? 0;
  const wind = (calm ? Number(speed > 0.05) * 0.32 : speed * 0.43) + push * 0.30;
  const impact = life?.impact ?? Infinity;
  const travel = impact - t * (calm || action !== 'landing' ? 0.15 : 0.11) - (calm || action !== 'landing' || side < 0 ? 0 : 0.075);
  const wave = calm ? (impact < 0.35 ? 0.12 * t : 0) : travel > 0 && travel < 0.43
    ? (action === 'landing' ? 0.53 : 0.25) * Math.sin(travel * 26) * (1 - travel / 0.43) : 0;
  const stunned = action === 'hit' ? (calm ? 0.65 : Math.sin(Math.PI * smooth(age / 0.74))) : 0;
  const fold = Math.max(brake, stunned);
  const lift = action === 'jump' ? 0.13 * Math.min(1, age * 8) : 0;
  const cheer = action === 'podium' ? (calm ? 0.15 : Math.sin(age * (side > 0 ? 8 : 11)) * 0.20) : 0;
  const flutter = calm ? 0 : Math.sin(clock * (20 + push * 17) - t * 5 + side) * (0.018 + 0.064 * push + 0.064 * brake);
  const outside = -steer * (calm || !life ? 0.43 : 0.93);
  out.x = t * t * (outside + flutter + cheer - side * fold * 0.13);
  out.y = t * (0.20 * push + lift + cheer - 0.49 * t * fold + wave * 0.5);
  out.z = t * t * (wind - 0.94 * fold) + t * (wave + flutter);
  out.pitch = t * (wind - fold * 1.24) + wave + flutter;
  out.cuff = 1 + t * (0.11 * push - 0.30 * fold);
  if (calm || !life) return out;

  const recovery = life.armRecovery ?? 1;
  const rebound = smooth((recovery - 0.06) / 0.13) * (1 - smooth((recovery - 0.27) / 0.34));
  const inflate = Math.max(smooth(push / 0.75), rebound);
  const forearm = smooth((t - 0.35) / 0.65);
  const wrinkle = Math.sin(t * 17 + side + clock * 27) * fold;
  out.x += t * (side * (0.16 * inflate + 0.09 * wrinkle) + wave * 0.8);
  out.y += t * (0.24 * inflate + 0.25 * rebound - 0.56 * forearm * fold + wave * 0.16);
  out.z += t * (0.65 * inflate - fold * (0.27 + 0.49 * forearm) + 0.07 * wrinkle);
  out.pitch += t * (0.54 * inflate - 0.78 * forearm * fold + 0.19 * wrinkle);
  out.cuff = 1 + smooth(t * 2) * (0.35 * inflate - fold * (0.61 + 0.07 * wrinkle));
  return out;
}

const armScratch = armState();
const sleeveRoot: [number, number, number] = [0, 0, 0];
const sleeveEnd: [number, number, number] = [0, 0, 0];
const glove = hex(0xf3e9ce);
function drawLiveHands(r: Renderer3D, p: Motion, body: Color, trim: Color, light: boolean) {
  const links = light ? 3 : 5;
  for (const side of ends) {
    sleeveRoot[0] = side * 0.34;
    sleeveRoot[1] = 0.85;
    sleeveRoot[2] = 0.56;
    r.material('cloth');
    for (let i = 1; i <= links; i++) {
      const u = i / links;
      const { x, y, z, cuff } = armPose(p, u, side, armScratch);
      sleeveEnd[0] = side * (0.34 + 0.39 * u) + x;
      sleeveEnd[1] = 0.85 + 0.83 * u + y;
      sleeveEnd[2] = 0.56 + 0.038 * u + z;
      link(r, sleeveRoot, sleeveEnd, 0.18 * cuff, 0.148 * cuff, i % 2 ? trim : body);
      sleeveRoot[0] = sleeveEnd[0];
      sleeveRoot[1] = sleeveEnd[1];
      sleeveRoot[2] = sleeveEnd[2];
    }
    r.push();
    r.translate(...sleeveEnd);
    r.rotateX(armScratch.pitch);
    r.rotateZ(-side * 0.28);
    r.scale(armScratch.cuff, 1, armScratch.cuff);
    r.box(0, 0.054, 0, 0.182, 0.13, 0.082, glove, 0);
    r.box(-side * 0.107, 0.074, 0, 0.064, 0.078, 0.076, glove, 0);
    const fingers = light ? 2 : 4;
    const curl = Math.max(0, 1 - Math.abs(p.charge - 1), p.life?.brake ?? 0);
    for (let i = 0; i < fingers; i++) {
      const x = (i - (fingers - 1) / 2) * (light ? 0.088 : 0.047);
      r.box(x, 0.158 - curl * 0.029, curl * 0.041, light ? 0.07 : 0.035, 0.106 - Math.abs(x) * 0.31 - curl * 0.036, 0.065, glove, 0);
    }
    r.pop();
  }
}

export function barbellState() {
  return { bend: 0, bow: 0, slide: 0, inward: 0, lift: 0, squat: 0 };
}

export function barbellPose(m: Motion, out = barbellState()) {
  const { action, age, calm, life, steer } = m;
  const push = calm ? Number((life?.throttle ?? 0) > 0.12) : life?.throttle ?? 0;
  const brake = calm ? Number((life?.brake ?? 0) > 0.26) : life?.brake ?? 0;
  const t = Math.min(life?.impact ?? Infinity, action === 'landing' ? age : Infinity);
  const damp = 1 - smooth(t / 0.48);
  const rebound = calm ? (t < 0.38 ? -0.115 : 0) : -0.24 * Math.sin(Math.min(t, 0.48) * 23) * damp;
  const lift = action === 'jump' ? 0.23 * smooth(age / 0.21)
    : action === 'podium' ? 0.24 * Math.sin(Math.PI * smooth(age / 0.78))
    : action === 'boost' ? 0.16 * smooth(age / 0.27) * (1 - smooth((age - 0.43) / 0.36)) : 0;
  const live = life && !calm;
  out.bend = live ? 0.48 * push - 0.35 * brake + rebound * 1.86 + (action === 'boost' ? 0.39 : 0)
    : 0.27 * push + (action === 'boost' ? 0.13 : 0);
  out.bow = live ? out.bend * 0.35 : out.bend;
  out.slide = -steer * 0.21;
  out.inward = live ? -(life.weightTravel ?? 0) : brake * 0.14;
  out.lift = lift + rebound;
  out.squat = calm ? 0 : 0.13 * smooth(t / 0.045) * damp;
  return out;
}

const barA: [number, number, number] = [0, 0, 0];
const barB: [number, number, number] = [0, 0, 0];
const barScratch = barbellState();
const barMetal = hex(0xc3c6c3);
const weightMetal = hex(0x393f4a);

function drawLiveDeadlift(r: Renderer3D, p: Motion, body: Color, trim: Color, pilot: PilotId, light: boolean) {
  const { bend, bow, inward, lift, slide, squat } = barbellPose(p, barScratch);
  const y = 1.28 + lift - squat;
  for (const side of ends) {
    barA[0] = side * 0.54;
    barA[1] = 0.70;
    barA[2] = 0.70;
    barB[0] = barA[0] * Math.cos(slide);
    barB[1] = y + barA[0] * Math.sin(slide);
    barB[2] = 0.82;
    link(r, barA, barB, 0.09, 0.10, barMetal);
  }
  r.push();
  r.translate(0, y, 0.82);
  r.rotateZ(slide);
  r.material('steel');
  for (let segment = 0; segment < 4; segment++) {
    const a = 1.073 * (segment / 2 - 1), b = a + 1.073 / 2;
    barA[0] = a;
    barA[1] = bend * a * a;
    barA[2] = bow * a * a;
    barB[0] = b;
    barB[1] = bend * b * b;
    barB[2] = bow * b * b;
    link(r, barA, barB, 0.085, 0.09, barMetal);
  }
  for (const side of ends) {
    const x = side * (0.84 - inward);
    r.push();
    r.translate(x, bend * x * x, bow * x * x);
    r.rotateY(-Math.atan(2 * bow * x));
    r.rotateZ(Math.PI / 2 + Math.atan(2 * bend * x));
    r.cylinder(0, 0, 0, 0.30, 0.14, weightMetal);
    if (!light) {
      r.cylinder(0, -side * 0.12, 0, 0.22, 0.08, body);
      r.cylinder(0, -side * 0.18, 0, 0.13, 0.06, trim);
    }
    r.pop();
  }
  if (!light) clampPlate(r, pilot, 0.45, 0, 0.062, trim);
  r.pop();
}

export function washerState() {
  return { door: 0, phase: 0, cling: 0, laundry: 0, dry: 0, tilt: 0, surge: 0, slosh: 0 };
}

export function washerPose(m: Motion, out = washerState()) {
  const { action, age, calm, life, steer } = m;
  const impact = life?.impact ?? Infinity;
  const bump = Math.min(impact, action === 'landing' ? age : Infinity);
  const open = Math.min(bump, action === 'hit' ? age : Infinity);
  out.door = action === 'podium' ? 1.27 * smooth((age - 0.38) / 0.55)
    : calm && action === 'hit' ? 1.6 * smooth(age / 0.12) * (1 - smooth((age - 0.28) / 0.38))
    : calm ? (bump < 0.57 ? 1.35 : 0)
    : 2.48 * smooth(open / 0.12) * (1 - smooth((open - 0.32) / 0.17))
      + 0.24 * smooth((open - 0.49) / 0.04) * (1 - smooth((open - 0.53) / 0.08));
  const rate = life?.drumRate ?? 0;
  const brake = calm ? Number((life?.brake ?? 0) > 0.26) : life?.brake ?? 0;
  out.cling = calm ? Number((life?.throttle ?? 0) > 0.12 || action === 'boost')
    : smooth((rate - 6) / 19) * (1 - smooth(brake / 0.68));
  out.phase = calm ? 1.85 * out.cling : (m.drum ?? 0) + (action === 'podium' ? Math.min(age, 0.74) * (5 - 2 * Math.min(age, 0.74)) : 0);
  out.laundry = calm || action === 'podium' ? out.phase : (life?.laundryAngle ?? out.phase) * (1 - smooth(brake));
  out.dry = calm ? Number(bump < 0.57) : smooth((bump - 0.055) / 0.32) * (1 - smooth((bump - 0.52) / 0.90));
  out.slosh = calm ? 0 : brake * (0.74 + 0.26 * Math.sin(m.clock * 26));
  out.tilt = -steer * 0.38 + out.slosh * 0.29;
  out.surge = brake * (calm ? 0.64 : 0.95);
  return out;
}

const laundryColors = [0xffb53e, 0xf77578, 0x75eff6, 0xffedc4, 0x79a8ff, 0xef8bc9].map(c => hex(c));
const washCrest = hex(0xa6edff);
const washWater = hex(0x459bbd);
const washScratch = washerState();
const washerDoor = (m: Motion) => m.life && !m.calm ? washerPose(m, washScratch).door : undefined;

function washerLaundry(r: Renderer3D, { surge, laundry }: ReturnType<typeof washerState>) {
  const heap = surge >= 0.4;
  r.push();
  r.translate(0, 0.54 - surge * 0.15, 0.78);
  if (!heap) r.rotateZ(laundry);
  r.material('cloth');
  for (let i = 0; i < 3; i++) {
    if (!heap) r.rotateZ(TAU / 3);
    r.box(heap ? (i - 1) * 0.14 : 0, heap ? -0.02 : 0.12, 0, 0.18, 0.09, 0.06, laundryColors[i], 0);
  }
  r.pop();
}

function washerWindow(r: Renderer3D, p: Motion, fallback: boolean) {
  if (!p.life || p.calm) return;
  const state = washerPose(p, washScratch);
  if (fallback) washerLaundry(r, state);
  const { phase, cling, slosh, dry, door, tilt } = state;
  r.push();
  r.translate(0, 0.54, 0.835);
  if (fallback && dry < 0.98) {
    r.push();
    r.rotateZ(tilt);
    r.material('satin');
    r.box(0, -0.18 - dry * 0.10, -0.012, 0.49 - dry * 0.29, 0.13 * (1 - dry), 0.03, washWater, 0);
    r.pop();
  }
  if (cling > 0.06) {
    r.push();
    r.rotateZ(phase);
    r.material('cloth');
    r.glow(0.38);
    for (let segment = 0; segment < 12; segment++) {
      r.box(0, 0.257, 0, 0.146 * cling, 0.102 * cling, 0.018, laundryColors[segment % laundryColors.length], 0);
      r.rotateZ(TAU / 12);
    }
    r.pop();
  }
  if (slosh > 0.05 && dry < 0.8 && door < 0.2) {
    r.rotateZ(-0.46 * Math.sin(p.clock * 24) * slosh);
    r.material('satin');
    r.glow(0.82);
    const splash = slosh * (1 - dry);
    r.box(0, -0.21 + slosh * 0.23, 0.070, 0.50 * splash, 0.060 * splash, 0.013, washCrest, 0);
    r.box(0.105 * splash, -0.21 + slosh * 0.30, 0.072, 0.23 * splash, 0.049 * splash, 0.013, washCrest, 0);
    r.box(0.15 * splash, -0.21 + slosh * 0.46, 0.073, 0.067 * splash, 0.045 * splash, 0.013, washCrest, 0);
    r.box(-0.12 * splash, -0.21 + slosh * 0.38, 0.073, 0.049 * splash, 0.033 * splash, 0.013, washCrest, 0);
  }
  r.pop();
}

function grillClap(refill: number, calm: boolean) {
  if (calm || refill === 0) return 0;
  const t = 2 - refill;
  return 0.96 * smooth(t / 0.11) * (1 - smooth((t - 0.39) / 0.16))
    - 0.31 * smooth((t - 0.39) / 0.16) * (1 - smooth((t - 0.55) / 0.07))
    + 0.21 * smooth((t - 0.58) / 0.08) * (1 - smooth((t - 0.66) / 0.14))
    + 0.44 * smooth((t - 0.80) / 0.25) * (1 - smooth((t - 1.83) / 0.17));
}

/** Delay the replacements so each falls through the open lid in turn. */
export function grillRestock(refill: number, slot: number, calm: boolean) {
  if (refill === 0) return 0;
  const time = 2 - refill - 1.06 - slot * 0.24;
  if (calm || time < 0) return -1;
  if (time < 0.32) return 1.25 * (1 - (time / 0.32) ** 2);
  return 0.12 * Math.sin(Math.PI * smooth((time - 0.32) / 0.14));
}

const cookedFood = hex(0xba5025);
function drawRestock(r: Renderer3D, p: Motion, y: number, z: number, food: number, roll: number) {
  for (let slot = 0; slot < 3; slot++) {
    const drop = grillRestock(p.life?.refill ?? 0, slot, p.calm);
    if (drop < 0) continue;
    const x = (slot - 1) * 0.15;
    r.push();
    r.translate(x + roll * 0.09, y + 0.074 + food + drop, z + x * 0.3);
    r.rotateZ(roll * 4);
    r.rotateX(Math.PI / 2);
    r.cylinder(0, 0, 0, 0.065, 0.40, cookedFood);
    r.pop();
  }
}

const hotCoal = hex(0xf97332);

function drawHeat(r: Renderer3D, kart: Kart, pose: Pose, calm: boolean) {
  if (kart.kart !== 'comete' || pose.life.throttle <= 0.075) return;
  r.material('matte');
  r.glow(calm ? 0.8 : pose.life.throttle * 1.8);
  for (let i = -1; i <= 1; i++) r.box(i * 0.13, 0.765, 1.20 + i * 0.055, 0.07, 0.025, 0.08, hotCoal, 0);
  r.glow(0);
}

function waterSheet(r: Renderer3D, y: number, z: number, width: number, length: number, slope: number, age: number) {
  r.push();
  r.translate(0, y, z);
  r.rotateX(slope);
  r.halo(0, 0, 0, width, sheetBlue, 'puddle', length, z, age);
  r.pop();
}

function drawAir(r: Renderer3D, track: Track, kart: Kart, player: Kart, pose: Pose, light: boolean) {
  const { particles } = pose;
  if (!particles || !nearMachine(track, kart, player)) return;
  drawMachineAir(r, particles, particles.length / (light ? 2 : 1));
  const t = pose.life.impact;
  if (kart.kart === 'lame' && t < 0.47) {
    const flow = clamp(t / 0.09, 0, 1) * clamp((0.47 - t) / 0.17, 0, 1);
    r.push();
    r.scale(0.38 + 0.62 * flow, 1, 1);
    sheetBlue[3] = flow;
    waterSheet(r, 0.42, 1.02, 0.56, 0.47, 0.44, t);
    waterSheet(r, 0.23, 1.39, 0.67, 0.46, 0.45, t);
    waterSheet(r, 0.09, 1.78, 0.81, 0.46, 0.23, t);
    r.pop();
  }
}

function drawRoad(r: Renderer3D, show: Show, track: Track, karts: readonly Kart[], player: Kart) {
  for (let i = 0; i < karts.length; i++) {
    const { particles } = show.poses[i];
    if (particles && nearMachine(track, karts[i], player)) drawMachineRoad(r, particles, particles.length / (show.light ? 2 : 1), track, player, karts[i] === player);
  }
}

/** Links that follow each other, each one a little later than the one before. `anchor` is where the machine holds them. */
function drawChain(r3: Renderer3D, kart: Kart, pose: Pose, clock: number, calm: boolean, anchor: NonNullable<Architecture['chain']>): void {
  const chain = CHAINS[kart.pilot];
  const { wide, tall, long, colors, y, z, drop } = chain;
  const count = Math.min(chain.count, anchor.maxLinks ?? chain.count);
  const wind = clamp(kart.vs / 40, 0, 1.2);
  r3.push();
  r3.translate(0, anchor.y ?? y, anchor.z ?? z);
  r3.material('cloth');
  r3.rotateX(drop * (1.6 - wind) + (drop < 0 ? 0 : 0.25 * (1 - Math.min(1, wind))));
  for (let i = 0; i < count; i++) {
    const wave = calm ? 0 : Math.sin(clock * 15 - i * 1.1) * 0.1 * wind;
    r3.rotateY((calm ? 0 : pose.sway * 1.5) / count + wave * 0.7);
    r3.rotateX(wave + (drop / count) * (1.2 - wind));
    const share = 1 - (i / count) * 0.35;
    r3.box(0, 0, long / 2, wide * share, tall * share, long * 1.08, colors[i % colors.length], 0);
    r3.translate(0, 0, long);
  }
  r3.pop();
}

/** Lines of air, only when one goes faster than usual: low and short, along both edges of the road, none on the sky. */
function wind(r3: Renderer3D, track: Track, kart: Kart, clock: number): void {
  const force = kart.boost > 0 ? clamp(kart.boost * 3, 0, 1) : 0;
  if (force === 0) return;
  r3.push();
  stand(r3, track, kart.s, kart.d * 0.8, kart.y);
  r3.rotateX(Math.atan(read(track.slope, kart.s)));
  r3.material('matte');
  r3.glow(1);
  for (let i = 0; i < 18; i++) {
    const [side, far, long] = [i % 2 ? 1 : -1, 3.4 + ((i * 7) % 5) * 0.8, 1.6 + (i % 3) * 0.7];
    const z = 4 - ((((i * 13.7 - clock * (70 + (i % 5) * 9)) % 40) + 40) % 40);
    r3.box(side * far, 0.35 + ((i * 5) % 4) * 0.35, z, 0.05, 0.05, long, [1, 1, 1, 0.7 * force], 0);
  }
  r3.pop();
}

export function drawSparks(r3: Renderer3D, { sparks }: Show): void {
  for (const { x, y, z, vx, vy, vz, life, full, size, color, long } of sparks) {
    if (life <= 0) continue;
    const share = life / full;
    if (long === 0) {
      r3.halo(x, y, z, size * (3 - 2 * share), [color[0], color[1], color[2], 0.22 * share]);
      continue;
    }
    r3.push();
    r3.translate(x, y, z);
    if (long < 0) {
      r3.rotateY(life * 7 + x);
      r3.rotateX(life * 9 + z);
      r3.glow(0.5);
      r3.box(0, 0, 0, size, 0.01, size * 1.6, color, 0);
      r3.pop();
      continue;
    }
    r3.rotateY(Math.atan2(-vx, -vz));
    r3.rotateX(Math.atan2(vy, Math.hypot(vx, vz)));
    r3.material('matte');
    r3.glow(1.8);
    r3.box(0, 0, 0, size * share, size * share, (0.16 + 0.12 * long) * (0.4 + 0.6 * share), color, 0);
    r3.pop();
  }
}

function drawFallback(id: KartId, r: Renderer3D, m: Motion, body: Color, trim: Color, pilot: PilotId, light: boolean) {
  if (m.calm || !m.life) return false;
  if (id === 'frelon') drawLiveHands(r, m, body, trim, light);
  else if (id === 'bulldog') drawLiveDeadlift(r, m, body, trim, pilot, light);
  else return false;
  return true;
}

export const machineEffects = { advanceMachine, drawFallback, grillClap, drawRestock, washerDoor, washerWindow,
  drawHeat, drawAir, drawRoad, drawChain, drawSparks, wind };
