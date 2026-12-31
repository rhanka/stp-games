import { half } from '../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../gl3d/scene';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import { modelTiers, type ModelPart } from '../../gl3d/wcr1/models';
import { ARCHITECTURES, grillPose, grillRestock, MACHINES, type Motion, type WheelDrive } from './kartMachines';
import { clamp } from './maths';
import type { KartId, PilotId } from './state';

const directory = './kart-models/v1/';
const names: Record<KartId, string> = { comete: 'flambee', lame: 'essorage', frelon: 'bras-en-l-air', bulldog: 'haltere' };
type KartTier = 0 | 1;
const notified = new Set<() => void>();
const models = new Map<KartId, ReturnType<typeof modelTiers>>();
let catalogue: Promise<readonly string[]> | undefined;

function want(id: KartId, tier: KartTier) {
  if (globalThis.navigator?.onLine === false || !globalThis.location) return;
  catalogue ??= fetch(directory + 'models.json', { signal: AbortSignal.timeout(10_000) })
    .then(reply => {
      if (!reply.ok) throw new Error('No kart models');
      return reply.json() as Promise<string[]>;
    }).catch(() => {
      catalogue = undefined;
      return [];
    });
  const name = names[id];
  void catalogue.then(available => {
    if (!Array.isArray(available) || !available.includes(name)) return;
    let model = models.get(id);
    if (!model) {
      model = modelTiers(tier => ({
        mesh: directory + name + (tier === 0 ? '-low.car' : '-medium.car'),
        atlas: directory + 'atlas/' + name + '-color.webp',
      }), () => notified.forEach(change => change()));
      models.set(id, model);
    }
    model.want(tier);
  });
}

const fast = (r: Renderer3D) => r.level === 'high' || r.level === 'medium';
const prebuilt = () => {};

function drawPart(r: Renderer3D, model: Model, slot: string, glass = false) {
  r.material('satin');
  r.still(slot, () => model, prebuilt, model, glass);
}

export type KartMesh = (r: Renderer3D, m: Motion, drive: WheelDrive, x: number, y: number, drop: number, lean: number, dive: number) => boolean;

const ARM_LENGTH = 0.866;
const ARM_JOINTS = 5;
const BAR_HALF = 1.073;

/** Keep rest positions for shadows. The integer in within.z names the joint, and the fraction blends towards the next one. */
function combine(id: KartId, parts: readonly ModelPart[], firstJoint = 0): Model {
  const vertices = new Float32Array(parts.reduce((size, { model }) => size + model.vertices.length, 0));
  const indices = new Uint32Array(parts.reduce((size, { model }) => size + model.indices.length, 0));
  const packed = new Uint16Array(vertices.buffer);
  let start = 0, first = 0;
  parts.forEach(({ model, pivot }, slot) => {
    vertices.set(model.vertices, start * MODEL_FLOATS);
    const sleeve = id === 'frelon' && (slot === 5 || slot === 10);
    const shaft = id === 'bulldog' && slot === 5;
    for (let v = start * MODEL_FLOATS; v < start * MODEL_FLOATS + model.vertices.length; v += MODEL_FLOATS) {
      const along = sleeve ? clamp(vertices[v + 1] / ARM_LENGTH, 0, 1) * (ARM_JOINTS - 1)
        : shaft ? clamp((vertices[v] / BAR_HALF + 1) * 2, 0, 4) : 0;
      for (let axis = 0; axis < 3; axis++) vertices[v + axis] += pivot[axis];
      packed[v * 2 + 18] = half(firstJoint + slot + 1 + along);
      if (!packed[v * 2 + 19]) packed[v * 2 + 19] = half(-2); // A joint without an atlas sample.
    }
    model.indices.forEach((index, i) => { indices[first + i] = index + start; });
    start += model.vertices.length / MODEL_FLOATS;
    first += model.indices.length;
  });
  return { vertices, indices, atlas: parts[0].model.atlas };
}

/** Row-major transform about a rest-space pivot, optionally in the moving body's frame. */
function joint(out: Float32Array, slot: number, rows: readonly number[], pivot: Vec3, offset: Vec3, body = false) {
  for (let axis = 0; axis < 3; axis++) {
    const i = axis * 3, to = slot * 12 + axis * 4;
    const parent = axis * 4;
    const a = body ? out[parent] : 1;
    for (let col = 0; col < 3; col++) {
      out[to + col] = body ? a * rows[col] + out[parent + 1] * rows[col + 3] + out[parent + 2] * rows[col + 6] : rows[i + col];
    }
    const x = pivot[0] + offset[0], y = pivot[1] + offset[1], z = pivot[2] + offset[2];
    const target = body ? a * x + out[parent + 1] * y + out[parent + 2] * z + out[parent + 3] : pivot[axis] + offset[axis];
    out[to + 3] = target - out[to] * pivot[0] - out[to + 1] * pivot[1] - out[to + 2] * pivot[2];
  }
}

const origin: Vec3 = [0, 0, 0];
const compiled = new WeakMap<readonly ModelPart[], { opaque: Model; glass?: Model }>();

const rotateX = (angle: number) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [1, 0, 0, 0, c, -s, 0, s, c];
};
const rotateY = (angle: number) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
const rotateZ = (angle: number, scale = 1) => {
  const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale;
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};

function animateGrill(joints: Float32Array, parts: readonly ModelPart[], m: Motion) {
  const { lid, lift, food, roll } = grillPose(m);
  joint(joints, 5, rotateX(-lid), parts[6].pivot, [0, lift, 0], true);
  for (let i = 7; i <= 9; i++) {
    const drop = grillRestock(m.life?.refill ?? 0, i - 7, m.calm);
    const away = drop < 0;
    const c = away ? 0 : Math.cos(roll * 4), s = away ? 0 : Math.sin(roll * 4);
    joint(joints, i - 1, [c, -s, 0, s, c, 0, 0, 0, away ? 0 : 1], parts[i].pivot, [roll * 0.09, food + Math.max(0, drop), 0], true);
  }
}

export function armPose(m: Motion, t: number, side: number) {
  const { action, age, calm, clock, life, speed, steer } = m;
  const push = calm ? Number((life?.throttle ?? 0) > 0.12) : life?.throttle ?? 0;
  const brake = calm ? Number((life?.brake ?? 0) > 0.26) : life?.brake ?? 0;
  const wind = (calm ? Number(speed > 0.05) * 0.32 : speed * 0.43) + push * 0.30;
  const impact = life?.impact ?? Infinity;
  const travel = impact - t * 0.15;
  const wave = calm ? (impact < 0.35 ? 0.12 * t : 0)
    : travel > 0 && travel < 0.30 ? 0.20 * Math.sin(travel * 28) * (1 - travel / 0.30) : 0;
  const stunned = action === 'hit' ? (calm ? 0.65 : Math.sin(Math.PI * clamp(age / 0.74, 0, 1))) : 0;
  const fold = Math.max(brake, stunned);
  const lift = action === 'jump' ? 0.13 * Math.min(1, age * 8) : 0;
  const cheer = action === 'podium' ? (calm ? 0.15 : Math.sin(age * (side > 0 ? 8 : 11)) * 0.20) : 0;
  const flutter = calm ? 0 : Math.sin(clock * (20 + push * 17) - t * 5 + side) * (0.018 + 0.045 * push + 0.064 * brake);
  const outside = -steer * 0.43;
  const reach = t * (0.20 * push + lift + cheer - 0.49 * t * fold + wave * 0.5);
  const back = t * t * (wind - 0.94 * fold) + t * (wave + flutter);
  return {
    x: t * t * (outside + flutter + cheer - side * fold * 0.13), y: reach, z: back,
    pitch: t * (wind - fold * 1.24) + wave + flutter,
    cuff: 1 + t * (0.11 * push - 0.30 * fold),
  };
}

function animateArms(joints: Float32Array, parts: readonly ModelPart[], m: Motion) {
  for (const slot of [5, 10]) {
    const root = parts[slot + 1].pivot;
    const side = Math.sign(root[0]);
    for (let segment = 0; segment < ARM_JOINTS; segment++) {
      const t = segment / (ARM_JOINTS - 1);
      const { x, y, z, pitch, cuff } = armPose(m, t, side);
      const a = Math.cos(pitch), b = Math.sin(pitch);
      joint(joints, slot + segment, [cuff, 0, 0, 0, a, -b * cuff, 0, b, a * cuff],
        [root[0] + side * t * 0.388, root[1] + t * ARM_LENGTH, root[2] + t * 0.038], [x, y, z], true);
    }
  }
}

function easing(t: number) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

export function washerPose(m: Motion) {
  const { action, age, calm, life, steer } = m;
  const impact = life?.impact ?? Infinity;
  const bump = Math.min(impact, action === 'landing' ? age : Infinity);
  const door = action === 'hit' ? 1.6 * easing(age / 0.12) * (1 - easing((age - 0.28) / 0.38))
    : action === 'podium' ? 1.27 * easing((age - 0.38) / 0.55)
    : calm && bump < 0.57 ? 1.35
    : 1.42 * easing(bump / 0.105) * (1 - easing((bump - 0.24) / 0.24))
      + 0.13 * easing((bump - 0.48) / 0.035) * (1 - easing((bump - 0.515) / 0.06));
  const rate = life?.drumRate ?? 0;
  const cling = calm ? Number((life?.throttle ?? 0) > 0.12 || action === 'boost') : easing((rate - 2) / 13);
  const phase = calm ? 1.85 * cling : (m.drum ?? 0) + (action === 'podium' ? Math.min(age, 0.74) * (5 - 2 * Math.min(age, 0.74)) : 0);
  const laundry = calm || action === 'podium' ? phase : life?.laundryAngle ?? phase;
  const dry = calm ? Number(bump < 0.57) : easing((bump - 0.055) / 0.32) * (1 - easing((bump - 0.48) / 0.86));
  const brake = calm ? Number((life?.brake ?? 0) > 0.26) : life?.brake ?? 0;
  return { door, phase, cling, laundry, dry, tilt: -steer * 0.38, surge: brake * 0.64 };
}

function animateWasher(joints: Float32Array, parts: readonly ModelPart[], motion: Motion) {
  const state = washerPose(motion);
  joint(joints, 5, rotateY(-state.door), parts[6].pivot, origin, true);
  joint(joints, 6, rotateZ(state.phase), parts[7].pivot, origin, true);
  const fall = (motion.life?.brake ?? 0) * (1 - state.cling) * 0.035;
  const out = motion.action === 'hit' ? Math.sin(state.door) * 0.19 : 0;
  joint(joints, 7, rotateZ(state.laundry, 1 + state.cling * 0.21), parts[8].pivot, [0, -fall, out], true);
  return state;
}

export function barbellPose(m: Motion) {
  const { action, age, calm, life, steer } = m;
  const push = calm ? Number((life?.throttle ?? 0) > 0.12) : life?.throttle ?? 0;
  const brake = calm ? Number((life?.brake ?? 0) > 0.26) : life?.brake ?? 0;
  const t = Math.min(life?.impact ?? Infinity, action === 'landing' ? age : Infinity);
  const damp = 1 - easing(t / 0.48);
  const rebound = calm ? (t < 0.38 ? -0.115 : 0) : -0.24 * Math.sin(Math.min(t, 0.48) * 23) * damp;
  const lift = action === 'jump' ? 0.23 * easing(age / 0.21)
    : action === 'podium' ? 0.24 * Math.sin(Math.PI * easing(age / 0.78))
    : action === 'boost' ? 0.16 * easing(age / 0.27) * (1 - easing((age - 0.43) / 0.36)) : 0;
  const clank = calm ? 0 : 0.10 * Math.sin(m.clock * 41) * brake * (1 - brake);
  return { bend: 0.27 * push + (action === 'boost' ? 0.13 : 0),
    slide: -steer * 0.21, inward: brake * 0.14 + clank, lift: lift + rebound,
    squat: calm ? 0 : 0.13 * easing(t / 0.045) * damp,
  };
}

function barJoint(joints: Float32Array, slot: number, pivot: Vec3, x: number, state: ReturnType<typeof barbellPose>) {
  const a = Math.cos(state.slide), b = Math.sin(state.slide);
  const yaw = -Math.atan(2 * state.bend * x), c = Math.cos(yaw), s = Math.sin(yaw);
  joint(joints, slot, [a*c, -b, a*s, b*c, a, b*s, -s, 0, c], pivot,
    [a * x - pivot[0], b * x + state.lift, state.bend * x * x], true);
}

function animateBarbell(joints: Float32Array, parts: readonly ModelPart[], state: ReturnType<typeof barbellPose>) {
  const shaft = parts[6].pivot;
  for (let index = 0; index < 5; index++) {
    const x = (index / 2 - 1) * BAR_HALF;
    barJoint(joints, 5 + index, [x, shaft[1], shaft[2]], x, state);
  }
  for (let slot = 10; slot <= 11; slot++) {
    const pivot = parts[slot + 1].pivot;
    const x = pivot[0] - Math.sign(pivot[0]) * state.inward;
    barJoint(joints, slot, pivot, x, state);
  }
}

function mesh(id: KartId, parts: readonly ModelPart[], tier: KartTier, instance: string): KartMesh {
  const wheelsOf = ARCHITECTURES[id].wheels;
  const wheels = parts.slice(2, 6).flatMap(({ model, pivot }, slot) => {
    if (!model.indices.length) return [];
    const distance = (wheel: typeof wheelsOf[number]) => Math.hypot(wheel.x - pivot[0], wheel.z - pivot[2]);
    const nearest = wheelsOf.reduce((best, wheel, i) => distance(wheel) < distance(wheelsOf[best]) ? i : best, 0);
    return [{ pivot, slot, nearest }];
  });
  const water = id === 'lame' ? parts[9] : undefined;
  const glass = parts[1];
  const opaqueCount = parts.length - (water ? 2 : 1);
  let geometry = compiled.get(parts);
  if (!geometry) {
    geometry = { opaque: combine(id, [parts[0], ...parts.slice(2, water ? 9 : undefined)]) };
    if (glass.model.indices.length) geometry.glass = combine(id, water ? [glass, water] : [glass], opaqueCount);
    compiled.set(parts, geometry);
  }
  const joints = new Float32Array((opaqueCount + (water ? 2 : geometry.glass ? 1 : 0)) * 12);
  const rig = { ...geometry.opaque, joints };
  const glazing = geometry.glass && { ...geometry.glass, joints };
  const key = 'imported-' + id + '-' + tier + '-' + instance;
  return (r, m, drive, x, y, drop, lean, dive) => {
    const bar = id === 'bulldog' && parts.length > 6 ? barbellPose(m) : undefined;
    if (bar) drop -= bar.squat;
    const c = Math.cos(lean), s = Math.sin(lean), d = Math.cos(dive), t = Math.sin(dive);
    joint(joints, 0, [c, -s*d, s*t, s, c*d, -c*t, 0, t, d], origin, [c*x - s*d*y, drop + s*x + c*d*y, t*y]);
    const spin = m.calm ? 0 : -drive.spin;
    const cs = Math.cos(spin), ss = Math.sin(spin);
    for (const { pivot, slot, nearest } of wheels) {
      const turn = slot < 2 ? drive.steer : 0;
      const ct = Math.cos(turn), st = Math.sin(turn);
      joint(joints, slot + 1, [ct, st*ss, st*cs, 0, cs, -ss, -st, ct*ss, ct*cs], pivot,
        [0, m.calm ? 0 : drive.bounce(nearest), 0]);
    }
    if (parts.length > 6 && id === 'comete') animateGrill(joints, parts, m);
    if (parts.length > 6 && id === 'frelon') animateArms(joints, parts, m);
    if (bar) animateBarbell(joints, parts, bar);
    const wash = water ? animateWasher(joints, parts, m) : undefined;
    if (instance === 'garage') {
      for (const { pivot: [x, radius, z] } of wheels) {
        if (radius > 0) r.shadow(x, 0.018, z, 0.32 + radius * 0.6, 0.4 + radius * 0.9);
      }
    }
    drawPart(r, rig, key);
    if (glazing) {
      joint(joints, opaqueCount, rotateY(-(wash?.door ?? 0)), glass.pivot, origin, true);
      if (water && wash) {
        const a = Math.cos(wash.tilt), b = Math.sin(wash.tilt);
        const c = Math.cos(wash.surge), s = Math.sin(wash.surge);
        const visible = Number(wash.dry < 0.98), h = visible * (1 - wash.dry * 0.9);
        joint(joints, opaqueCount + 1, [a * visible, -b*c*h, b*s*visible, b*visible, a*c*h, -a*s*visible, 0, s*h, c*visible],
          water.pivot, [0, -wash.dry * 0.29, -wash.surge * 0.09], true);
      }
      drawPart(r, glazing, key + '-glass', true);
    }
    return true;
  };
}

function ready(id: KartId, tier: KartTier, instance: string) {
  const parts = models.get(id)?.best(tier, true);
  return parts && mesh(id, parts, tier, instance);
}

const garageMeshes = new Map<string, KartMesh>();
function inGarage(id: KartId, tier: KartTier) {
  const key = id + tier;
  const cached = garageMeshes.get(key);
  if (cached) return cached;
  const found = ready(id, tier, 'garage');
  if (found) garageMeshes.set(key, found);
  return found;
}

export const kartModels = {
  watch(change: () => void) {
    notified.add(change);
    return () => { notified.delete(change); };
  },
  prepare(id: KartId, r: Renderer3D) {
    if (fast(r)) want(id, 1);
    for (const kart of Object.keys(names) as KartId[]) want(kart, 0);
  },
  garage(r: Renderer3D, id: KartId) {
    if (globalThis.navigator?.onLine === false) return false;
    const draw = (fast(r) ? inGarage(id, 1) : undefined) ?? inGarage(id, 0);
    if (!draw) return false;
    const motion: Motion = { calm: true, action: 'rest', age: 0, clock: 0, stage: 0, charge: 0, steer: 0, speed: 0 };
    const drive = { steer: 0, spin: 0, bounce: () => 0 };
    return draw(r, motion, drive, 0, 0, 0, 0, 0);
  },
  race(grid: readonly { kart: KartId; pilot: PilotId }[], seat: number, r: Renderer3D): readonly (KartMesh | undefined)[] {
    if (globalThis.navigator?.onLine === false) return [];
    return grid.map(({ kart, pilot }, i) => {
      if (MACHINES[kart].pilot !== pilot) return;
      if (i === seat && fast(r)) want(kart, 1);
      want(kart, 0);
      const low = ready(kart, 0, 'seat-' + i);
      const medium = i === seat ? ready(kart, 1, 'seat-' + i) : undefined;
      if (!medium) return low;
      return (r, ...args) => (fast(r) ? medium : low)?.(r, ...args) ?? false;
    });
  },
};
