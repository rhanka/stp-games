import { half } from '../../../gl3d/bake';
import { materialIndex } from '../../../gl3d/materials';
import { MODEL_FLOATS } from '../../../gl3d/scene';
import type { Renderer3D } from '../../../gl3d/types';
import { clamp, near } from '../maths';
import { drawLaterModel, streamed } from './panorama';
import type { DrawRider, RiderPose } from './rider';
import type { RiderSpec } from './riders';
import type { Craft } from './rules';
import type { Course } from './track';
import { coursePoint } from './tracks';
import type { GrabKind } from './tricks';

const GRAB_TWEAK: Readonly<Record<GrabKind, readonly [number, number, number]>> = {
  nose: [.24, 0, .08], tail: [-.24, 0, -.08], edge: [.06, .24, -.3], cross: [.06, -.24, .3],
};

function placeRider(r: Renderer3D, pose: RiderPose, lift = 0) {
  const { position: [x, y, z], heading, pitch } = pose;
  r.push();
  r.translate(x, y + lift, z);
  r.rotateY(-heading);
  r.rotateX(-pitch);
  const spin = (pose.spinAngle ?? 0) + (pose.railAngle ?? 0) + (pose.switchStance ? Math.PI : 0);
  const flip = pose.flipAngle ?? 0, bal = pose.railBalance ?? 0;
  const gAmt = pose.grab ? pose.grabAmount ?? 0 : 0;
  const [gp, gy, gr] = pose.grab && gAmt > 0 ? GRAB_TWEAK[pose.grab] : [0, 0, 0];
  if (spin || flip || bal || gAmt > 0) {
    r.translate(0, .78, 0);
    if (spin || gy) r.rotateY(-(spin + gy * gAmt));
    if (flip || gp) r.rotateX(flip + gp * gAmt);
    if (bal || gr) r.rotateZ(gr * gAmt + bal * .28);
    r.translate(0, -.78, 0);
  }
}

export const JOINTS = 22;
export const POSES = 9; // stand, left, right, tuck, crouch, air, grab, landing, fall
const STRIDE = 15;
const MATRIX = JOINTS * 12;

// Topological skeleton (parent < child) and rest-pose joint pivots in studio rig coordinates.
export const PARENT = [-1, -1, -1, 2, 3, -1, 0, 6, 7, 1, 9, 10, 11, -1, 0, 14, 15, 1, 17, 18, 19, -1] as const;
export const PIVOT = [
  0, .949, 0, 0, 1.382, .005, 0, 1.47, 0, -.091, 1.486, .114, -.177, 1.418, .216, 0, .043, 0,
  -.11, .949, 0, -.138, .555, -.019, -.157, .171, .025,
  -.184, 1.382, .005, -.297, 1.15, -.005, -.331, .928, -.041, -.345, .877, -.094, -.157, .038, 0,
  .11, .949, 0, .138, .555, -.019, .157, .171, .025,
  .184, 1.382, .005, .297, 1.15, -.005, .331, .928, -.041, .345, .877, -.094, .157, .038, 0,
] as const;

export interface PreparedPoses {
  readonly quats: Float32Array;
  readonly roots: Float32Array;
}

function matToQuat(m: Float32Array, o: number, out: Float32Array, q: number) {
  const n0 = 1 / (Math.hypot(m[o], m[o + 4], m[o + 8]) || 1);
  const n1 = 1 / (Math.hypot(m[o + 1], m[o + 5], m[o + 9]) || 1);
  const n2 = 1 / (Math.hypot(m[o + 2], m[o + 6], m[o + 10]) || 1);
  const r00 = m[o] * n0, r01 = m[o + 1] * n1, r02 = m[o + 2] * n2;
  const r10 = m[o + 4] * n0, r11 = m[o + 5] * n1, r12 = m[o + 6] * n2;
  const r20 = m[o + 8] * n0, r21 = m[o + 9] * n1, r22 = m[o + 10] * n2;
  let x: number, y: number, z: number, w: number;
  const tr = r00 + r11 + r22;
  if (tr > 0) {
    const s = 2 * Math.sqrt(tr + 1);
    w = .25 * s; x = (r21 - r12) / s; y = (r02 - r20) / s; z = (r10 - r01) / s;
  } else if (r00 > r11 && r00 > r22) {
    const s = 2 * Math.sqrt(1 + r00 - r11 - r22);
    w = (r21 - r12) / s; x = .25 * s; y = (r01 + r10) / s; z = (r02 + r20) / s;
  } else if (r11 > r22) {
    const s = 2 * Math.sqrt(1 + r11 - r00 - r22);
    w = (r02 - r20) / s; x = (r01 + r10) / s; y = .25 * s; z = (r12 + r21) / s;
  } else {
    const s = 2 * Math.sqrt(1 + r22 - r00 - r11);
    w = (r10 - r01) / s; x = (r02 + r20) / s; y = (r12 + r21) / s; z = .25 * s;
  }
  const inv = 1 / (Math.hypot(x, y, z, w) || 1);
  out[q] = x * inv; out[q + 1] = y * inv; out[q + 2] = z * inv; out[q + 3] = w * inv;
}

function pivotWorld(m: Float32Array, base: number, j: number): readonly [number, number, number] {
  const o = base + j * 12, k = j * 3, px = PIVOT[k], py = PIVOT[k + 1], pz = PIVOT[k + 2];
  return [
    m[o] * px + m[o + 1] * py + m[o + 2] * pz + m[o + 3],
    m[o + 4] * px + m[o + 5] * py + m[o + 6] * pz + m[o + 7],
    m[o + 8] * px + m[o + 9] * py + m[o + 10] * pz + m[o + 11],
  ];
}

/** Decomposes baked pose matrices into parent-relative unit quaternions and root pivot positions for rigid FK blending. */
export function preparePoses(matrices: Float32Array): PreparedPoses {
  const world = new Float32Array(POSES * JOINTS * 4);
  const quats = new Float32Array(POSES * JOINTS * 4);
  const roots = new Float32Array(POSES * JOINTS * 3);
  for (let p = 0; p < POSES; p++) {
    const base = p * MATRIX;
    const [lx, ly, lz] = pivotWorld(matrices, base, 8);
    const [rx, ry, rz] = pivotWorld(matrices, base, 16);
    for (let j = 0; j < JOINTS; j++) {
      const m = base + j * 12, q = (p * JOINTS + j) * 4, par = PARENT[j];
      matToQuat(matrices, m, world, q);
      if (par < 0) {
        quats[q] = world[q]; quats[q + 1] = world[q + 1]; quats[q + 2] = world[q + 2]; quats[q + 3] = world[q + 3];
        const [wx, wy, wz] = pivotWorld(matrices, base, j), r = (p * JOINTS + j) * 3;
        if (j === 5 || j === 13 || j === 21) {
          // Store craft pivot offset in the craft's local frame relative to its boot anchor so boots stay locked during transitions.
          const dx = wx - (j === 13 ? lx : j === 21 ? rx : (lx + rx) * .5);
          const dy = wy - (j === 13 ? ly : j === 21 ? ry : (ly + ry) * .5);
          const dz = wz - (j === 13 ? lz : j === 21 ? rz : (lz + rz) * .5);
          roots[r] = matrices[m] * dx + matrices[m + 4] * dy + matrices[m + 8] * dz;
          roots[r + 1] = matrices[m + 1] * dx + matrices[m + 5] * dy + matrices[m + 9] * dz;
          roots[r + 2] = matrices[m + 2] * dx + matrices[m + 6] * dy + matrices[m + 10] * dz;
        } else {
          roots[r] = wx; roots[r + 1] = wy; roots[r + 2] = wz;
        }
      } else {
        const pq = (p * JOINTS + par) * 4;
        const ax = -world[pq], ay = -world[pq + 1], az = -world[pq + 2], aw = world[pq + 3];
        const bx = world[q], by = world[q + 1], bz = world[q + 2], bw = world[q + 3];
        quats[q] = aw * bx + ax * bw + ay * bz - az * by;
        quats[q + 1] = aw * by - ax * bz + ay * bw + az * bx;
        quats[q + 2] = aw * bz + ax * by - ay * bx + az * bw;
        quats[q + 3] = aw * bw - ax * bx - ay * by - az * bz;
      }
      if (p > 0) {
        const q0 = j * 4;
        if (quats[q0] * quats[q] + quats[q0 + 1] * quats[q + 1] + quats[q0 + 2] * quats[q + 2] + quats[q0 + 3] * quats[q + 3] < 0) {
          quats[q] = -quats[q]; quats[q + 1] = -quats[q + 1]; quats[q + 2] = -quats[q + 2]; quats[q + 3] = -quats[q + 3];
        }
      }
    }
  }
  return { quats, roots };
}

/** Blends poses rigidly with hemisphere-aligned local quaternions and forward kinematics so every limb keeps its exact rest length. */
export function blendPoses(poses: PreparedPoses, weights: ArrayLike<number>, joints: Float32Array, world = new Float32Array(JOINTS * 4)) {
  const { quats, roots } = poses;
  let wSum = 0;
  for (let p = 0; p < POSES; p++) wSum += weights[p];
  const invSum = wSum > 0 ? 1 / wSum : 1;
  for (let j = 0; j < JOINTS; j++) {
    let lx = 0, ly = 0, lz = 0, lw = 0;
    for (let p = 0; p < POSES; p++) {
      const w = weights[p];
      if (!w) continue;
      const q = (p * JOINTS + j) * 4;
      const s = lx * quats[q] + ly * quats[q + 1] + lz * quats[q + 2] + lw * quats[q + 3] < 0 ? -w : w;
      lx += s * quats[q]; ly += s * quats[q + 1]; lz += s * quats[q + 2]; lw += s * quats[q + 3];
    }
    const qLen = Math.hypot(lx, ly, lz, lw);
    if (qLen > 0) { lx /= qLen; ly /= qLen; lz /= qLen; lw /= qLen; } else lw = 1;

    const par = PARENT[j], wq = j * 4, k = j * 3, px = PIVOT[k], py = PIVOT[k + 1], pz = PIVOT[k + 2];
    let qx: number, qy: number, qz: number, qw: number;
    let wx = 0, wy = 0, wz = 0;
    if (par < 0) {
      qx = lx; qy = ly; qz = lz; qw = lw;
      if (j !== 5 && j !== 13 && j !== 21) {
        for (let p = 0; p < POSES; p++) {
          const w = weights[p];
          if (!w) continue;
          const r = (p * JOINTS + j) * 3;
          wx += w * roots[r]; wy += w * roots[r + 1]; wz += w * roots[r + 2];
        }
        wx *= invSum; wy *= invSum; wz *= invSum;
      }
    } else {
      const pq = par * 4, ax = world[pq], ay = world[pq + 1], az = world[pq + 2], aw = world[pq + 3];
      qx = aw * lx + ax * lw + ay * lz - az * ly;
      qy = aw * ly - ax * lz + ay * lw + az * lx;
      qz = aw * lz + ax * ly - ay * lx + az * lw;
      qw = aw * lw - ax * lx - ay * ly - az * lz;
      const wn = 1 / (Math.hypot(qx, qy, qz, qw) || 1);
      qx *= wn; qy *= wn; qz *= wn; qw *= wn;
      const pm = par * 12;
      wx = joints[pm] * px + joints[pm + 1] * py + joints[pm + 2] * pz + joints[pm + 3];
      wy = joints[pm + 4] * px + joints[pm + 5] * py + joints[pm + 6] * pz + joints[pm + 7];
      wz = joints[pm + 8] * px + joints[pm + 9] * py + joints[pm + 10] * pz + joints[pm + 11];
    }
    world[wq] = qx; world[wq + 1] = qy; world[wq + 2] = qz; world[wq + 3] = qw;
    const xx = 2 * qx * qx, yy = 2 * qy * qy, zz = 2 * qz * qz;
    const xy = 2 * qx * qy, xz = 2 * qx * qz, yz = 2 * qy * qz;
    const wx2 = 2 * qw * qx, wy2 = 2 * qw * qy, wz2 = 2 * qw * qz;
    const r00 = 1 - yy - zz, r01 = xy - wz2, r02 = xz + wy2;
    const r10 = xy + wz2, r11 = 1 - xx - zz, r12 = yz - wx2;
    const r20 = xz - wy2, r21 = yz + wx2, r22 = 1 - xx - yy;
    const m = j * 12;
    joints[m] = r00; joints[m + 1] = r01; joints[m + 2] = r02; joints[m + 3] = wx - (r00 * px + r01 * py + r02 * pz);
    joints[m + 4] = r10; joints[m + 5] = r11; joints[m + 6] = r12; joints[m + 7] = wy - (r10 * px + r11 * py + r12 * pz);
    joints[m + 8] = r20; joints[m + 9] = r21; joints[m + 10] = r22; joints[m + 11] = wz - (r20 * px + r21 * py + r22 * pz);
  }
  // Anchor craft joints (5 = board, 13 = left ski, 21 = right ski) to the blended boot pivots.
  const [lbx, lby, lbz] = pivotWorld(joints, 0, 8);
  const [rbx, rby, rbz] = pivotWorld(joints, 0, 16);
  for (const j of [5, 13, 21]) {
    let ox = 0, oy = 0, oz = 0;
    for (let p = 0; p < POSES; p++) {
      const w = weights[p];
      if (!w) continue;
      const r = (p * JOINTS + j) * 3;
      ox += w * roots[r]; oy += w * roots[r + 1]; oz += w * roots[r + 2];
    }
    ox *= invSum; oy *= invSum; oz *= invSum;
    const m = j * 12, k = j * 3, px = PIVOT[k], py = PIVOT[k + 1], pz = PIVOT[k + 2];
    const wx = (j === 13 ? lbx : j === 21 ? rbx : (lbx + rbx) * .5) + joints[m] * ox + joints[m + 1] * oy + joints[m + 2] * oz;
    const wy = (j === 13 ? lby : j === 21 ? rby : (lby + rby) * .5) + joints[m + 4] * ox + joints[m + 5] * oy + joints[m + 6] * oz;
    const wz = (j === 13 ? lbz : j === 21 ? rbz : (lbz + rbz) * .5) + joints[m + 8] * ox + joints[m + 9] * oy + joints[m + 10] * oz;
    joints[m + 3] = wx - (joints[m] * px + joints[m + 1] * py + joints[m + 2] * pz);
    joints[m + 7] = wy - (joints[m + 4] * px + joints[m + 5] * py + joints[m + 6] * pz);
    joints[m + 11] = wz - (joints[m + 8] * px + joints[m + 9] * py + joints[m + 10] * pz);
  }
}

export function parseCar(buffer: ArrayBuffer) {
  const data = new DataView(buffer);
  const matrices = new Float32Array(buffer, 16, POSES * MATRIX);
  const count = data.getUint32(8, true);
  const elements = data.getUint32(12, true);
  let offset = 16 + matrices.byteLength;
  if (data.getUint32(0) !== 0x53414331 || data.getUint16(4, true) !== JOINTS || data.getUint16(6, true) !== POSES
    || count > 65535 || elements % 3 || offset + count * STRIDE + elements * 2 !== data.byteLength) {
    throw new Error('Invalid rider model');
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
  return { poses: preparePoses(matrices), model: { vertices, indices, joints: new Float32Array(MATRIX) } };
}

async function read(reply: Response) {
  const stream = reply.body!.pipeThrough(new DecompressionStream('gzip'));
  return parseCar(await new Response(stream).arrayBuffer());
}

// Underside samples at the front and rear contact patches, in the studio rig's rest coordinates.
const feet = {
  skis: [[13, -.157, -.035, .051], [21, .157, -.035, .051]],
  board: [[5, 0, 0, .143]],
} as const;

function sinkToSnow(pose: RiderPose, joints: Float32Array, course: Course) {
  if (pose.air || Math.abs(pose.railAngle ?? 0) > 0.1) return 0;
  const toCourse = coursePoint(pose);
  let gap = Infinity;
  const board = pose.craft === 'board';
  const sole = board ? .043 : .038;
  for (const [bone, cx, cz, width] of feet[pose.craft]) {
    const j = bone * 12;
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const px = cx + (board ? end * .44 : side * width);
      const pz = cz + (board ? side * width : end * .53);
      const component = (i: number) => joints[i] * px + joints[i + 1] * sole + joints[i + 2] * pz + joints[i + 3];
      const a = component(j), b = component(j + 4), d = component(j + 8);
      const [x, y, s] = toCourse(a, b, d);
      gap = Math.min(gap, y - course.ground(x, s));
    }
  }
  return clamp(.009 - gap, -.24, .13) * (1 - Math.sin(Math.PI * pose.fall));
}

export function createSacha(
  craft: Craft,
  course: Course,
  rider: Pick<RiderSpec, 'id' | 'assets'>,
  fallback: DrawRider,
) {
  const lifetime = new AbortController();
  const asset = rider.assets[craft];
  const [nearRig, farRig] = [asset.near, asset.far].map((file) => streamed(file, lifetime.signal, read));
  const weights = new Float32Array(POSES);
  const world = new Float32Array(JOINTS * 4);

  weights[0] = 1;
  let started = false;
  return {
    start() { started = true; },
    dispose() { lifetime.abort(); },
    draw(r: Parameters<DrawRider>[0], p: Parameters<DrawRider>[1], elapsed: number, speed: number) {
      const close = r.level === 'high' || r.level === 'medium';
      const rig = started && ((close && nearRig()) || farRig());
      if (!rig) {
        fallback(r, p);
        return;
      }
      const { model, poses } = rig;
      const fall = Math.sin(Math.PI * clamp(p.fall, 0, 1) ** 0.52) ** 0.58;
      const landing = p.air ? 0 : clamp(p.landing, 0, 1) * (1 - fall);
      const free = (1 - fall - landing);
      const onRail = Math.abs(p.railAngle ?? 0) > 0.1;
      const carve = p.air || onRail ? 0 : clamp(Math.abs(p.edge) / 0.86, 0, 1) * free;
      const grab = p.air ? (p.grab ? 1 : clamp(p.grabAmount ?? 0, 0, 1)) : 0;
      const tuck = clamp((speed - 15) / 12, 0, 1);
      const ground = p.air ? 0 : free - carve;
      // The studio board stance faces across the board and loads the opposite carve pose.
      const posture = p.craft === 'board' ? -p.edge : p.edge;
      const wanted = [
        (1 - (onRail ? 0.55 : p.crouch)) * ground, posture < 0 ? carve : 0, posture > 0 ? carve : 0,
        onRail ? 0 : p.crouch * tuck * ground, (onRail ? 0.55 : p.crouch * (1 - tuck)) * ground,
        p.air ? free * (1 - grab) : 0, p.air ? free * grab : 0, landing, fall,
      ];
      const { joints } = model;
      const rate = grab > 0 ? 25 : 15;
      for (let pose = 0; pose < POSES; pose++) {
        weights[pose] = near(weights[pose], Math.fround(wanted[pose]), rate, elapsed);
      }
      blendPoses(poses, weights, joints, world);
      placeRider(r, p, sinkToSnow(p, joints, course));
      drawLaterModel(r, `descent-${rider.id}-${p.craft}-${close ? 'near' : 'far'}`, model);
      r.pop();
    },
  };
}
