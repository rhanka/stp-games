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

const JOINTS = 22;
const POSES = 9; // stand, left, right, tuck, crouch, air, grab, landing, fall
const STRIDE = 15;
const MATRIX = JOINTS * 12;

async function read(reply: Response) {
  const stream = reply.body!.pipeThrough(new DecompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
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
  return { matrices, model: { vertices, indices, joints: new Float32Array(MATRIX) } };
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
      const { model, matrices } = rig;
      const fall = Math.sin(Math.PI * clamp(p.fall, 0, 1) ** 0.52) ** 0.58;
      const landing = clamp(p.landing, 0, 1) * (1 - fall);
      const free = (1 - fall - landing);
      const onRail = Math.abs(p.railAngle ?? 0) > 0.1;
      const carve = p.air || onRail ? 0 : clamp(Math.abs(p.edge) / 0.86, 0, 1) * free;
      const grab = p.air ? clamp(p.grabAmount ?? 0, 0, 1) : 0;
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
      joints.fill(0);
      for (let pose = 0; pose < POSES; pose++) {
        weights[pose] = near(weights[pose], Math.fround(wanted[pose]), 15, elapsed);
        const weight = weights[pose];
        if (!weight) continue;
        for (let i = 0; i < MATRIX; i++) joints[i] += weight * matrices[pose * MATRIX + i];
      }
      placeRider(r, p, sinkToSnow(p, joints, course));
      drawLaterModel(r, `descent-${rider.id}-${p.craft}-${close ? 'near' : 'far'}`, model);
      r.pop();
    },
  };
}
