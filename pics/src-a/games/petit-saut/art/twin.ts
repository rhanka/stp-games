/** One thing in both looks, and the jointed bodies of the heroes. Built on demand: a round only pays for what it shows. */
import type { Color } from '../../../gl/types';
import type { Renderer3D } from '../../../gl3d/types';
import { compile, drawModel, type Model, paint, type Part, weightOf } from './model';
import { meltSpots, mergeVoxels, readVoxels, type Seen, type View } from './voxels';

export type Look = 'doux' | 'pixels';

export interface Twin {
  soft: readonly Part[];
  cubes: readonly View[];
}

/** A ball smaller than this many metres is drawn as a short cylinder, then as a cube: much cheaper, and the same at five pixels. */
const SMALL = 0.13;
const TINY = 0.081;

/** In the far rows, a ball up to this size goes the same way, and a detail smaller than `SPECK` is left out: it is three pixels wide. */
const FAR_SMALL = 0.24;
const SPECK = 0.13;

const thrifty = (part: Part, small = SMALL): Part => {
  if (part[0] !== 'ball') return part;
  const [, color, x, y, z, rx, ry, rz] = part;
  const most = Math.max(rx, ry, rz);
  if (most > small) return part;
  if (most < TINY) return ['box', color, x, y, z, rx * 1.75, ry * 1.75, rz * 1.75];
  const axis = rz < rx && rz < ry ? 'z' : rx < ry && rx < rz ? 'x' : 'y';
  const [radius, half] = axis === 'z' ? [(rx + ry) / 2, rz] : axis === 'x' ? [(ry + rz) / 2, rx] : [(rx + rz) / 2, ry];
  return ['can', color, x, y, z, radius, half * 1.8, axis];
};

export const build = (twin: Twin, look: Look, seen?: Seen): Model =>
  compile(look === 'doux' ? twin.soft.map((part) => thrifty(part)) : mergeVoxels(readVoxels(twin.cubes), undefined, seen));

const extent = (part: Part): number =>
  part[0] === 'box' ? Math.max(part[5], part[6], part[7]) : part[0] === 'ball' ? Math.max(part[5], part[6], part[7]) * 2 : Math.max(part[5] * 2, part[6]);

/** Corners rounded by less than this are not seen far away, and they cost nine times the box. */
const FAR_CORNERS = 0.13;
/** Seen from the sky, both limits are higher. */
const HIGH_SMALL = 0.5;
const HIGH_CORNERS = 0.19;
/** Nor is the roundness of a rod thinner than this. */
const FAR_ROD = 0.11;
const square = (part: Part, corners: number): Part => {
  if (part[0] === 'box' && (part[8] ?? 0) < corners) return [part[0], part[1], part[2], part[3], part[4], part[5], part[6], part[7]];
  if (part[0] !== 'can' || part[5] > FAR_ROD) return part;
  const [, color, x, y, z, radius, length, axis = 'y'] = part;
  const wide = radius * 1.8;
  return ['box', color, x, y, z, axis === 'x' ? length : wide, axis === 'y' ? length : wide, axis === 'z' ? length : wide];
};

/** A flat leaf seen from above is as round when it is a low tip, for half the price. */
const FLAT = 0.16;
const flat = (part: Part): Part =>
  part[0] === 'can' && part[6] < FLAT && part[5] > FAR_ROD && (part[7] ?? 'y') === 'y' ? ['tip', part[1], part[2], part[3], part[4], part[5] * 1.08, part[6] * 1.5] : part;

/** The same thing for the far rows, or for the ground under a flight, with the same outline and fewer triangles. The cubes are cheap enough as they are. */
export const buildFar = (twin: Twin, look: Look, near: Model, high = false): Model =>
  look === 'doux'
    ? compile(twin.soft.filter((part) => extent(part) > SPECK).map((part) => (high ? flat(square(thrifty(part, HIGH_SMALL), HIGH_CORNERS)) : square(thrifty(part, FAR_SMALL), FAR_CORNERS))))
    : near;

/** The cubes of a thing without its small spots. */
export const buildPlain = (twin: Twin, seen: Seen): Model => compile(mergeVoxels(meltSpots(readVoxels(twin.cubes)), undefined, seen));

type Pivot = readonly [x: number, y: number, z: number];

export interface Joint extends Twin {
  /** Where it turns, in metres. */
  pivot: Pivot;
  /** The joint that carries it. Default: the body. */
  on?: 'head';
}

/** A body and the parts that move on it. `limb` is drawn for the side of +z, then mirrored: ears, arms or wings. */
export interface Rig {
  /** Columns of the cube drawings: all the joints share them. */
  columns: number;
  body: Twin;
  head?: Joint;
  limb?: Joint;
  /** Hat, lid, flower. */
  top?: Joint;
  /** Takes the place of the whole body when it is rolled up. */
  ball?: Twin;
}

/** How a joint stands: a move in metres, angles in radians, a size. */
export interface Bend {
  x: number;
  y: number;
  /** Away from the middle for a limb. */
  z: number;
  /** Around the axis of the look, positive when the +z side goes down. */
  roll: number;
  /** Positive to the left of the hero. */
  yaw: number;
  /** Positive when the front goes up. */
  pitch: number;
  size: number;
}

export interface Pose {
  /** The whole hero, turned and stretched around its feet. */
  body: Bend;
  /** Height and width of the body: a squash keeps the volume. */
  tall: number;
  wide: number;
  /** Height of the point around which the body turns. */
  centre: number;
  head: Bend;
  limb: Bend;
  top: Bend;
  /** 1 when the ball replaces the body. */
  ball: 0 | 1;
}

const still = (): Bend => ({ x: 0, y: 0, z: 0, roll: 0, yaw: 0, pitch: 0, size: 1 });

export const createPose = (): Pose => ({ body: still(), tall: 1, wide: 1, centre: 0, head: still(), limb: still(), top: still(), ball: 0 });

function straighten(bend: Bend): void {
  bend.x = bend.y = bend.z = bend.roll = bend.yaw = bend.pitch = 0;
  bend.size = 1;
}

export function resetPose(pose: Pose): void {
  straighten(pose.body);
  straighten(pose.head);
  straighten(pose.limb);
  straighten(pose.top);
  pose.tall = pose.wide = 1;
  pose.centre = 0;
  pose.ball = 0;
}

export interface BuiltRig {
  readonly body: Model;
  readonly head: Model | null;
  readonly limbs: readonly [Model, Model] | null;
  readonly top: Model | null;
  readonly ball: Model | null;
  readonly rig: Rig;
}

export function buildRig(rig: Rig, look: Look): BuiltRig {
  const make = ({ soft, cubes }: Twin, pivot?: Pivot, side: 0 | 1 | -1 = 0) =>
    look === 'doux'
      ? compile(soft, pivot, side === -1)
      // The cubes of a limb are cut from the side they belong to.
      : compile(mergeVoxels(readVoxels(cubes, side), rig.columns / 2), pivot && [pivot[0], pivot[1], side === -1 ? -pivot[2] : pivot[2]]);
  return {
    rig,
    body: make(rig.body),
    head: rig.head ? make(rig.head, rig.head.pivot) : null,
    limbs: rig.limb ? [make(rig.limb, rig.limb.pivot, 1), make(rig.limb, rig.limb.pivot, -1)] : null,
    top: rig.top ? make(rig.top, rig.top.pivot) : null,
    ball: rig.ball ? make(rig.ball) : null,
  };
}

/** Triangles of all its parts. */
export const weighRig = ({ body, head, limbs, top }: BuiltRig): number =>
  [body, head, top, ...(limbs ?? [])].reduce((sum, model) => sum + (model ? weightOf(model) : 0), 0);

export function paintRig({ body, head, limbs, top, ball }: BuiltRig, colorOf: (letter: string) => Color): void {
  for (const model of [body, head, top, ball, ...(limbs ?? [])]) if (model) paint(model, colorOf);
}

function bendTo(r3: Renderer3D, pivot: Pivot, bend: Bend, side: 1 | -1): void {
  r3.translate(pivot[0] + bend.x, pivot[1] + bend.y, (pivot[2] + bend.z) * side);
  if (bend.yaw !== 0) r3.rotateY(bend.yaw * side);
  if (bend.roll !== 0) r3.rotateX(bend.roll * side);
  if (bend.pitch !== 0) r3.rotateZ(bend.pitch);
  if (bend.size !== 1) r3.scale(bend.size);
}

/** Stands on the origin of the group and looks along +x. */
export function drawRig(r3: Renderer3D, built: BuiltRig, pose: Pose): void {
  const { rig, body, head, limbs, top, ball } = built;
  const { body: whole, centre } = pose;
  r3.push();
  r3.translate(whole.x, whole.y, whole.z);
  r3.scale(pose.wide * whole.size, pose.tall * whole.size, pose.wide * whole.size);
  if (centre !== 0) r3.translate(0, centre, 0);
  if (whole.yaw !== 0) r3.rotateY(whole.yaw);
  if (whole.roll !== 0) r3.rotateX(whole.roll);
  if (whole.pitch !== 0) r3.rotateZ(whole.pitch);
  if (centre !== 0) r3.translate(0, -centre, 0);
  if (pose.ball === 1 && ball) {
    drawModel(r3, ball);
    r3.pop();
    return;
  }
  drawModel(r3, body);
  if (limbs && rig.limb && !rig.limb.on) drawLimbs(r3, limbs, rig.limb, pose.limb);
  if (head && rig.head && pose.head.size > 0.02) {
    r3.push();
    bendTo(r3, rig.head.pivot, pose.head, 1);
    drawModel(r3, head);
    r3.translate(-rig.head.pivot[0], -rig.head.pivot[1], -rig.head.pivot[2]);
    if (limbs && rig.limb?.on) drawLimbs(r3, limbs, rig.limb, pose.limb);
    if (top && rig.top?.on) drawTop(r3, top, rig.top, pose.top);
    r3.pop();
  }
  if (top && rig.top && !rig.top.on) drawTop(r3, top, rig.top, pose.top);
  r3.pop();
}

function drawTop(r3: Renderer3D, top: Model, joint: Joint, bend: Bend): void {
  if (bend.size <= 0.02) return;
  r3.push();
  bendTo(r3, joint.pivot, bend, 1);
  drawModel(r3, top);
  r3.pop();
}

function drawLimbs(r3: Renderer3D, limbs: readonly [Model, Model], joint: Joint, bend: Bend): void {
  if (bend.size <= 0.02) return;
  for (let i = 0; i < 2; i++) {
    r3.push();
    bendTo(r3, joint.pivot, bend, i === 0 ? 1 : -1);
    drawModel(r3, limbs[i]);
    r3.pop();
  }
}
