import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPerspectiveCamera } from '../../../gl3d/camera';
import { Scene, type Model } from '../../../gl3d/scene';
import { VIEW } from '../../../gl3d/testContext';
import { testTheme } from '../../../core/testing';
import { COMBE_COURSE } from './course';
import { drawSacha, type RiderPose } from './rider';
import { SACHA } from './riders';
import { DT, type Craft } from './rules';
import { blendPoses, createSacha, JOINTS, PARENT, parseCar, PIVOT, POSES } from './sacha';
import type { GrabKind } from './tricks';

type Vec3 = readonly [number, number, number];

const pivotOf = (j: number): Vec3 => [PIVOT[j * 3], PIVOT[j * 3 + 1], PIVOT[j * 3 + 2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function applyJoint(joints: Float32Array, j: number, p: Vec3): Vec3 {
  const o = j * 12;
  return [
    joints[o] * p[0] + joints[o + 1] * p[1] + joints[o + 2] * p[2] + joints[o + 3],
    joints[o + 4] * p[0] + joints[o + 5] * p[1] + joints[o + 6] * p[2] + joints[o + 7],
    joints[o + 8] * p[0] + joints[o + 9] * p[1] + joints[o + 10] * p[2] + joints[o + 11],
  ];
}

function pointTriDist(p: Vec3, a: Vec3, b: Vec3, c: Vec3): number {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return dist(p, a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return dist(p, b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return dist(p, add(a, scale(ab, d1 / (d1 - d3))));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return dist(p, c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return dist(p, add(a, scale(ac, d2 / (d2 - d6))));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    return dist(p, add(b, scale(sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)))));
  }
  const denom = 1 / (va + vb + vc);
  return dist(p, add(a, add(scale(ab, vb * denom), scale(ac, vc * denom))));
}

function readRawCar(eq: 'ski' | 'board', lod: 'near' | 'far') {
  const file = resolve(import.meta.dirname, `assets/sacha-${eq}-${lod}.car`);
  const gz = readFileSync(file);
  const raw = gunzipSync(gz);
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const dv = new DataView(buf);
  const count = dv.getUint32(8, true);
  const elements = dv.getUint32(12, true);
  const matrices = new Float32Array(buf, 16, POSES * JOINTS * 12);
  let off = 16 + matrices.byteLength;
  const verts: { p: Vec3; j0: number; j1: number; w: number }[] = [];
  for (let i = 0; i < count; i++, off += 15) {
    verts.push({
      p: [dv.getInt16(off, true) / 8192, dv.getInt16(off + 2, true) / 8192, dv.getInt16(off + 4, true) / 8192],
      j0: dv.getUint8(off + 12),
      j1: dv.getUint8(off + 13),
      w: dv.getUint8(off + 14) / 255,
    });
  }
  const indices = new Uint16Array(elements);
  for (let i = 0; i < elements; i++, off += 2) indices[i] = dv.getUint16(off, true);
  return { gz, buf, matrices, verts, indices, rig: parseCar(buf) };
}

const LIMB_SEGMENTS: readonly (readonly [string, number, Vec3, Vec3])[] = [
  ['L_thigh', 6, pivotOf(6), pivotOf(7)],
  ['L_shin', 7, pivotOf(7), pivotOf(8)],
  ['R_thigh', 14, pivotOf(14), pivotOf(15)],
  ['R_shin', 15, pivotOf(15), pivotOf(16)],
  ['L_uarm', 9, pivotOf(9), pivotOf(10)],
  ['L_farm', 10, pivotOf(10), pivotOf(11)],
  ['L_hand', 11, pivotOf(11), pivotOf(12)],
  ['R_uarm', 17, pivotOf(17), pivotOf(18)],
  ['R_farm', 18, pivotOf(18), pivotOf(19)],
  ['R_hand', 19, pivotOf(19), pivotOf(20)],
  ['scarf1', 3, pivotOf(3), pivotOf(4)],
];

const POLE_SEGMENTS: readonly (readonly [string, number, Vec3, Vec3])[] = [
  ['L_pole', 12, pivotOf(12), [-0.42, -0.02, 0.05]],
  ['R_pole', 20, pivotOf(20), [0.42, -0.02, 0.05]],
];

const MAX_ARM_REACH = dist(pivotOf(9), pivotOf(10)) + dist(pivotOf(10), pivotOf(11));
const MAX_LEG_REACH = dist(pivotOf(6), pivotOf(7)) + dist(pivotOf(7), pivotOf(8));

function assertRigidLimbs(joints: Float32Array, includePoles: boolean, context: string) {
  // Every joint's 3x3 linear transform must be pure SO(3) (R^T R = I, det = +1).
  for (let j = 0; j < JOINTS; j++) {
    const o = j * 12;
    const r00 = joints[o], r01 = joints[o + 1], r02 = joints[o + 2];
    const r10 = joints[o + 4], r11 = joints[o + 5], r12 = joints[o + 6];
    const r20 = joints[o + 8], r21 = joints[o + 9], r22 = joints[o + 10];
    const det = r00 * (r11 * r22 - r12 * r21) - r01 * (r10 * r22 - r12 * r20) + r02 * (r10 * r21 - r11 * r20);
    expect(det, `${context} J${j} det`).toBeCloseTo(1, 3);
    const cols: Vec3[] = [[r00, r10, r20], [r01, r11, r21], [r02, r12, r22]];
    for (let a = 0; a < 3; a++) {
      expect(Math.hypot(...cols[a]), `${context} J${j} col${a}`).toBeCloseTo(1, 3);
      for (let b = a + 1; b < 3; b++) {
        expect(Math.abs(dot(cols[a], cols[b])), `${context} J${j} orth(${a},${b})`).toBeLessThan(1e-3);
      }
    }
  }

  // Every parent-child pivot must stay connected with zero separation.
  for (let j = 0; j < JOINTS; j++) {
    const par = PARENT[j];
    if (par < 0) continue;
    const p = pivotOf(j);
    const gap = dist(applyJoint(joints, par, p), applyJoint(joints, j, p));
    expect(gap, `${context} pivot J${par}->J${j}`).toBeLessThan(1e-3);
  }

  // Every limb segment (and ski poles) must keep its exact rest length.
  const segs = includePoles ? [...LIMB_SEGMENTS, ...POLE_SEGMENTS] : LIMB_SEGMENTS;
  for (const [name, j, a, b] of segs) {
    const rest = dist(a, b);
    const posed = dist(applyJoint(joints, j, a), applyJoint(joints, j, b));
    expect(posed / rest, `${context} ${name}`).toBeCloseTo(1, 3);
  }

  // Neither side's arm or leg may exceed natural maximum reach.
  for (const [side, shJ, wrJ, hipJ, ankJ] of [
    ['L', 9, 11, 6, 8],
    ['R', 17, 19, 14, 16],
  ] as const) {
    const armReach = dist(applyJoint(joints, shJ, pivotOf(shJ)), applyJoint(joints, wrJ, pivotOf(wrJ)));
    const legReach = dist(applyJoint(joints, hipJ, pivotOf(hipJ)), applyJoint(joints, ankJ, pivotOf(ankJ)));
    expect(armReach, `${context} ${side}_arm reach`).toBeLessThanOrEqual(MAX_ARM_REACH + 1e-3);
    expect(legReach, `${context} ${side}_leg reach`).toBeLessThanOrEqual(MAX_LEG_REACH + 1e-3);
  }
}

function measureGrabDistances(
  eq: 'ski' | 'board',
  verts: readonly { p: Vec3; j0: number; j1: number; w: number }[],
  indices: Uint16Array,
  joints: Float32Array,
) {
  const pts = verts.map((v) => {
    const p0 = applyJoint(joints, v.j0, v.p);
    if (!v.w) return p0;
    const p1 = applyJoint(joints, v.j1, v.p);
    return add(p0, scale(sub(p1, p0), v.w));
  });
  const craftJs = eq === 'ski' ? [13, 21] : [5];
  const craftTris: [Vec3, Vec3, Vec3][] = [];
  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
    if (craftJs.includes(verts[i0].j0)) craftTris.push([pts[i0], pts[i1], pts[i2]]);
  }
  const minSurfaceDist = (handJoint: number) => {
    let best = Infinity;
    for (let i = 0; i < verts.length; i++) {
      if (verts[i].j0 !== handJoint) continue;
      for (const [a, b, c] of craftTris) best = Math.min(best, pointTriDist(pts[i], a, b, c));
    }
    return best;
  };
  const gripDist = (handJoint: number, gripJoint: number) => {
    const g = applyJoint(joints, handJoint, pivotOf(gripJoint));
    let best = Infinity;
    for (const [a, b, c] of craftTris) best = Math.min(best, pointTriDist(g, a, b, c));
    return best;
  };
  return {
    leftSurface: minSurfaceDist(11),
    rightSurface: minSurfaceDist(19),
    leftGrip: gripDist(11, 12),
    rightGrip: gripDist(19, 20),
    leftReach: dist(applyJoint(joints, 9, pivotOf(9)), applyJoint(joints, 11, pivotOf(11))),
    rightReach: dist(applyJoint(joints, 17, pivotOf(17)), applyJoint(joints, 19, pivotOf(19))),
  };
}

function createBootSoleMeasurer(
  eq: 'ski' | 'board',
  verts: readonly { p: Vec3; j0: number; j1: number; w: number }[],
  indices: Uint16Array,
) {
  const bootSoles = (bj: number) => {
    const idx: number[] = [];
    let minY = Infinity;
    for (let i = 0; i < verts.length; i++) if (verts[i].j0 === bj) minY = Math.min(minY, verts[i].p[1]);
    for (let i = 0; i < verts.length; i++) if (verts[i].j0 === bj && verts[i].p[1] <= minY + 0.015) idx.push(i);
    return idx;
  };
  const leftSoles = bootSoles(8), rightSoles = bootSoles(16);
  const leftTris: [number, number, number][] = [];
  const rightTris: [number, number, number][] = [];
  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2], c = verts[i0].j0;
    if (eq === 'board' ? c === 5 : c === 13) leftTris.push([i0, i1, i2]);
    if (eq === 'board' ? c === 5 : c === 21) rightTris.push([i0, i1, i2]);
  }
  const skin = (joints: Float32Array, i: number): Vec3 => {
    const v = verts[i], p0 = applyJoint(joints, v.j0, v.p);
    if (!v.w) return p0;
    const p1 = applyJoint(joints, v.j1, v.p);
    return add(p0, scale(sub(p1, p0), v.w));
  };
  const minDist = (joints: Float32Array, soles: readonly number[], tris: readonly [number, number, number][]) => {
    const skinnedTris = tris.map(([i0, i1, i2]) => [skin(joints, i0), skin(joints, i1), skin(joints, i2)] as const);
    let best = Infinity;
    for (const s of soles) {
      const p = skin(joints, s);
      for (const [a, b, c] of skinnedTris) best = Math.min(best, pointTriDist(p, a, b, c));
    }
    return best;
  };
  return (joints: Float32Array) => ({
    left: minDist(joints, leftSoles, leftTris),
    right: minDist(joints, rightSoles, rightTris),
  });
}

function assertPurePoseMatch(blended: Float32Array, baked: Float32Array, context: string) {
  for (let j = 0; j < JOINTS; j++) {
    for (let k = 0; k < 12; k++) {
      expect(Math.abs(blended[j * 12 + k] - baked[j * 12 + k]), `${context} J${j}[${k}]`).toBeLessThan(1e-3);
    }
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Sacha rig limb lengths, pose transitions, and grab reach', () => {
  it.each([
    ['ski', 'near'], ['ski', 'far'], ['board', 'near'], ['board', 'far'],
  ] as const)('keeps exact rest limb lengths, pure poses, and boot-to-craft contact across all 9 poses and 36 transitions on %s (%s)', (eq, lod) => {
    const { matrices, verts, indices, rig } = readRawCar(eq, lod);
    const measureBoots = createBootSoleMeasurer(eq, verts, indices);
    const joints = new Float32Array(JOINTS * 12);
    const scratch = new Float32Array(JOINTS * 4);
    const weights = new Float32Array(POSES);

    // Every pure pose: raw baked matrices, joint-by-joint pure reproduction (B2), and boot-to-craft contact (B1)
    for (let p = 0; p < POSES; p++) {
      const baked = matrices.subarray(p * JOINTS * 12, (p + 1) * JOINTS * 12);
      assertRigidLimbs(baked, eq === 'ski', `${eq}-${lod} raw pose ${p}`);
      const rawBoots = measureBoots(baked);
      expect(rawBoots.left, `${eq}-${lod} raw pose ${p} L_boot->craft`).toBeLessThan(0.01);
      expect(rawBoots.right, `${eq}-${lod} raw pose ${p} R_boot->craft`).toBeLessThan(0.01);

      weights.fill(0);
      weights[p] = 1;
      blendPoses(rig.poses, weights, joints, scratch);
      assertPurePoseMatch(joints, baked, `${eq}-${lod} pure pose ${p}`);
      assertRigidLimbs(joints, eq === 'ski', `${eq}-${lod} blended pose ${p}`);
      const blendedBoots = measureBoots(joints);
      expect(blendedBoots.left, `${eq}-${lod} blended pose ${p} L_boot->craft`).toBeLessThan(0.01);
      expect(blendedBoots.right, `${eq}-${lod} blended pose ${p} R_boot->craft`).toBeLessThan(0.01);
    }

    // Every pairwise transition across intermediate blend fractions (rigidity + B1 boot-to-craft contact)
    for (let a = 0; a < POSES; a++) {
      for (let b = a + 1; b < POSES; b++) {
        // Falling only: the boots turn apart faster than one stiff board can follow, for a few frames, by less than 3 cm.
        const bootLimit = eq === 'board' && (a === 8 || b === 8) ? 0.03 : 0.01;
        for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
          weights.fill(0);
          weights[a] = 1 - t;
          weights[b] = t;
          blendPoses(rig.poses, weights, joints, scratch);
          assertRigidLimbs(joints, eq === 'ski', `${eq}-${lod} blend ${a}->${b}@${t}`);
          const boots = measureBoots(joints);
          expect(boots.left, `${eq}-${lod} blend ${a}->${b}@${t} L_boot->craft`).toBeLessThan(bootLimit);
          expect(boots.right, `${eq}-${lod} blend ${a}->${b}@${t} R_boot->craft`).toBeLessThan(bootLimit);
        }
      }
    }

    // Multi-pose convex blends (3+ poses active simultaneously)
    for (const [label, mix] of [
      ['stand+left+crouch', [0.3, 0.4, 0, 0, 0.3, 0, 0, 0, 0]],
      ['air+grab+landing', [0, 0, 0, 0, 0, 0.35, 0.4, 0.25, 0]],
      ['right+tuck+fall', [0, 0, 0.35, 0.35, 0, 0, 0, 0, 0.3]],
    ] as const) {
      blendPoses(rig.poses, mix, joints, scratch);
      assertRigidLimbs(joints, eq === 'ski', `${eq}-${lod} multi ${label}`);
      const boots = measureBoots(joints);
      const bootLimit = eq === 'board' && mix[8] > 0 ? 0.03 : 0.01;
      expect(boots.left, `${eq}-${lod} multi ${label} L_boot->craft`).toBeLessThan(bootLimit);
      expect(boots.right, `${eq}-${lod} multi ${label} R_boot->craft`).toBeLessThan(bootLimit);
    }
  });

  it.each([
    ['ski', 'near'], ['ski', 'far'], ['board', 'near'], ['board', 'far'],
  ] as const)('reaches the craft cleanly in the grab while keeping both arms at natural reach on %s (%s)', (eq, lod) => {
    const { verts, indices, rig } = readRawCar(eq, lod);
    const joints = new Float32Array(JOINTS * 12);
    const weights = new Float32Array(POSES);
    weights[6] = 1;
    blendPoses(rig.poses, weights, joints);

    const m = measureGrabDistances(eq, verts, indices, joints);
    // Skis: left hand grabs the camera-side left ski; snowboard: right hand grabs the front toe-edge.
    const grabSurface = eq === 'ski' ? m.leftSurface : m.rightSurface;
    const grabGrip = eq === 'ski' ? m.leftGrip : m.rightGrip;
    expect(grabSurface, `${eq}-${lod} grabbing hand surface dist`).toBeLessThan(0.015);
    expect(grabGrip, `${eq}-${lod} grabbing palm-grip dist`).toBeLessThan(0.03);
    // Both arms stay strictly inside natural reach (no over-extension or floating stretch).
    expect(m.leftReach, `${eq}-${lod} left arm reach`).toBeLessThanOrEqual(MAX_ARM_REACH + 1e-3);
    expect(m.rightReach, `${eq}-${lod} right arm reach`).toBeLessThanOrEqual(MAX_ARM_REACH + 1e-3);
    expect(m.leftReach, `${eq}-${lod} left arm not collapsed`).toBeGreaterThan(0.25);
    expect(m.rightReach, `${eq}-${lod} right arm not collapsed`).toBeGreaterThan(0.25);
  });

  it.each<Craft>(['skis', 'board'])('preserves exact limb lengths, boot contact, far LOD, and smooth held grabs on the live path for %s', async (craft) => {
    const eq = craft === 'skis' ? 'ski' : 'board';
    const nearCar = readRawCar(eq, 'near');
    const farCar = readRawCar(eq, 'far');
    const measureNearBoots = createBootSoleMeasurer(eq, nearCar.verts, nearCar.indices);
    const measureFarBoots = createBootSoleMeasurer(eq, farCar.verts, farCar.indices);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(url.includes('far') ? farCar.gz : nearCar.gz, { status: 200 })));

    const sacha = createSacha(craft, COMBE_COURSE, SACHA, drawSacha);
    sacha.start();
    const camera = createPerspectiveCamera(VIEW, { distance: 10, area: { x: 0, y: 0, width: 390, height: 844 } });
    const scene = new Scene({ view: { width: 390, height: 844 }, theme: testTheme, reducedMotion: false, level: 'medium' });
    const farScene = new Scene({ view: { width: 390, height: 844 }, theme: testTheme, reducedMotion: false, level: 'low' });

    const basePose: RiderPose = {
      craft, position: [0, 0, 0], heading: 0, pitch: 0, edge: 0, crouch: 0, air: false, landing: 0, fall: 0,
    };

    const drawOn = (target: Scene, pose: RiderPose, dt = DT, speed = 18): Model | undefined => {
      target.reset();
      target.begin(camera);
      sacha.draw(target, pose, dt, speed);
      return target.batches.find((b) => b.model?.joints)?.model;
    };
    const drawStep = (pose: RiderPose, dt = DT, speed = 18): Model | undefined => drawOn(scene, pose, dt, speed);

    await vi.waitFor(() => {
      expect(drawOn(scene, basePose, 0)?.indices.length).toBe(nearCar.indices.length);
      expect(drawOn(farScene, basePose, 0)?.indices.length).toBe(farCar.indices.length);
    });

    // Draw the far rig once on the live path and verify its joints and boot-to-craft contact.
    const farModel = drawOn(farScene, { ...basePose, crouch: 0.6 }, 0, 18);
    expect(farModel?.indices.length).toBe(farCar.indices.length);
    assertRigidLimbs(farModel!.joints!, craft === 'skis', `${craft} live far rig`);
    const farBoots = measureFarBoots(farModel!.joints!);
    expect(farBoots.left, `${craft} live far L_boot->craft`).toBeLessThan(0.01);
    expect(farBoots.right, `${craft} live far R_boot->craft`).toBeLessThan(0.01);

    // Drive through every realistic state transition: stand -> left -> right -> tuck -> crouch -> air -> grab (with live ramp) -> release -> landing -> fall
    const stages: { label: string; frames: number; speed: number; pose: Partial<RiderPose> }[] = [
      { label: 'carve-left', frames: 12, speed: 18, pose: { edge: -0.86 } },
      { label: 'carve-right', frames: 12, speed: 18, pose: { edge: 0.86 } },
      { label: 'tuck', frames: 12, speed: 28, pose: { edge: 0, crouch: 1 } },
      { label: 'crouch', frames: 12, speed: 12, pose: { crouch: 1 } },
      { label: 'air', frames: 18, speed: 18, pose: { crouch: 0, air: true } },
      { label: 'grab-nose', frames: 18, speed: 18, pose: { air: true, grab: 'nose' } },
      { label: 'grab-release', frames: 12, speed: 18, pose: { air: true, grab: null, grabAmount: 0 } },
      { label: 'landing', frames: 12, speed: 18, pose: { air: false, grab: null, grabAmount: 0, landing: 1 } },
      { label: 'grab-after-land', frames: 12, speed: 18, pose: { air: true, grab: 'nose', landing: 0.85 } },
      { label: 'fall', frames: 14, speed: 10, pose: { air: false, grab: null, grabAmount: 0, landing: 0, fall: 0.5 } },
    ];

    const grabSurfaceOf = (joints: Float32Array) => {
      const m = measureGrabDistances(eq, nearCar.verts, nearCar.indices, joints);
      return { surface: craft === 'skis' ? m.leftSurface : m.rightSurface, grip: craft === 'skis' ? m.leftGrip : m.rightGrip };
    };

    for (const stage of stages) {
      let lastModel: Model | undefined;
      const grabDists: number[] = [];
      for (let f = 0; f < stage.frames; f++) {
        // Mirror view.ts: grabAmount = clamp(grabHold * 6, 0, 1) with grabHold = (f + 1) * DT.
        const grabAmount = stage.pose.grab ? Math.min(1, (f + 1) * DT * 6) : stage.pose.grabAmount ?? 0;
        const landing = stage.label === 'grab-after-land' ? Math.max(0, 0.85 - (f * DT) / 0.28) : stage.pose.landing ?? 0;
        lastModel = drawStep({ ...basePose, ...stage.pose, grabAmount, landing }, DT, stage.speed);
        expect(lastModel?.joints, `${craft} ${stage.label}#${f}`).toBeDefined();
        assertRigidLimbs(lastModel!.joints!, craft === 'skis', `${craft} ${stage.label}#${f}`);
        const boots = measureNearBoots(lastModel!.joints!);
        const bootLimit = craft === 'board' && stage.label === 'fall' ? 0.03 : 0.015;
        expect(boots.left, `${craft} ${stage.label}#${f} L_boot->craft`).toBeLessThan(bootLimit);
        expect(boots.right, `${craft} ${stage.label}#${f} R_boot->craft`).toBeLessThan(bootLimit);
        if (stage.label === 'grab-nose' || stage.label === 'grab-release' || stage.label === 'grab-after-land') {
          grabDists.push(grabSurfaceOf(lastModel!.joints!).surface);
        }
      }
      if (stage.label === 'grab-nose') {
        // Smooth entry: frame 1 is still approaching (not teleported), and distance decreases into contact.
        expect(grabDists[0], `${craft} grab entry frame 1 smooth`).toBeGreaterThan(0.05);
        expect(grabDists[0], `${craft} grab entry frame 1 < air`).toBeLessThan(0.45);
        expect(grabDists[2], `${craft} grab entry progressing`).toBeLessThan(grabDists[0]);
        // Reaches the craft by 0.15 s (frame 9, right at the 0.14 s trick threshold) and stays locked while held.
        expect(grabDists[8], `${craft} grab contact at 0.15s`).toBeLessThan(0.015);
        const end = grabSurfaceOf(lastModel!.joints!);
        expect(end.surface, `${craft} held nose grab surface dist`).toBeLessThan(0.015);
        expect(end.grip, `${craft} held nose grab palm-grip dist`).toBeLessThan(0.03);
      }
      if (stage.label === 'grab-release') {
        // Smooth exit: frame 1 after release is mid-transition, then eases monotonically back to airborne pose.
        expect(grabDists[0], `${craft} grab exit frame 1 moves off craft`).toBeGreaterThan(0.02);
        expect(grabDists[0], `${craft} grab exit frame 1 smooth`).toBeLessThan(grabDists[grabDists.length - 1] * 0.5);
        expect(grabDists[2], `${craft} grab exit progressing`).toBeGreaterThan(grabDists[0]);
        expect(grabDists[grabDists.length - 1], `${craft} grab exit returns to air`).toBeGreaterThan(0.15);
      }
      if (stage.label === 'grab-after-land') {
        // Residual landing timer must not keep the hand off the craft when re-launching into a held grab.
        expect(grabDists[8], `${craft} grab after land contact at 0.15s`).toBeLessThan(0.015);
      }
    }

    // Verify all four GrabKinds and switchStance keep rigid limb lengths and craft contact
    for (const grab of ['nose', 'tail', 'edge', 'cross'] as const satisfies readonly GrabKind[]) {
      for (const switchStance of [false, true]) {
        const model = drawStep({ ...basePose, air: true, grab, grabAmount: 1, switchStance }, DT * 10, 18);
        assertRigidLimbs(model!.joints!, craft === 'skis', `${craft} ${grab} switch=${switchStance}`);
      }
    }

    sacha.dispose();
  });
});
