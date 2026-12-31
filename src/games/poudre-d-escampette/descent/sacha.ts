import { half } from '../../../gl3d/bake';
import { materialIndex } from '../../../gl3d/materials';
import { MODEL_FLOATS, type Model } from '../../../gl3d/scene';
import { clamp, near } from '../maths';
import { ground } from './course';
import { drawSacha, type DrawRider, type RiderPose } from './rider';
import type { Craft } from './rules';

const files = import.meta.glob('./assets/*.bin', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;
const JOINTS = 22;
const POSES = 9; // stand, left, right, tuck, crouch, air, grab, landing, fall
const STRIDE = 15;
const MATRIX = JOINTS * 12;
const NOTHING = () => {};

function read(buffer: ArrayBuffer) {
  const data = new DataView(buffer);
  const matrices = new Float32Array(buffer, 16, POSES * MATRIX);
  const count = data.getUint32(8, true);
  const elements = data.getUint32(12, true);
  let offset = 16 + matrices.byteLength;
  if (data.getUint32(0) !== 0x53414331 || data.getUint16(4, true) !== JOINTS || data.getUint16(6, true) !== POSES
    || count > 65535 || elements % 3 || offset + count * STRIDE + elements * 2 !== data.byteLength) {
    throw new Error('Invalid Sacha model');
  }
  const vertices = new Float32Array(count * MODEL_FLOATS);
  const bytes = new Uint8Array(vertices.buffer);
  const shorts = new Uint16Array(vertices.buffer);
  for (let i = 0; i < count; i++, offset += STRIDE) {
    const v = i * MODEL_FLOATS;
    for (let axis = 0; axis < 3; axis++) {
      vertices[v + axis] = data.getInt16(offset + axis * 2, true) / 8192;
      bytes[v * 4 + 12 + axis] = data.getUint8(offset + 6 + axis);
      bytes[v * 4 + 20 + axis] = data.getUint8(offset + 9 + axis);
    }
    bytes[v * 4 + 23] = 255;
    shorts[v * 2 + 12] = half(materialIndex('satin'));
    shorts[v * 2 + 16] = half(data.getUint8(offset + 13));
    shorts[v * 2 + 17] = half(data.getUint8(offset + 14) / 255);
    shorts[v * 2 + 18] = half(data.getUint8(offset + 12));
    shorts[v * 2 + 19] = half(-4);
  }
  const indices = new Uint32Array(elements);
  for (let i = 0; i < elements; i++, offset += 2) indices[i] = data.getUint16(offset, true);
  return { matrices, vertices, indices };
}

type Rig = ReturnType<typeof read>;
function tier(craft: Craft, lod: 'near' | 'far') {
  let rig: Rig | undefined;
  let pending = false;
  let retry = 0;
  const file = files[`./assets/sacha-${craft === 'board' ? 'board' : 'ski'}-${lod}.bin`];
  return () => {
    if (!rig && !pending && performance.now() >= retry) {
      pending = true;
      void fetch(file, { signal: AbortSignal.timeout(10_000) }).then(reply => {
        if (!reply.ok || !reply.body) throw new Error('Sacha download failed');
        return new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      }).then(buffer => { rig = read(buffer); }).catch(() => { retry = performance.now() + 2500; })
        .finally(() => { pending = false; });
    }
    return rig;
  };
}

// Underside samples at the front and rear contact patches, in the studio rig's rest coordinates.
const feet = {
  skis: [[13, -.157, -.035, .051], [21, .157, -.035, .051]],
  board: [[5, 0, 0, .143]],
} as const;

function sinkToSnow(pose: RiderPose, joints: Float32Array) {
  if (pose.air) return 0;
  const [x, y, z] = pose.position;
  const [c, s] = [Math.cos(pose.heading), Math.sin(pose.heading)];
  const [ct, st] = [Math.cos(pose.pitch), Math.sin(pose.pitch)];
  let gap = Infinity;
  for (const [bone, cx, cz, width] of feet[pose.craft]) {
    const j = bone * 12;
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const px = cx + (pose.craft === 'board' ? end * .44 : side * width);
      const pz = cz + (pose.craft === 'board' ? side * width : end * .53);
      const y0 = pose.craft === 'board' ? .043 : .038;
      const a = joints[j] * px + joints[j + 1] * y0 + joints[j + 2] * pz + joints[j + 3];
      const b = joints[j + 4] * px + joints[j + 5] * y0 + joints[j + 6] * pz + joints[j + 7];
      const d = joints[j + 8] * px + joints[j + 9] * y0 + joints[j + 10] * pz + joints[j + 11];
      const back = ct * d - st * b;
      const floor = ground(x + c * a - s * back, -(z + s * a + c * back));
      gap = Math.min(gap, y + ct * b + st * d - floor);
    }
  }
  return clamp(.009 - gap, -.24, .13) * (1 - Math.sin(Math.PI * pose.fall));
}

export function createSacha() {
  const equipment = {
    skis: { near: tier('skis', 'near'), far: tier('skis', 'far') },
    board: { near: tier('board', 'near'), far: tier('board', 'far') },
  };
  const models = new Map<Rig, Model>();
  const weights = new Float32Array(POSES);
  const wanted = new Float32Array(POSES);
  let clock = 0;
  let previousCraft: Craft | undefined;
  let started = false;
  return {
    start() { started = true; },
    reset() { clock = 0; weights.fill(0); weights[0] = 1; previousCraft = undefined; },
    draw(r: Parameters<DrawRider>[0], p: Parameters<DrawRider>[1], elapsed: number, speed: number) {
      const tiers = equipment[p.craft];
      const close = r.level === 'high' || r.level === 'medium';
      const rig = started ? (close ? tiers.near() ?? tiers.far() : tiers.far()) : undefined;
      if (!rig) {
        drawSacha(r, p);
        return;
      }
      let model = models.get(rig);
      if (!model) {
        model = { vertices: rig.vertices, indices: rig.indices, joints: new Float32Array(MATRIX) };
        models.set(rig, model);
      }
      if (previousCraft !== p.craft) {
        weights.fill(0);
        weights[0] = 1;
        previousCraft = p.craft;
      }
      clock = p.air ? clock + elapsed : 0;
      const fall = Math.sin(Math.PI * clamp(p.fall, 0, 1) ** 0.52) ** 0.58;
      const landing = clamp(p.landing, 0, 1) * (1 - fall);
      const free = (1 - fall - landing);
      const carve = p.air ? 0 : clamp(Math.abs(p.edge) / 0.86, 0, 1) * free;
      const grab = clamp((clock - 0.16) * 4.4, 0, 0.9);
      const tuck = clamp((speed - 15) / 12, 0, 1);
      const ground = p.air ? 0 : free - carve;
      wanted[0] = (1 - p.crouch) * ground;
      // The board's studio stance faces across the board. Its filmed carve loads the opposite edge to the ski pose.
      const posture = p.craft === 'board' ? -p.edge : p.edge;
      wanted[1] = posture < 0 ? carve : 0;
      wanted[2] = posture > 0 ? carve : 0;
      wanted[3] = p.crouch * tuck * ground;
      wanted[4] = p.crouch * (1 - tuck) * ground;
      wanted[5] = p.air ? free * (1 - grab) : 0;
      wanted[6] = p.air ? free * grab : 0;
      wanted[7] = landing;
      wanted[8] = fall;
      for (let i = 0; i < POSES; i++) weights[i] = near(weights[i], wanted[i], 15, elapsed);
      const joints = model.joints!;
      joints.fill(0);
      for (let p = 0; p < POSES; p++) {
        if (!weights[p]) continue;
        for (let i = 0; i < MATRIX; i++) joints[i] += weights[p] * rig.matrices[p * MATRIX + i];
      }
      r.push();
      r.translate(p.position[0], p.position[1] + sinkToSnow(p, joints), p.position[2]);
      r.rotateY(-p.heading);
      r.rotateX(-p.pitch);
      r.still(`descent-sacha-${p.craft}-${close ? 'near' : 'far'}`, () => model!, NOTHING, model);
      r.pop();
    },
  };
}
