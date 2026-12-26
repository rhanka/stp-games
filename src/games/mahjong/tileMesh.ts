/**
 * Two-layer mahjong tile meshes and engraved face plates, built once per quality level.
 * Local origin (0, 0, 0) lies at the centre of the top rim plane; the base rests at y = -TILE_HEIGHT.
 */
import { fit, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import type { Point2 } from './art';

export type Level = Renderer3D['level'];

export const TILE_GAP = 0.024;
export const TILE_WIDTH = 1 - TILE_GAP;
export const TILE_DEPTH = 1.28 - TILE_GAP;
export const TILE_HEIGHT = 0.44;
export interface TileShape {
  readonly id: string;
  readonly planRadius: number;
  readonly crownRadius: number;
}

export const PLAN_RADIUS = 0.095;
export const CROWN_RADIUS = 0.036;
export const SALON_SHAPE: TileShape = { id: 'salon', planRadius: PLAN_RADIUS, crownRadius: CROWN_RADIUS };
export const BED_Y = -0.032;

const BACK_TOP = -0.275;
const JOINT_BOT = -0.28;
const JOINT_TOP = -0.258;
const FACE_BOT = -0.264;
const FACE_LIP = -0.252;
const RIM_INNER = CROWN_RADIUS + 0.044;
const BED_INSET = RIM_INNER + 0.026;
const FRAME_INSET = (CROWN_RADIUS + RIM_INNER) / 2;
const FRAME_HALF_W = 0.007;
const FRAME_Y = 0.0008;

export interface TileMeshes {
  readonly back: Mesh;
  readonly joint: Mesh;
  readonly face: Mesh;
}

export interface TileBodyMeshes extends TileMeshes {
  readonly freeFrame: Mesh;
  readonly fibreLight: Mesh;
  readonly fibreDark: Mesh;
  readonly node: Mesh;
  readonly shadowQuad: Mesh;
}

interface RingSpec {
  readonly y: number;
  readonly hx: number;
  readonly hz: number;
  readonly r: number;
}

type Vec3 = [number, number, number];

/** Cosine of the crease threshold used across gl3d: angles sharper than 50 degrees keep a hard edge. */
const CREASE = Math.cos((50 * Math.PI) / 180);

/** Perimeter points of a rounded rectangle in XZ, counter-clockwise when viewed from +y. */
function roundedRing({ y, hx, hz, r }: RingSpec, perCorner: number): Vec3[] {
  const rad = Math.min(r, hx - 0.001, hz - 0.001);
  const cx = hx - rad;
  const cz = hz - rad;
  const pts: Vec3[] = [];
  const corners: readonly (readonly [number, number, number])[] = [
    [cx, -cz, 0],
    [-cx, -cz, Math.PI / 2],
    [-cx, cz, Math.PI],
    [cx, cz, (Math.PI * 3) / 2],
  ];
  const steps = perCorner - 1;
  for (const [ox, oz, start] of corners) {
    for (let i = 0; i <= steps; i++) {
      const angle = start + (i * Math.PI) / (2 * steps);
      pts.push([ox + Math.cos(angle) * rad, y, oz - Math.sin(angle) * rad]);
    }
  }
  return pts;
}

function unitNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function addIfSmooth(sum: Vec3, base: Vec3, candidate: Vec3): void {
  if (dot3(base, candidate) >= CREASE) {
    sum[0] += candidate[0];
    sum[1] += candidate[1];
    sum[2] += candidate[2];
  }
}

/** Builds a loft from ordered rings (bottom to top) with outward CCW winding and optional caps. */
function buildLoft(specs: readonly RingSpec[], perCorner: number, smooth: boolean, capBottom: boolean, capTop: boolean): Mesh {
  const rings = specs.map((spec) => roundedRing(spec, perCorner));
  const ringCount = rings.length;
  const bandCount = ringCount - 1;
  const p = rings[0].length;
  const down: Vec3 = [0, -1, 0];
  const up: Vec3 = [0, 1, 0];

  const bandNormals: Vec3[][] = [];
  for (let k = 0; k < bandCount; k++) {
    const row: Vec3[] = [];
    for (let i = 0; i < p; i++) {
      const next = (i + 1) % p;
      row.push(unitNormal(rings[k][i], rings[k][next], rings[k + 1][next]));
    }
    bandNormals.push(row);
  }

  const smoothVertex = (k: number, r: number, i: number): Vec3 => {
    const base = bandNormals[k][i];
    if (!smooth) return base;
    const sum: Vec3 = [0, 0, 0];
    const prev = (i - 1 + p) % p;
    const incidentBands = r === 0 ? [0] : r === bandCount ? [bandCount - 1] : [r - 1, r];
    for (const band of incidentBands) {
      addIfSmooth(sum, base, bandNormals[band][prev]);
      addIfSmooth(sum, base, bandNormals[band][i]);
    }
    if (r === 0 && capBottom) addIfSmooth(sum, base, down);
    if (r === bandCount && capTop) addIfSmooth(sum, base, up);
    const len = Math.hypot(sum[0], sum[1], sum[2]) || 1;
    return [sum[0] / len, sum[1] / len, sum[2] / len];
  };

  const points: number[][] = [];
  const indices: number[] = [];

  for (let k = 0; k < bandCount; k++) {
    for (let i = 0; i < p; i++) {
      const next = (i + 1) % p;
      const a = points.length;
      const p0 = rings[k][i];
      const p1 = rings[k][next];
      const p2 = rings[k + 1][next];
      const p3 = rings[k + 1][i];
      const n0 = smoothVertex(k, k, i);
      const n1 = smoothVertex(k, k, next);
      const n2 = smoothVertex(k, k + 1, next);
      const n3 = smoothVertex(k, k + 1, i);
      points.push(
        [p0[0], p0[1], p0[2], n0[0], n0[1], n0[2]],
        [p1[0], p1[1], p1[2], n1[0], n1[1], n1[2]],
        [p2[0], p2[1], p2[2], n2[0], n2[1], n2[2]],
        [p3[0], p3[1], p3[2], n3[0], n3[1], n3[2]],
      );
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
  }

  if (capBottom) {
    const botBase = points.length;
    for (let i = 0; i < p; i++) {
      const pt = rings[0][i];
      points.push([pt[0], pt[1], pt[2], 0, -1, 0]);
    }
    for (let j = 1; j < p - 1; j++) indices.push(botBase, botBase + j + 1, botBase + j);
  }

  if (capTop) {
    const topBase = points.length;
    const topRing = rings[ringCount - 1];
    for (let i = 0; i < p; i++) {
      const pt = topRing[i];
      points.push([pt[0], pt[1], pt[2], 0, 1, 0]);
    }
    for (let j = 1; j < p - 1; j++) indices.push(topBase, topBase + j, topBase + j + 1);
  }

  return fit({ points, indices }, [], []);
}

/** Single continuous thin rounded engraved line lying flush inside the rim plateau. */
function buildFrameRing(perCorner: number, planRadius: number, frameInset = FRAME_INSET): Mesh {
  const hxMid = TILE_WIDTH / 2 - frameInset;
  const hzMid = TILE_DEPTH / 2 - frameInset;
  const rMid = Math.max(0.015, Math.min(planRadius * 0.63, hxMid - FRAME_HALF_W - 0.005));
  const outer = roundedRing({ y: FRAME_Y, hx: hxMid + FRAME_HALF_W, hz: hzMid + FRAME_HALF_W, r: rMid + FRAME_HALF_W }, perCorner);
  const inner = roundedRing({ y: FRAME_Y, hx: hxMid - FRAME_HALF_W, hz: hzMid - FRAME_HALF_W, r: rMid - FRAME_HALF_W }, perCorner);
  const p = outer.length;
  const points: number[][] = [];
  const indices: number[] = [];
  for (let i = 0; i < p; i++) {
    const next = (i + 1) % p;
    const a = points.length;
    const o0 = outer[i];
    const o1 = outer[next];
    const i1 = inner[next];
    const i0 = inner[i];
    points.push(
      [o0[0], o0[1], o0[2], 0, 1, 0],
      [o1[0], o1[1], o1[2], 0, 1, 0],
      [i1[0], i1[1], i1[2], 0, 1, 0],
      [i0[0], i0[1], i0[2], 0, 1, 0],
    );
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  return fit({ points, indices }, [], []);
}

/** One dark crosswise bamboo node strap on the visible left flank and front face. */
function buildBambooNode(): Mesh {
  const hx = TILE_WIDTH / 2 + 0.0012;
  const hz = TILE_DEPTH / 2 + 0.0012;
  const y0 = -TILE_HEIGHT + 0.002;
  const y1 = -0.282;
  const points: number[][] = [
    // Left flank node, outward normal (-1, 0, 0).
    [-hx, y0, -0.11, -1, 0, 0],
    [-hx, y0, -0.07, -1, 0, 0],
    [-hx, y1, -0.07, -1, 0, 0],
    [-hx, y1, -0.11, -1, 0, 0],
    // Front face node, outward normal (0, 0, 1).
    [0.06, y0, hz, 0, 0, 1],
    [0.1, y0, hz, 0, 0, 1],
    [0.1, y1, hz, 0, 0, 1],
    [0.06, y1, hz, 0, 0, 1],
  ];
  return fit({ points, indices: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7] }, [], []);
}

/** Unit horizontal strip x in [0, 1], z in [-0.5, 0.5] for straight contact shadows. */
function buildShadowQuad(): Mesh {
  const points: number[][] = [
    [0, 0, 0.5, 0, 1, 0],
    [1, 0, 0.5, 0, 1, 0],
    [1, 0, -0.5, 0, 1, 0],
    [0, 0, -0.5, 0, 1, 0],
  ];
  return fit({ points, indices: [0, 1, 2, 0, 2, 3] }, [], []);
}

function faceSpecsFor(
  hi: boolean,
  plain: boolean,
  hx: number,
  hz: number,
  r: number,
  rc: number,
  rimInner = RIM_INNER,
  bedInset = BED_INSET,
): RingSpec[] {
  const innerR = Math.max(0.01, r * 0.65);
  const bedR = Math.max(0.01, innerR - (bedInset - rimInner));
  if (plain) {
    return [
      { y: FACE_BOT, hx, hz, r },
      { y: -rc, hx, hz, r },
      { y: 0, hx: hx - rc, hz: hz - rc, r: Math.max(0.01, r - rc) },
      { y: 0, hx: hx - rimInner, hz: hz - rimInner, r: innerR },
      { y: BED_Y, hx: hx - bedInset, hz: hz - bedInset, r: bedR },
    ];
  }
  if (hi) {
    return [
      { y: FACE_BOT, hx: hx - 0.014, hz: hz - 0.014, r: Math.max(0.01, r - 0.014) },
      { y: FACE_LIP, hx, hz, r },
      { y: -rc, hx, hz, r },
      { y: 0, hx: hx - rc, hz: hz - rc, r: Math.max(0.01, r - rc) },
      { y: 0, hx: hx - rimInner, hz: hz - rimInner, r: innerR },
      { y: BED_Y, hx: hx - bedInset, hz: hz - bedInset, r: bedR },
    ];
  }
  return [
    { y: FACE_BOT, hx: hx - 0.014, hz: hz - 0.014, r: Math.max(0.01, r - 0.014) },
    { y: FACE_LIP, hx, hz, r },
    { y: -rc, hx, hz, r },
    { y: 0, hx: hx - rc, hz: hz - rc, r: Math.max(0.01, r - rc) },
    { y: 0, hx: hx - rimInner, hz: hz - rimInner, r: innerR },
    { y: BED_Y, hx: hx - bedInset, hz: hz - bedInset, r: bedR },
  ];
}

export function buildTileMeshes(level: Level, planRadius = PLAN_RADIUS, crownRadius = CROWN_RADIUS): TileMeshes {
  const hx = TILE_WIDTH / 2;
  const hz = TILE_DEPTH / 2;
  const r = planRadius;
  const rc = crownRadius;
  const plain = level === 'plain';
  const hi = level === 'high' || level === 'medium';
  const perCorner = hi ? 3 : 2;
  const smooth = !plain;

  const backSpecs: readonly RingSpec[] = plain
    ? [
        { y: -TILE_HEIGHT, hx, hz, r },
        { y: BACK_TOP, hx, hz, r },
      ]
    : [
        { y: -TILE_HEIGHT, hx: hx - 0.024, hz: hz - 0.024, r: Math.max(0.01, r - 0.024) },
        { y: -TILE_HEIGHT + 0.024, hx, hz, r },
        { y: -0.285, hx, hz, r },
        { y: BACK_TOP, hx: hx - 0.014, hz: hz - 0.014, r: Math.max(0.01, r - 0.014) },
      ];

  const jointSpecs: readonly RingSpec[] = [
    { y: JOINT_BOT, hx: hx - 0.014, hz: hz - 0.014, r: Math.max(0.01, r - 0.014) },
    { y: JOINT_TOP, hx: hx - 0.014, hz: hz - 0.014, r: Math.max(0.01, r - 0.014) },
  ];

  const faceSpecs = faceSpecsFor(hi, plain, hx, hz, r, rc);
  return {
    back: buildLoft(backSpecs, perCorner, smooth, true, true),
    joint: buildLoft(jointSpecs, perCorner, smooth, true, true),
    face: buildLoft(faceSpecs, perCorner, smooth, true, true),
  };
}

const meshCache = new Map<Level, TileMeshes>();
const bodyCache = new Map<Level, TileBodyMeshes>();
let cachedShapeId = SALON_SHAPE.id;
let sharedNode: Mesh | null = null;
let sharedShadowQuad: Mesh | null = null;

/** Shared watertight adult tile body meshes, built once per quality level. */
export function tileMeshesOf(level: Level): TileMeshes {
  let meshes = meshCache.get(level);
  if (!meshes) {
    meshes = buildTileMeshes(level);
    meshCache.set(level, meshes);
  }
  return meshes;
}

/** Optimized rendering meshes without hidden undersides, rebuilt and freed only when the look changes. */
export function tileBodyMeshesOf(level: Level, shape: TileShape = SALON_SHAPE): TileBodyMeshes {
  if (shape.id !== cachedShapeId) {
    bodyCache.clear();
    cachedShapeId = shape.id;
  }
  let meshes = bodyCache.get(level);
  if (!meshes) {
    const hx = TILE_WIDTH / 2;
    const hz = TILE_DEPTH / 2;
    const r = shape.planRadius;
    const rc = shape.crownRadius;
    const rimInner = rc + 0.044;
    const bedInset = rimInner + 0.026;
    const frameInset = (rc + rimInner) / 2;
    const plain = level === 'plain';
    const hi = level === 'high' || level === 'medium';
    const perCorner = hi ? 3 : 2;
    const smooth = !plain;
    const fHx = hx + 0.0008;
    const fHz = hz + 0.0008;
    const fR = r + 0.0008;

    const backSpecs: readonly RingSpec[] = [
      { y: -TILE_HEIGHT, hx, hz, r },
      { y: BACK_TOP, hx, hz, r },
    ];
    const jointSpecs: readonly RingSpec[] = [
      { y: JOINT_BOT, hx: hx - 0.014, hz: hz - 0.014, r: Math.max(0.01, r - 0.014) },
      { y: JOINT_TOP, hx: hx - 0.014, hz: hz - 0.014, r: Math.max(0.01, r - 0.014) },
    ];
    const faceSpecs = faceSpecsFor(hi, plain, hx, hz, r, rc, rimInner, bedInset);

    meshes = {
      back: buildLoft(backSpecs, perCorner, smooth, false, false),
      joint: buildLoft(jointSpecs, perCorner, smooth, false, false),
      face: buildLoft(faceSpecs, perCorner, smooth, false, true),
      freeFrame: buildFrameRing(perCorner, r, frameInset),
      fibreLight: buildLoft([{ y: -0.382, hx: fHx, hz: fHz, r: fR }, { y: -0.352, hx: fHx, hz: fHz, r: fR }], perCorner, smooth, false, false),
      fibreDark: buildLoft([{ y: -0.332, hx: fHx, hz: fHz, r: fR }, { y: -0.308, hx: fHx, hz: fHz, r: fR }], perCorner, smooth, false, false),
      node: (sharedNode ??= buildBambooNode()),
      shadowQuad: (sharedShadowQuad ??= buildShadowQuad()),
    };
    bodyCache.set(level, meshes);
  }
  return meshes;
}

const ptKey = ([x, y]: Point2) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)}`;
const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Removes consecutive duplicate points and ensures CCW winding with y down (negative signed area). */
function cleanPoly(raw: readonly Point2[]): Point2[] {
  const pts: Point2[] = [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    const prev = pts.at(-1);
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-6) pts.push(p);
  }
  while (pts.length > 1 && Math.hypot(pts[0][0] - pts.at(-1)![0], pts[0][1] - pts.at(-1)![1]) <= 1e-6) pts.pop();
  if (pts.length < 3) return [];
  let signed = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    signed += a[0] * b[1] - b[0] * a[1];
  }
  return signed > 0 ? pts.reverse() : pts;
}

/** Extrudes convex art.ts polygons (y down) into tile space (X right, Z down), skipping shared seam walls. */
export function engravedPlate(rawPolys: readonly (readonly Point2[])[], y0: number, top: number, scale: number, flat: boolean): Mesh {
  const polys = rawPolys.map(cleanPoly).filter((poly) => poly.length >= 3);
  const points: number[][] = [];
  const indices: number[] = [];

  const counts = flat ? null : new Map<string, number>();
  if (counts) {
    for (const poly of polys) {
      const keys = poly.map(ptKey);
      for (let i = 0; i < keys.length; i++) {
        const key = edgeKey(keys[i], keys[(i + 1) % keys.length]);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }

  for (const poly of polys) {
    const n = poly.length;
    const base = points.length;
    for (let i = 0; i < n; i++) points.push([poly[i][0] * scale, top, poly[i][1] * scale, 0, 1, 0]);
    for (let j = 1; j < n - 1; j++) indices.push(base, base + j, base + j + 1);

    if (!counts) continue;
    const keys = poly.map(ptKey);
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      if (counts.get(edgeKey(keys[i], keys[next])) !== 1) continue;
      const a = poly[i];
      const b = poly[next];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      // With CCW y-down (X, Z) winding, outward edge normal is (-dz, 0, dx).
      const nx = -dz / len;
      const nz = dx / len;
      const wa = points.length;
      points.push(
        [a[0] * scale, y0, a[1] * scale, nx, 0, nz],
        [b[0] * scale, y0, b[1] * scale, nx, 0, nz],
        [b[0] * scale, top, b[1] * scale, nx, 0, nz],
        [a[0] * scale, top, a[1] * scale, nx, 0, nz],
      );
      indices.push(wa, wa + 1, wa + 2, wa, wa + 2, wa + 3);
    }
  }

  return fit({ points, indices }, [], []);
}

/** Flat polygon helpers keeping triangle counts low on small round pieces and `plain` quality. */
export function flatDisc(x: number, y: number, r: number, top: number, scale: number, sides = 6): Mesh {
  const poly: Point2[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (i * 2 * Math.PI) / sides;
    poly.push([x + Math.cos(angle) * r, y - Math.sin(angle) * r]);
  }
  return engravedPlate([poly], top, top, scale, true);
}

export function flatRing(x: number, y: number, r: number, w: number, top: number, scale: number, sides = 8): Mesh {
  if (r <= 0.01) return flatDisc(x, y, Math.max(0.01, r), top, scale, sides);
  const rIn = Math.max(0.01, r - w);
  if (rIn >= r) return flatDisc(x, y, r, top, scale, sides);
  const quads: Point2[][] = [];
  for (let i = 0; i < sides; i++) {
    const a0 = (i * 2 * Math.PI) / sides;
    const a1 = ((i + 1) * 2 * Math.PI) / sides;
    const s0 = Math.sin(a0);
    const c0 = Math.cos(a0);
    const s1 = Math.sin(a1);
    const c1 = Math.cos(a1);
    quads.push([
      [x + r * s0, y - r * c0],
      [x + r * s1, y - r * c1],
      [x + rIn * s1, y - rIn * c1],
      [x + rIn * s0, y - rIn * c0],
    ]);
  }
  return engravedPlate(quads, top, top, scale, true);
}

export function flatBar(x: number, y: number, w: number, h: number, turn: number, top: number, scale: number): Mesh {
  const hw = w / 2;
  const hh = h / 2;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const rot = (lx: number, ly: number): Point2 => [x + lx * cos - ly * sin, y + lx * sin + ly * cos];
  return engravedPlate([[rot(-hw, -hh), rot(-hw, hh), rot(hw, hh), rot(hw, -hh)]], top, top, scale, true);
}

export function flatTip(x: number, y: number, w: number, h: number, turn: number, top: number, scale: number): Mesh {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const rot = (lx: number, ly: number): Point2 => [x + lx * cos - ly * sin, y + lx * sin + ly * cos];
  return engravedPlate([[rot(0, -h / 2), rot(-w / 2, h / 2), rot(w / 2, h / 2)]], top, top, scale, true);
}
