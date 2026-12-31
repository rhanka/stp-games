import type { Renderer3D } from '../../gl3d/types';
import { latheFaces } from '../../gl3d/faces';
import { soup } from '../../gl3d/surfaces';
import { approach } from '../../gl3d/camera';
import { stand, type Pose, type Show } from './show';
import type { Architecture } from './kartMachines';
import { CHAINS } from './karts3d';
import { clamp } from './maths';
import { hex } from './solid';
import type { Kart } from './state';
import { groundAt, isWater, placeAt, read, slopeAt, wrap, type Place, type Track } from './track';

type Kind = 'smoke' | 'exhaust' | 'food' | 'spark' | 'water' | 'puddle' | 'sock';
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
    if (p.life > p.age && (kind !== 'food' || p.kind === 'food')) continue;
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
    if (p.kind === 'smoke' || p.kind === 'exhaust') continue;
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
const dropLight = hex(0xd8faff);
const dropMesh = (() => {
  const { points, indices } = latheFaces([[0, -0.47], [0.30, -0.25], [0.21, 0.05], [0, 0.55]], 5);
  return soup(points.flatMap(point => point.slice(0, 3)), points.flatMap(point => point.slice(3)), indices);
})();
const water: [number, number, number, number] = [0.16, 0.65, 0.88, 0];
const waterRim: [number, number, number, number] = [0.77, 0.96, 1, 0];
const road: Place = { x: 0, y: 0, z: 0, wayX: 0, wayZ: -1 };

const puddleMesh = (() => {
  const points = [0, 0, 0];
  const rimPoints: number[] = [];
  const fill: number[] = [];
  const rim: number[] = [];
  const corners = 20;
  for (let i = 0; i < corners; i++) {
    const angle = i * Math.PI * 2 / corners;
    const x = Math.cos(angle) * (0.45 + 0.04 * Math.cos(angle * 5 + 0.4));
    const z = Math.sin(angle) * 0.5;
    points.push(x, 0, z);
    rimPoints.push(x, 0, z, x * 0.89, 0, z * 0.95);
    const next = (i + 1) % corners;
    fill.push(0, next + 1, i + 1);
    rim.push(i * 2, next * 2 + 1, next * 2, i * 2, i * 2 + 1, next * 2 + 1);
  }
  return {
    fill: soup(points, points.map((_, i) => Number(i % 3 === 1)), fill),
    rim: soup(rimPoints, rimPoints.map((_, i) => Number(i % 3 === 1)), rim),
  };
})();

const waterSheet = soup([
  -0.26, 0.50, 0.83, 0.25, 0.51, 0.83, -0.33, 0.38, 1.18, 0.36, 0.31, 1.22,
  -0.38, 0.13, 1.59, 0.37, 0.15, 1.62, -0.46, 0.04, 1.99, 0.39, 0.045, 1.98,
], Array.from({ length: 24 }, (_, i) => Number(i % 3 === 1)), [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5, 5, 6, 7]);
const sheetBlue: [number, number, number, number] = [0.43, 0.81, 0.96, 0];
const sheetLight: [number, number, number, number] = [0.89, 0.99, 1, 0];

function drawMachineAir(r: Renderer3D, pool: Particle[], limit: number) {
  for (let i = 0; i < limit; i++) {
    const p = pool[i];
    if (p.age >= p.life || (p.kind !== 'smoke' && p.kind !== 'exhaust' && p.kind !== 'spark')) continue;
    const t = p.age / p.life;
    if (p.kind === 'spark') {
      r.material('matte');
      r.glow(1.5);
      r.box(p.x, p.y, p.z, 0.025, 0.044, 0.025, ember, 0);
      r.glow(0);
    } else if (p.kind === 'smoke') {
      const size = (0.33 + p.turn * 0.58) * (0.52 + 0.60 * Math.sqrt(t));
      p.color[3] = (0.58 + p.turn * 0.42) * clamp(t * 14 + 0.33, 0, 1) * clamp((1 - t) * 3.3, 0, 1);
      r.halo(p.x, p.y, p.z, size, p.color, 'mist');
    } else {
      const size = 0.73 + t * 0.34;
      p.color[3] = p.turn * (1 - t) * clamp(0.62 + t * 3.5, 0, 1);
      const ceiling = p.kind === 'exhaust' ? 1.43 : 1.24;
      r.halo(p.x, Math.min(p.y, ceiling - size / 2), p.z, size, p.color, 'mist');
    }
  }
}

function drawMachineRoad(r: Renderer3D, pool: Particle[], limit: number, track: Track, player: Kart) {
  for (let i = 0; i < limit; i++) {
    const p = pool[i];
    if (p.kind === 'smoke' || p.kind === 'exhaust' || p.kind === 'spark' || p.age >= p.life || Math.min(wrap(track, p.z - player.s), wrap(track, player.s - p.z)) > 30) continue;
    placeAt(road, track, p.z, p.x);
    if (p.kind === 'puddle') {
      const grow = clamp((p.age - 0.09) / 0.30, 0, 1);
      const alpha = grow * clamp((p.life - p.age) / 0.45, 0, 1);
      if (alpha > 0) {
        water[3] = 0.63 * alpha;
        waterRim[3] = 0.94 * alpha;
        r.push();
        r.translate(road.x, p.y, road.z);
        r.rotateY(Math.atan2(-road.wayX, -road.wayZ));
        r.rotateX(Math.atan(slopeAt(track, p.z, p.x)));
        r.scale(0.67 + grow * 0.93, 1, 0.46 + grow * 3.54);
        r.material('satin');
        r.glow(0.32);
        r.mesh(puddleMesh.fill, 0, 0, 0, water);
        r.mesh(puddleMesh.rim, 0, 0.014, 0, waterRim);
        r.pop();
      }
      continue;
    }
    if (p.kind === 'water') {
      const size = (0.13 + p.turn * 0.12) * (1 - p.age / p.life);
      r.push();
      r.translate(road.x, p.y, road.z);
      r.rotateZ(Math.atan2(p.vx, Math.max(2.3, -p.vy)));
      r.scale(size, size * 1.2, size);
      r.material('satin');
      r.glow(0.46);
      r.mesh(dropMesh, 0, 0, 0, dropLight);
      r.pop();
      continue;
    }
    r.push();
    r.translate(road.x, p.y, road.z);
    r.rotateY(Math.atan2(-road.wayX, -road.wayZ));
    r.rotateY(p.turn * 0.8);
    if (p.kind === 'sock') {
      r.rotateX(p.turn);
      r.material('cloth');
      r.box(0, 0, 0, 0.20, 0.10, 0.45, sockCloth, 0.035);
      r.box(0, 0.13, -0.14, 0.20, 0.28, 0.16, sockCloth, 0.025);
      r.box(0, 0.23, -0.14, 0.204, 0.050, 0.165, sockStripe, 0.012);
    } else {
      r.material('enamel');
      const height = p.y - groundAt(track, p.z, p.x) - 0.13;
      const flip = p.bounces < 2 ? clamp(height / 0.27, 0, 1) : 0;
      r.rotateX(Math.PI / 2 + flip * Math.sin(p.turn) * 1.17);
      r.rotateZ(flip * 0.54);
      r.rotateY(p.turn);
      r.mesh(sausageMesh, 0, 0, 0, sausage);
      r.material('matte');
      r.box(0, -0.13, 0.134, 0.13, 0.022, 0.022, grillMark, 0);
      r.box(0, 0.10, 0.134, 0.13, 0.022, 0.022, grillMark, 0);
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
    if (hardBrake && !pose.hardBrake && life.refill === 0) {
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

const hotCoal = hex(0xf97332);

function drawHeat(r: Renderer3D, kart: Kart, pose: Pose, calm: boolean) {
  if (kart.kart !== 'comete' || pose.life.throttle <= 0.075) return;
  r.material('matte');
  r.glow(calm ? 0.8 : pose.life.throttle * 1.8);
  for (let i = -1; i <= 1; i++) r.box(i * 0.13, 0.765, 1.20 + i * 0.055, 0.07, 0.025, 0.08, hotCoal, 0);
  r.glow(0);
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
    r.material('satin');
    r.glow(0.40);
    sheetBlue[3] = 0.82 * flow;
    sheetLight[3] = 0.90 * flow;
    r.mesh(waterSheet, 0, 0, 0, sheetBlue);
    r.translate(0.19, 0.018, 0);
    r.scale(0.16 + 0.04 * Math.sin(t * 41), 1, 1);
    r.mesh(waterSheet, 0, 0, 0, sheetLight);
    r.pop();
  }
}

function drawRoad(r: Renderer3D, show: Show, track: Track, karts: readonly Kart[], player: Kart) {
  for (let i = 0; i < karts.length; i++) {
    const { particles } = show.poses[i];
    if (particles && nearMachine(track, karts[i], player)) drawMachineRoad(r, particles, particles.length / (show.light ? 2 : 1), track, player);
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

export const machineEffects = { advanceMachine, drawHeat, drawAir, drawRoad, drawChain, drawSparks, wind };
