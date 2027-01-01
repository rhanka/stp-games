import { half } from '../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../gl3d/scene';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import { modelTiers, type ModelPart } from '../../gl3d/wcr1/models';
import { ARCHITECTURES, grillPose, grillState, type Motion, type WheelDrive } from './kartMachines';
import { armPose, armState, barbellPose, barbellState, grillRestock, washerPose, washerState } from './machineEffects';
import { clamp } from './maths';
import { LOOKS } from './karts3d';
import { atlasPage, ownerOf, riderOf, seatRider } from './kartSeats';
import type { KartId, PilotId } from './state';

const directory = './kart-models/v2/';
const names: Record<KartId, string> = { comete: 'flambee', lame: 'essorage', frelon: 'bras-en-l-air', bulldog: 'haltere' };
const machines = Object.values(names);
const riders = Object.keys(atlasPage);
type KartTier = 0 | 1;
const retryDelay = 1_500;
const notified = new Set<() => void>();
const notify = () => notified.forEach(change => change());
let retry: ReturnType<typeof setTimeout> | undefined;
function retrySoon() {
  if (!notified.size) return;
  if (retry !== undefined) clearTimeout(retry);
  retry = setTimeout(() => {
    retry = undefined;
    notify();
  }, retryDelay);
}

interface Asset {
  tiers: ReturnType<typeof modelTiers>;
  retryAt: number[];
}
const models = new Map<string, Asset>();
let available: ReadonlySet<string> | undefined;
let cataloguePending = false;
let catalogueRetryAt = 0;

function catalogueReady() {
  if (globalThis.navigator?.onLine === false || !globalThis.location) return false;
  if (available) return true;
  if (cataloguePending || Date.now() < catalogueRetryAt) return false;
  cataloguePending = true;
  void fetch(directory + 'models.json', { signal: AbortSignal.timeout(10_000) })
    .then(async reply => {
      if (!reply.ok) throw new Error('No kart models');
      const names: unknown = await reply.json();
      if (!Array.isArray(names)) throw new Error('Invalid kart catalogue');
      available = new Set(names);
    }).catch(() => {
      catalogueRetryAt = Date.now() + retryDelay;
      retrySoon();
    }).finally(() => {
      cataloguePending = false;
      if (available) notify();
    });
  return false;
}

function want(name: string, tier: KartTier) {
  if (!available?.has(name)) return;
  let asset = models.get(name);
  if (!asset) {
    const retryAt = [0, 0];
    const tiers = modelTiers(tier => ({
      mesh: directory + name + (tier === 0 ? '-low.car' : '-medium.car'),
      atlas: directory + 'karts-color.webp',
    }), () => {
      for (const tier of [0, 1] as const) {
        if (retryAt[tier] === -1 && !tiers.pending(tier)) {
          retryAt[tier] = tiers.best(tier, true) ? 0 : Date.now() + retryDelay;
          if (retryAt[tier]) retrySoon();
        }
      }
      notify();
    });
    asset = { tiers, retryAt };
    models.set(name, asset);
  }
  const { tiers, retryAt } = asset;
  if (retryAt[tier] === -1 || Date.now() < retryAt[tier] || tiers.best(tier, true)) return;
  retryAt[tier] = -1;
  tiers.want(tier);
  if (tiers.best(tier, true)) retryAt[tier] = 0; // Shared cache hit.
}

const fast = (r: Renderer3D) => r.level === 'high' || r.level === 'medium';
const prebuilt = () => {};
const emptyGlass: Model = { vertices: new Float32Array(0), indices: new Uint16Array(0) };



// A washer mesh also reports its door angle so the Sprint paint follows the hinge.
export type KartMesh = (r: Renderer3D, m: Motion, drive: WheelDrive, x: number, y: number, drop: number, lean: number, dive: number) => true | number;

const ARM_LENGTH = 0.866;
const ARM_JOINTS = 5;
const BAR_HALF = 1.073;

interface GeometryPart extends ModelPart {
  joint: number;
  page: number;
  bend?: (x: number, y: number) => number;
}

const unormHalf = (h: number) => h ? (1 + (h & 1023) / 1024) * 2 ** ((h >> 10) - 15) : 0;

/** Rest positions also serve the shadow pass. The fraction of within.z blends adjacent joints. */
function combine(parts: readonly GeometryPart[], atlas: ImageBitmap | undefined, tint?: number): Model {
  const vertices = new Float32Array(parts.reduce((size, { model }) => size + model.vertices.length, 0));
  const indices = new Uint32Array(parts.reduce((size, { model }) => size + model.indices.length, 0));
  const packed = new Uint16Array(vertices.buffer);
  const colors = new Uint8Array(vertices.buffer);
  let start = 0, first = 0;
  for (const { model, pivot, joint, page, bend } of parts) {
    vertices.set(model.vertices, start * MODEL_FLOATS);
    for (let v = start * MODEL_FLOATS; v < start * MODEL_FLOATS + model.vertices.length; v += MODEL_FLOATS) {
      const along = bend?.(vertices[v], vertices[v + 1]) ?? 0;
      for (let axis = 0; axis < 3; axis++) vertices[v + axis] += pivot[axis];
      const uv = v * 2 + 16;
      packed[uv + 2] = half(joint + 1 + along);
      if (packed[uv + 3]) {
        packed[uv] = half((unormHalf(packed[uv]) + (page % 2)) / 2);
        packed[uv + 1] = half((unormHalf(packed[uv + 1]) + (page >> 1)) / 2);
        if (packed[uv + 3] === half(-3)) {
          if (tint === undefined) packed[uv + 3] = half(-1);
          else {
            colors[v * 4 + 20] = tint >> 16;
            colors[v * 4 + 21] = (tint >> 8) & 255;
            colors[v * 4 + 22] = tint & 255;
          }
        }
      } else packed[uv + 3] = half(-2);
    }
    model.indices.forEach((index, i) => { indices[first + i] = index + start; });
    start += model.vertices.length / MODEL_FLOATS;
    first += model.indices.length;
  }
  return { vertices, indices, atlas };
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
const tailSlot = 15;
// The preview gives the last joint to the head. The race uses it for the tail.
const headSlot = tailSlot;
const rows = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const offset: [number, number, number] = [0, 0, 0];
function matrix(a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) {
  rows[0] = a; rows[1] = b; rows[2] = c;
  rows[3] = d; rows[4] = e; rows[5] = f;
  rows[6] = g; rows[7] = h; rows[8] = i;
  return rows;
}
function shift(x: number, y: number, z: number) {
  offset[0] = x; offset[1] = y; offset[2] = z;
  return offset;
}
const rotateX = (angle: number) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return matrix(1, 0, 0, 0, c, -s, 0, s, c);
};
const rotateY = (angle: number) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return matrix(c, 0, s, 0, 1, 0, -s, 0, c);
};
const rotateZ = (angle: number, scale = 1) => {
  const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale;
  return matrix(c, -s, 0, s, c, 0, 0, 0, 1);
};
const grillScratch = grillState();

function animateGrill(joints: Float32Array, parts: readonly ModelPart[], m: Motion) {
  const { lid, lift, food, roll } = grillPose(m, grillScratch);
  joint(joints, 5, rotateX(-lid), parts[6].pivot, shift(0, lift, 0), true);
  for (let i = 7; i <= 9; i++) {
    const drop = grillRestock(m.life?.refill ?? 0, i - 7, m.calm);
    const away = drop < 0;
    const c = away ? 0 : Math.cos(roll * 4), s = away ? 0 : Math.sin(roll * 4);
    joint(joints, i - 1, matrix(c, -s, 0, s, c, 0, 0, 0, away ? 0 : 1), parts[i].pivot, shift(roll * 0.09, food + Math.max(0, drop), 0), true);
  }
}

const armSlots = [5, 10] as const;
const armScratch = armState();
const armPivot: [number, number, number] = [0, 0, 0];
function animateArms(joints: Float32Array, parts: readonly ModelPart[], m: Motion) {
  for (const slot of armSlots) {
    const root = parts[slot + 1].pivot;
    const side = Math.sign(root[0]);
    for (let segment = 0; segment < ARM_JOINTS; segment++) {
      const t = segment / (ARM_JOINTS - 1);
      const { x, y, z, pitch, cuff } = armPose(m, t, side, armScratch);
      const a = Math.cos(pitch), b = Math.sin(pitch);
      armPivot[0] = root[0] + side * t * 0.388;
      armPivot[1] = root[1] + t * ARM_LENGTH;
      armPivot[2] = root[2] + t * 0.038;
      joint(joints, slot + segment, matrix(cuff, 0, 0, 0, a, -b * cuff, 0, b, a * cuff), armPivot, shift(x, y, z), true);
    }
  }
}

function animateWasher(joints: Float32Array, parts: readonly ModelPart[], motion: Motion, out: ReturnType<typeof washerState>) {
  const state = washerPose(motion, out);
  joint(joints, 5, rotateY(-state.door), parts[6].pivot, origin, true);
  joint(joints, 6, rotateZ(state.phase), parts[7].pivot, origin, true);
  const fall = motion.calm ? (motion.life?.brake ?? 0) * (1 - state.cling) * 0.035 : state.surge * 0.11;
  const spill = motion.calm && motion.action === 'hit' ? Math.sin(state.door) * 0.19 : 0;
  joint(joints, 7, rotateZ(state.laundry, 1 - (motion.calm ? 0 : state.surge * 0.20) + state.cling * 0.21), parts[8].pivot, shift(0, -fall, spill), true);
  return state;
}

const barPivot: [number, number, number] = [0, 0, 0];
function barJoint(joints: Float32Array, slot: number, pivot: Vec3, x: number, state: ReturnType<typeof barbellState>, calm: boolean) {
  const bend = calm ? 0 : state.bend;
  const a = Math.cos(state.slide), b = Math.sin(state.slide);
  const roll = state.slide + Math.atan(2 * bend * x);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const yaw = -Math.atan(2 * state.bow * x), c = Math.cos(yaw), s = Math.sin(yaw);
  const height = bend * x * x;
  joint(joints, slot, matrix(cr * c, -sr, cr * s, sr * c, cr, sr * s, -s, 0, c), pivot,
    shift(a * x - b * height - pivot[0], b * x + a * height + state.lift, state.bow * x * x), true);
}

function animateBarbell(joints: Float32Array, parts: readonly ModelPart[], state: ReturnType<typeof barbellState>, calm: boolean) {
  const shaft = parts[6].pivot;
  barPivot[1] = shaft[1];
  barPivot[2] = shaft[2];
  for (let index = 0; index < 5; index++) {
    barPivot[0] = (index / 2 - 1) * BAR_HALF;
    barJoint(joints, 5 + index, barPivot, barPivot[0], state, calm);
  }
  for (let slot = 10; slot <= 11; slot++) {
    const pivot = parts[slot + 1].pivot;
    const x = pivot[0] - Math.sign(pivot[0]) * state.inward;
    barJoint(joints, slot, pivot, x, state, calm);
  }
}

interface Geometry {
  opaque: Model;
  glass?: Model;
  tail?: Vec3;
  head?: Vec3;
}
const compiled = new Map<string, Geometry>();

function compile(id: KartId, pilot: PilotId, parts: readonly ModelPart[], rider: readonly ModelPart[], garage: boolean): Geometry {
  const page = atlasPage[ownerOf[id]];
  const atlas = parts[0].model.atlas;
  const tint = pilot === ownerOf[id] ? undefined : LOOKS[pilot].tail;
  const source = riderOf[pilot];
  const fitted = seatRider(id, source, rider);
  const solid: GeometryPart[] = [{ ...parts[0], joint: 0, page }];
  for (let i = 2; i < parts.length; i++) {
    if (id === 'lame' && i === 9) continue;
    const bend = id === 'frelon' && (i === 6 || i === 11)
      ? (_x: number, y: number) => clamp(y / ARM_LENGTH, 0, 1) * (ARM_JOINTS - 1)
      : id === 'bulldog' && i === 6 ? (x: number) => clamp((x / BAR_HALF + 1) * 2, 0, 4) : undefined;
    solid.push({ ...parts[i], joint: i - 1, page, bend });
  }
  for (const [i, model] of fitted.fitted.entries()) {
    solid.push({ model, pivot: origin, page: atlasPage[source], joint: i === 4 && garage ? headSlot : i === 5 && !garage ? tailSlot : 0 });
  }
  const pane = parts[1];
  const glass = pane.model.indices.length
    ? combine([{ ...pane, joint: 8, page }, { ...parts[9], joint: 9, page }], atlas, tint)
    : undefined;
  return { opaque: combine(solid, atlas, tint), glass, tail: garage ? undefined : fitted.tail, head: garage ? fitted.head : undefined };
}

function mesh(id: KartId, parts: readonly ModelPart[], geometry: Geometry, key: string, garage: boolean): KartMesh {
  const wheelsOf = ARCHITECTURES[id].wheels;
  const wheels = parts.slice(2, 6).flatMap(({ model, pivot }, slot) => {
    if (!model.indices.length) return [];
    const distance = (wheel: typeof wheelsOf[number]) => Math.hypot(wheel.x - pivot[0], wheel.z - pivot[2]);
    const nearest = wheelsOf.reduce((best, wheel, i) => distance(wheel) < distance(wheelsOf[best]) ? i : best, 0);
    return [{ pivot, slot, nearest }];
  });
  const water = id === 'lame' ? parts[9] : undefined;
  const washState = water && washerState();
  const barState = id === 'bulldog' && parts.length > 6 ? barbellState() : undefined;
  const glass = parts[1];
  const machineJoints = id === 'frelon' ? armSlots[1] + ARM_JOINTS : id === 'lame' ? 10 : parts.length - 1;
  const joints = new Float32Array((geometry.head ? headSlot + 1 : geometry.tail ? tailSlot + 1 : machineJoints) * 12);
  const rig = { ...geometry.opaque, joints };
  const glazing = geometry.glass && { ...geometry.glass, joints };
  const glassKey = key + '-glass';
  const opaqueBake = () => rig;
  const glassBake = () => glazing ?? emptyGlass;
  return (r, m, drive, x, y, drop, lean, dive) => {
    const bar = barState && barbellPose(m, barState);
    if (bar) drop -= bar.squat;
    const c = Math.cos(lean), s = Math.sin(lean), d = Math.cos(dive), t = Math.sin(dive);
    joint(joints, 0, matrix(c, -s*d, s*t, s, c*d, -c*t, 0, t, d), origin, shift(c*x - s*d*y, drop + s*x + c*d*y, t*y));
    const spin = m.calm ? 0 : -drive.spin;
    const cs = Math.cos(spin), ss = Math.sin(spin);
    for (const { pivot, slot, nearest } of wheels) {
      const turn = slot < 2 ? drive.steer : 0;
      const ct = Math.cos(turn), st = Math.sin(turn);
      joint(joints, slot + 1, matrix(ct, st*ss, st*cs, 0, cs, -ss, -st, ct*ss, ct*cs), pivot,
        shift(0, m.calm ? 0 : drive.bounce(nearest), 0));
    }
    if (parts.length > 6 && id === 'comete') animateGrill(joints, parts, m);
    if (parts.length > 6 && id === 'frelon') animateArms(joints, parts, m);
    if (bar) animateBarbell(joints, parts, bar, m.calm || !m.life);
    const wash = washState && animateWasher(joints, parts, m, washState);
    if (geometry.tail) {
      const sway = m.calm ? 0 : (m.sway ?? m.steer) * 0.68 + Math.sin(m.clock * 12) * m.speed * 0.10;
      joint(joints, tailSlot, rotateY(id === 'lame' ? 1.18 + sway * 0.30 : sway), geometry.tail, origin, true);
    }
    if (geometry.head) joint(joints, headSlot, rotateX(m.greeting ?? 0), geometry.head, origin, true);
    if (garage) {
      for (const { pivot: [x, radius, z] } of wheels) {
        if (radius > 0) r.shadow(x, 0.018, z, 0.32 + radius * 0.6, 0.4 + radius * 0.9);
      }
    }
    r.material('satin');
    r.still(key, opaqueBake, prebuilt, rig);
    if (glazing) {
      joint(joints, 8, rotateY(-(wash?.door ?? 0)), glass.pivot, origin, true);
      if (water && wash) {
        const a = Math.cos(wash.tilt), b = Math.sin(wash.tilt);
        const surge = m.calm ? wash.surge : wash.slosh * 0.83;
        const c = Math.cos(surge), s = Math.sin(surge);
        const visible = Number(wash.dry < 0.98), h = visible * (1 - wash.dry * 0.9);
        joint(joints, 9, matrix(a * visible, -b*c*h, b*s*visible, b*visible, a*c*h, -a*s*visible, 0, s*h, c*visible),
          water.pivot, shift(0, -wash.dry * 0.29 + (m.calm ? 0 : surge * 0.17), -surge * 0.09), true);
      }
    }
    if (glazing || garage) r.still(glassKey, glassBake, prebuilt, glazing ?? emptyGlass, true);
    return wash?.door ?? true;
  };
}

function ready(id: KartId, pilot: PilotId, tier: KartTier, instance: string) {
  const parts = models.get(names[id])?.tiers.best(tier, true);
  const rider = models.get(riderOf[pilot])?.tiers.best(tier, true);
  if (!parts || !rider) return undefined;
  const key = id + '-' + pilot + '-' + tier;
  let geometry = compiled.get(key);
  if (!geometry) {
    geometry = compile(id, pilot, parts, rider, false);
    compiled.set(key, geometry);
  }
  return mesh(id, parts, geometry, 'imported-' + instance + '-' + tier, false);
}

const garageMeshes = new Map<string, { parts: ModelPart[]; rider: ModelPart[]; draw: KartMesh }>();
function inGarage(id: KartId, pilot: PilotId) {
  const parts = models.get(names[id])?.tiers.best(1);
  const rider = models.get(riderOf[pilot])?.tiers.best(1);
  if (!parts || !rider) return;
  // Reuse the still keys so the renderer drops the buffers when the model state changes.
  const key = 'imported-garage-' + id + '-' + pilot;
  const cached = garageMeshes.get(key);
  if (cached?.parts === parts && cached.rider === rider) return cached.draw;
  const draw = mesh(id, parts, compile(id, pilot, parts, rider, true), key, true);
  garageMeshes.set(key, { parts, rider, draw });
  return draw;
}

export type RaceMeshes = (r: Renderer3D, i: number) => KartMesh | undefined;
export const kartModels = {
  watch(change: () => void) {
    notified.add(change);
    globalThis.addEventListener?.('online', change);
    return () => {
      notified.delete(change);
      globalThis.removeEventListener?.('online', change);
    };
  },
  prepare(id: KartId, r: Renderer3D, pilot: PilotId = ownerOf[id]) {
    if (!catalogueReady()) return;
    if (fast(r)) {
      want(names[id], 1);
      want(riderOf[pilot], 1);
    }
    for (const name of machines) want(name, 0);
    for (const name of riders) want(name, 0);
  },
  preview(r: Renderer3D, id: KartId, pilot: PilotId, center: boolean) {
    const medium = center && fast(r);
    if (catalogueReady()) {
      const tier = medium ? 1 : 0;
      for (const name of [names[id], riderOf[pilot]]) {
        if (medium || !models.get(name)?.tiers.best(1, true)) want(name, tier);
      }
    }
    return inGarage(id, pilot);
  },
  race(grid: readonly { kart: KartId; pilot: PilotId }[], seat: number): RaceMeshes {
    const low: (KartMesh | undefined)[] = [];
    let medium: KartMesh | undefined;
    let checkAt = 0;
    const mine = grid[seat];
    const slots = grid.map((_, i) => 'seat-' + i);
    return (r, i) => {
      if (Date.now() >= checkAt) {
        checkAt = Date.now() + 400;
        this.prepare(mine.kart, r, mine.pilot);
      }
      const { kart, pilot } = grid[i];
      low[i] ??= ready(kart, pilot, 0, slots[i]);
      if (i !== seat) return low[i];
      medium ??= ready(kart, pilot, 1, slots[i]);
      return (fast(r) ? medium : low[i]) ?? low[i] ?? medium;
    };
  },
};
