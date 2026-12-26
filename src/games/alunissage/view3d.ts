import { bake } from '../../gl3d/bake';
import { orbit, perspective } from '../../gl3d/matrix';
import type { Mood } from '../../gl3d/moods';
import { fit, lathe, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import {
  envelopeOf,
  FOOT_SPAN,
  LEG_H,
  padCenterAt,
  type Sector,
  terrainClearance,
  type TerrainPoint,
  WORLD_W,
} from './rules';
import { DUST_COUNT, type DrawState, effCamYOf, effHalfHOf, PAL, terrainKeyOf } from './view2d';

const FOV = 0.72;
const PITCH = 0.08;
const TAN_HALF_FOV = Math.tan(FOV * 0.5);
const STAGE_MIN: readonly [number, number, number] = [-8, -10, -10];
const STAGE_MAX: readonly [number, number, number] = [WORLD_W + 8, 95, 10];
const WORLD_X_MIN = -90;
const WORLD_X_MAX = WORLD_W + 90;

const MOOD_EVENING: Mood = {
  key: { direction: [-0.68, 0.58, 0.45], color: [1.65, 1.62, 1.56], soft: 0.14 },
  shadow: 0.72,
  sky: [0.14, 0.21, 0.34],
  bounce: [0.09, 0.11, 0.15],
  rim: { direction: [0.52, 0.35, -0.78], color: [0.36, 0.54, 0.84] },
  window: { direction: [-0.42, 0.62, 0.66], outer: 0.94, inner: 0.99, color: [1.6, 1.65, 1.78] },
  occlusion: { radius: 0.6, strength: 0.68 },
  exposure: 1.05,
  saturation: 1.08,
  vignette: 0.14,
  shine: 0.26,
  backdrop: {
    top: [0.008, 0.014, 0.032],
    middle: [0.018, 0.032, 0.068],
    bottom: [0.012, 0.020, 0.040],
    horizon: 0.42,
  },
};

const MOOD_DAY: Mood = {
  key: { direction: [-0.66, 0.62, 0.42], color: [1.85, 1.82, 1.76], soft: 0.16 },
  shadow: 0.62,
  sky: [0.24, 0.34, 0.50],
  bounce: [0.16, 0.19, 0.24],
  rim: { direction: [0.52, 0.35, -0.78], color: [0.32, 0.46, 0.72] },
  window: { direction: [-0.44, 0.62, 0.64], outer: 0.94, inner: 0.99, color: [1.8, 1.84, 1.92] },
  occlusion: { radius: 0.55, strength: 0.60 },
  exposure: 1.02,
  saturation: 1.06,
  vignette: 0.08,
  shine: 0.28,
  backdrop: {
    top: [0.025, 0.048, 0.105],
    middle: [0.055, 0.098, 0.185],
    bottom: [0.038, 0.062, 0.115],
    horizon: 0.44,
  },
};

const LOOK_EVENING: SceneLook = {
  mood: MOOD_EVENING,
  background: PAL.skyTopNight,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'alunissage',
};

const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY,
  background: PAL.skyTopDay,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'alunissage',
};

const EARTH_SUN: readonly [number, number, number] = (() => {
  const x = -0.62;
  const y = 0.50;
  const z = 0.60;
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
})();

function pushTriOut(
  points: readonly number[][],
  indices: number[],
  i0: number,
  i1: number,
  i2: number,
) {
  const a = points[i0];
  const b = points[i1];
  const c = points[i2];
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const cx = uy * vz - uz * vy;
  const cy = uz * vx - ux * vz;
  const cz = ux * vy - uy * vx;
  const dot = cx * a[3] + cy * a[4] + cz * a[5];
  if (dot >= 0) indices.push(i0, i1, i2);
  else indices.push(i0, i2, i1);
}

function buildSphereMesh(segLon: number, segLat: number): Mesh {
  const points: number[][] = [];
  const indices: number[] = [];
  const row = segLon + 1;
  for (let iy = 0; iy <= segLat; iy++) {
    const phi = (iy / segLat) * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    for (let ix = 0; ix <= segLon; ix++) {
      const theta = (ix / segLon) * Math.PI * 2;
      const nx = sinP * Math.sin(theta);
      const ny = cosP;
      const nz = sinP * Math.cos(theta);
      points.push([nx, ny, nz, nx, ny, nz]);
    }
  }
  for (let iy = 0; iy < segLat; iy++) {
    for (let ix = 0; ix < segLon; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      if (iy > 0) indices.push(a, c, b);
      if (iy < segLat - 1) indices.push(c, d, b);
    }
  }
  return fit({ points, indices }, [], []);
}

function buildCapMesh(radius: number, maxAngle: number, segAz: number, segRad: number): Mesh {
  const w = EARTH_SUN;
  const ux0 = w[2];
  const uy0 = 0;
  const uz0 = -w[0];
  const uLen = Math.hypot(ux0, uy0, uz0);
  const ux = ux0 / uLen;
  const uy = uy0 / uLen;
  const uz = uz0 / uLen;
  const vx = w[1] * uz - w[2] * uy;
  const vy = w[2] * ux - w[0] * uz;
  const vz = w[0] * uy - w[1] * ux;

  const points: number[][] = [];
  const indices: number[] = [];
  const row = segAz + 1;
  for (let ir = 0; ir <= segRad; ir++) {
    const rho = (ir / segRad) * maxAngle;
    const sR = Math.sin(rho);
    const cR = Math.cos(rho);
    for (let ia = 0; ia <= segAz; ia++) {
      const ang = (ia / segAz) * Math.PI * 2;
      const cA = Math.cos(ang);
      const sA = Math.sin(ang);
      const nx = w[0] * cR + sR * (ux * cA + vx * sA);
      const ny = w[1] * cR + sR * (uy * cA + vy * sA);
      const nz = w[2] * cR + sR * (uz * cA + vz * sA);
      points.push([nx * radius, ny * radius, nz * radius, nx, ny, nz]);
    }
  }
  for (let ir = 0; ir < segRad; ir++) {
    for (let ia = 0; ia < segAz; ia++) {
      const a = ir * row + ia;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      if (ir === 0) indices.push(a, c, d);
      else {
        indices.push(a, c, b);
        indices.push(c, d, b);
      }
    }
  }
  return fit({ points, indices }, [], []);
}

function sphPoint(lonDeg: number, latDeg: number, radius: number): number[] {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  const cosL = Math.cos(lat);
  const nx = Math.sin(lon) * cosL;
  const ny = Math.sin(lat);
  const nz = Math.cos(lon) * cosL;
  return [nx * radius, ny * radius, nz * radius, nx, ny, nz];
}

function buildContinentsMesh(radius: number): Mesh {
  const points: number[][] = [];
  const indices: number[] = [];
  const patches = [
    { lon: -24, lat: 24, rx: 24, ry: 16, seed: 1.3 },
    { lon: -32, lat: -16, rx: 18, ry: 21, seed: 2.7 },
    { lon: 14, lat: 15, rx: 16, ry: 11, seed: 4.1 },
    { lon: -6, lat: -30, rx: 10, ry: 7, seed: 5.5 },
    { lon: -48, lat: 41, rx: 11, ry: 8, seed: 6.8 },
  ];
  const segs = 20;
  for (let p = 0; p < patches.length; p++) {
    const { lon, lat, rx, ry, seed } = patches[p];
    const centerIdx = points.length;
    points.push(sphPoint(lon, lat, radius));
    const midStart = points.length;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const f = 1 + 0.24 * Math.sin(a * 2 + seed) + 0.18 * Math.cos(a * 3 - seed * 1.4) + 0.12 * Math.sin(a * 5 + seed * 0.7);
      points.push(sphPoint(lon + Math.cos(a) * rx * f * 0.55, lat + Math.sin(a) * ry * f * 0.55, radius));
    }
    const outStart = points.length;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const f = 1 + 0.24 * Math.sin(a * 2 + seed) + 0.18 * Math.cos(a * 3 - seed * 1.4) + 0.12 * Math.sin(a * 5 + seed * 0.7);
      points.push(sphPoint(lon + Math.cos(a) * rx * f, lat + Math.sin(a) * ry * f, radius));
    }
    for (let i = 0; i < segs; i++) {
      const ni = (i + 1) % segs;
      pushTriOut(points, indices, centerIdx, midStart + i, midStart + ni);
      pushTriOut(points, indices, midStart + i, outStart + i, outStart + ni);
      pushTriOut(points, indices, midStart + i, outStart + ni, midStart + ni);
    }
  }
  return fit({ points, indices }, [], []);
}

function buildCloudSwirlsMesh(radius: number): Mesh {
  const points: number[][] = [];
  const indices: number[] = [];
  const bands = [
    { l0: -60, l1: 8, b0: 6, amp: 8, freq: 1.5, phase: 0.4, w: 3.4 },
    { l0: -54, l1: -6, b0: 33, amp: 7, freq: 1.8, phase: 1.7, w: 3.0 },
    { l0: -20, l1: 26, b0: 21, amp: 6, freq: 1.4, phase: 3.1, w: 2.6 },
    { l0: -56, l1: -10, b0: -17, amp: 6, freq: 1.6, phase: 2.2, w: 2.8 },
    { l0: -38, l1: 12, b0: -31, amp: 5, freq: 1.7, phase: 0.9, w: 2.4 },
    { l0: -36, l1: 20, b0: 47, amp: 4, freq: 1.2, phase: 4.0, w: 2.2 },
  ];
  const steps = 16;
  for (let bi = 0; bi < bands.length; bi++) {
    const b = bands[bi];
    const start = points.length;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const lon = b.l0 + (b.l1 - b.l0) * t;
      const lat = b.b0 + Math.sin(t * Math.PI * b.freq + b.phase) * b.amp;
      const taper = Math.max(0.18, Math.pow(Math.sin(t * Math.PI), 0.85));
      const hw = b.w * taper;
      points.push(sphPoint(lon, lat - hw, radius));
      points.push(sphPoint(lon, lat + hw, radius));
    }
    for (let s = 0; s < steps; s++) {
      const a = start + s * 2;
      pushTriOut(points, indices, a, a + 2, a + 3);
      pushTriOut(points, indices, a, a + 3, a + 1);
    }
  }
  return fit({ points, indices }, [], []);
}

function buildAtmosphereRingMesh(rIn: number, rOut: number, segs: number, sx: number, sy: number): Mesh {
  const points: number[][] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    points.push([c * rIn + sx, s * rIn + sy, -0.02, 0, 0, 1]);
    points.push([c * rOut + sx, s * rOut + sy, -0.02, 0, 0, 1]);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 3);
    indices.push(a, a + 3, a + 1);
  }
  return fit({ points, indices }, [], []);
}

function craterDip(x: number, cx: number, rad: number, depth: number): number {
  const t = Math.abs(x - cx) / rad;
  if (t >= 1.35) return 0;
  if (t < 0.8) {
    const u = t / 0.8;
    return depth * (1 - u * u);
  }
  const u = (t - 0.8) / 0.55;
  return -depth * 0.22 * Math.sin(u * Math.PI);
}

function farHillY(x: number): number {
  const base = 47 + Math.sin(x * 0.055 + 0.6) * 7.2 + Math.cos(x * 0.11 - 0.9) * 3.8 + Math.sin(x * 0.23 + 1.4) * 1.4;
  return (
    base -
    craterDip(x, 12, 11, 3.2) -
    craterDip(x, 48, 14, 4.0) -
    craterDip(x, 96, 12, 3.6) -
    craterDip(x, -26, 13, 3.4) -
    craterDip(x, 142, 13, 3.5)
  );
}

function midHillY(x: number): number {
  const base = 33 + Math.sin(x * 0.072 + 2.3) * 5.8 + Math.cos(x * 0.145 + 0.4) * 3.2 + Math.sin(x * 0.29 - 0.5) * 1.3;
  return (
    base -
    craterDip(x, -14, 9, 2.8) -
    craterDip(x, 28, 10, 3.0) -
    craterDip(x, 72, 11, 3.4) -
    craterDip(x, 110, 9, 2.6) -
    craterDip(x, 152, 10, 2.8)
  );
}

function buildHillRowMesh(zCenter: number, depth: number, yBottom: number, heightFn: (x: number) => number): Mesh {
  const samples = 136;
  const points: number[][] = [];
  const indices: number[] = [];
  const dx = (WORLD_X_MAX - WORLD_X_MIN) / samples;

  const pushNorm = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    const l = Math.hypot(nx, ny, nz) || 1;
    points.push([x, y, z, nx / l, ny / l, nz / l]);
  };

  for (let i = 0; i <= samples; i++) {
    const x = WORLD_X_MIN + i * dx;
    const h = heightFn(x);
    const slope = (heightFn(x + dx) - heightFn(x - dx)) / (2 * dx);
    const nx = -slope;
    pushNorm(x, h - 1.1, zCenter - depth * 0.55, nx * 0.8, 0.9, -0.35);
    pushNorm(x, h, zCenter - depth * 0.12, nx * 0.9, 0.96, 0.22);
    pushNorm(x, h - 3.8 - 1.1 * Math.sin(x * 0.09), zCenter + depth * 0.24, nx * 0.65, 0.62, 0.78);
    pushNorm(x, yBottom, zCenter + depth * 0.55, nx * 0.2, 0.16, 0.98);
  }
  for (let i = 0; i < samples; i++) {
    for (let r = 0; r < 3; r++) {
      const a = i * 4 + r;
      const b = a + 1;
      const c = (i + 1) * 4 + r;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }
  return fit({ points, indices }, [], []);
}

function extendPoints(src: readonly TerrainPoint[]): TerrainPoint[] {
  const out: TerrainPoint[] = [];
  const first = src[0];
  for (let i = 10; i >= 1; i--) {
    out.push({ x: -i * 9, y: first.y + Math.sin(i * 0.45) * 2.4 + i * 0.35 });
  }
  for (let i = 0; i < src.length; i++) out.push(src[i]);
  const last = src[src.length - 1];
  for (let i = 1; i <= 10; i++) {
    out.push({ x: WORLD_W + i * 9, y: last.y + Math.sin(i * 0.42 + 0.8) * 2.4 + i * 0.35 });
  }
  return out;
}

function buildStratumMesh(
  pts: readonly TerrainPoint[],
  topFn: (p: TerrainPoint) => number,
  botFn: (p: TerrainPoint) => number,
  zFront: number,
): Mesh {
  const points: number[][] = [];
  const indices: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const yt = topFn(p);
    const yb = Math.min(yt - 0.5, botFn(p));
    const nx = Math.sin(p.x * 0.27) * 0.16;
    const len = Math.hypot(nx, 0.22, 0.96);
    points.push([p.x, yt + 0.16, zFront - 0.18, 0, 0.88, 0.48]);
    points.push([p.x, yt, zFront, nx / len, 0.22 / len, 0.96 / len]);
    points.push([p.x, yb, zFront, nx / len, 0.08 / len, 0.99 / len]);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    for (let r = 0; r < 2; r++) {
      const a = i * 3 + r;
      const b = a + 1;
      const c = (i + 1) * 3 + r;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }
  return fit({ points, indices }, [], []);
}

interface NearMeshes {
  readonly key: string;
  readonly pts: TerrainPoint[];
  readonly top: Mesh;
  readonly s1: Mesh;
  readonly s2: Mesh;
  readonly s3: Mesh;
}

let cachedNear: NearMeshes | null = null;

function nearMeshesFor(ptsSrc: readonly TerrainPoint[], key: string): NearMeshes {
  if (cachedNear && cachedNear.key === key) return cachedNear;
  const pts = extendPoints(ptsSrc);
  const topPts: number[][] = [];
  const topIdx: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const cur = pts[i];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = Math.max(0.01, next.x - prev.x);
    const dy = next.y - prev.y;
    const nLen = Math.hypot(-dy, dx) || 1;
    const nx = -dy / nLen;
    const ny = dx / nLen;
    const x = cur.x;
    const y = cur.y;
    topPts.push([x, y - 0.65, -4.4, nx * 0.55, 0.45, -0.7]);
    topPts.push([x, y, -3.5, nx, ny, 0]);
    topPts.push([x, y, 3.5, nx, ny, 0]);
    topPts.push([x, y - 0.34, 4.24, nx * 0.42, 0.72, 0.55]);
    topPts.push([x, y - 1.38, 4.38, nx * 0.18, 0.12, 0.98]);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    for (let r = 0; r < 4; r++) {
      const a = i * 5 + r;
      const b = a + 1;
      const c = (i + 1) * 5 + r;
      const d = c + 1;
      topIdx.push(a, b, c);
      topIdx.push(b, d, c);
    }
  }
  const s1Top = (p: TerrainPoint) => p.y - 1.05;
  const s1Bot = (p: TerrainPoint) => p.y - 2.9 - Math.sin(p.x * 0.11 + 0.5) * 1.4 - Math.cos(p.x * 0.24) * 0.65;
  const s2Bot = (p: TerrainPoint) => p.y - 9.0 - Math.sin(p.x * 0.08 + 2.1) * 2.2 - Math.cos(p.x * 0.19) * 1.0;

  cachedNear = {
    key,
    pts,
    top: fit({ points: topPts, indices: topIdx }, [], []),
    s1: buildStratumMesh(pts, s1Top, s1Bot, 4.24),
    s2: buildStratumMesh(pts, s1Bot, s2Bot, 4.14),
    s3: buildStratumMesh(pts, s2Bot, () => -60, 4.04),
  };
  return cachedNear;
}

interface LunarMeshes {
  readonly body: Mesh;
  readonly bell: Mesh;
  readonly plume: Mesh;
  readonly dish: Mesh;
  readonly padRing: Mesh;
  readonly craterRim: Mesh;
  readonly boulder: Mesh;
  readonly farHills: Mesh;
  readonly midHills: Mesh;
  readonly earthNight: Mesh;
  readonly earthDusk: Mesh;
  readonly earthLit: Mesh;
  readonly earthLand: Mesh;
  readonly earthCloud: Mesh;
  readonly earthRim: Mesh;
}

let cachedMeshes: LunarMeshes | null = null;
function meshesOf(): LunarMeshes {
  if (cachedMeshes) return cachedMeshes;
  cachedMeshes = {
    body: lathe(
      [
        [1.18, -0.62],
        [1.46, -0.35],
        [1.46, 0.45],
        [1.18, 0.64],
        [0.01, 0.64],
        [0.01, -0.62],
        [1.18, -0.62],
      ],
      8,
    ),
    bell: lathe(
      [
        [0.64, -1.28],
        [0.44, -0.84],
        [0.28, -0.58],
        [0.01, -0.58],
        [0.01, -1.28],
        [0.64, -1.28],
      ],
      14,
    ),
    plume: lathe(
      [
        [0.01, -2.9],
        [0.54, -0.2],
        [0.44, 0],
        [0.01, 0],
        [0.01, -2.9],
      ],
      12,
    ),
    dish: lathe(
      [
        [0.01, 0],
        [0.28, 0.04],
        [0.44, 0.16],
        [0.40, 0.19],
        [0.01, 0.05],
        [0.01, 0],
      ],
      12,
    ),
    padRing: lathe(
      [
        [0.98, 0],
        [0.98, 0.08],
        [0.92, 0.11],
        [0.76, 0.11],
        [0.70, 0.08],
        [0.70, 0],
        [0.98, 0],
      ],
      48,
    ),
    craterRim: lathe(
      [
        [1.12, -0.04],
        [0.88, 0.16],
        [0.68, 0.14],
        [0.42, -0.03],
        [0.01, -0.04],
      ],
      18,
    ),
    boulder: lathe(
      [
        [0.01, -0.15],
        [0.95, -0.1],
        [1.02, 0.18],
        [0.76, 0.56],
        [0.34, 0.72],
        [0.01, 0.74],
      ],
      7,
    ),
    farHills: buildHillRowMesh(-32, 6.4, -60, farHillY),
    midHills: buildHillRowMesh(-18, 5.4, -60, midHillY),
    earthNight: buildSphereMesh(48, 24),
    earthDusk: buildCapMesh(1.006, Math.PI * 0.56, 48, 12),
    earthLit: buildCapMesh(1.01, Math.PI * 0.49, 48, 12),
    earthLand: buildContinentsMesh(1.014),
    earthCloud: buildCloudSwirlsMesh(1.024),
    earthRim: buildAtmosphereRingMesh(0.97, 1.13, 64, EARTH_SUN[0] * 0.03, EARTH_SUN[1] * 0.03),
  };
  return cachedMeshes;
}

const DEBRIS = [
  { vx: -3.0, vz: 1.4, w: 0.72, h: 0.14, d: 0.56, spin: 2.1, foil: true },
  { vx: 2.7, vz: 1.2, w: 0.58, h: 0.12, d: 0.44, spin: -1.8, foil: true },
  { vx: 1.8, vz: 1.65, w: 0.85, h: 0.12, d: 0.12, spin: 3.1, foil: false },
  { vx: -1.7, vz: 1.5, w: 0.62, h: 0.11, d: 0.11, spin: -2.6, foil: false },
  { vx: 3.6, vz: 0.65, w: 0.46, h: 0.14, d: 0.42, spin: 1.5, foil: true },
] as const;

export interface LunarCamera {
  readonly camera: Camera;
  readonly proj: Float32Array;
  readonly view: Float32Array;
  area: { x: number; y: number; width: number; height: number };
}

export function createLunarCamera(layout: Layout): LunarCamera {
  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const area = { x: 0, y: 0, width: layout.width, height: layout.height };
  return {
    camera: { views: [{ projection: proj, view, area }] },
    proj,
    view,
    area,
  };
}

export function updateLunarCamera(lc: LunarCamera, layout: Layout, st: DrawState): void {
  const W = layout.width;
  const H = layout.height;
  lc.area.width = W;
  lc.area.height = H;
  const aspect = W / Math.max(1, H);
  const effHalfH = effHalfHOf(layout, st.camera);
  const scale = H / (effHalfH * 2);
  const effCamY = effCamYOf(layout, st.camera, scale);
  const dist = effHalfH / TAN_HALF_FOV;
  perspective(lc.proj, FOV, aspect, 1.5, 220);
  orbit(lc.view, st.camera.camX, effCamY, 0, 0, PITCH, dist);
}

const bakedStars = Array.from({ length: 48 }, (_, i) => ({
  x: -36 + (((i * 73 + 19) % 97) / 97) * (WORLD_W + 72),
  y: 44 + (((i * 41 + 11) % 89) / 89) * 66,
  r: i % 5 === 0 ? 0.34 : 0.2,
}));

let stState: DrawState | null = null;
let stDark = true;
let stNearKey = '';

function yAtPts(pts: readonly TerrainPoint[], x: number): { y: number; slope: number } {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (x <= b.x) {
      const span = b.x - a.x;
      if (span <= 1e-5) return { y: a.y, slope: 0 };
      const t = (x - a.x) / span;
      return { y: a.y + (b.y - a.y) * t, slope: Math.atan2(b.y - a.y, span) };
    }
  }
  const last = pts[pts.length - 1];
  return { y: last.y, slope: 0 };
}

function drawStaticLunar(r: Renderer3D): void {
  const s = stState!;
  const dark = stDark;
  const m = meshesOf();
  const near = nearMeshesFor(s.sector.points, stNearKey);

  // Opaque shapes only inside `still` (translucent elements are drawn per frame).
  r.push();
  r.glow(0.95);
  r.material('matte');
  for (let i = 0; i < bakedStars.length; i++) {
    const st = bakedStars[i];
    r.sphere(st.x, st.y, -58, st.r, PAL.starSolid);
  }
  r.pop();

  r.push();
  r.material('stone', 2);
  r.glow(0.08);
  r.mesh(m.farHills, 0, 0, 0, dark ? PAL.farRidgeNight : PAL.farRidgeDay);
  r.pop();

  r.material('stone', 5);
  r.mesh(m.midHills, 0, 0, 0, dark ? PAL.midRidgeNight : PAL.midRidgeDay);

  r.material('stone', 8);
  r.mesh(near.top, 0, 0, 0, dark ? PAL.rockTopNight : PAL.rockTopDay);
  r.material('stone', 11);
  r.mesh(near.s1, 0, 0, 0, dark ? PAL.rockStrata1Night : PAL.rockStrata1Day);
  r.material('stone', 14);
  r.mesh(near.s2, 0, 0, 0, dark ? PAL.rockStrata2Night : PAL.rockStrata2Day);
  r.material('stone', 17);
  r.mesh(near.s3, 0, 0, 0, dark ? PAL.rockStrata3Night : PAL.rockStrata3Day);

  const trenchHalf = s.sector.padMoveAmp > 0 ? s.sector.padMoveAmp + s.sector.padW * 0.5 + 2.6 : s.sector.padW * 0.5 + 2.0;
  const padX0 = s.sector.padBaseX - trenchHalf;
  const padX1 = s.sector.padBaseX + trenchHalf;
  const shadowCol = dark ? PAL.rockShadowNight : PAL.rockShadowDay;
  const rimCol = dark ? PAL.craterRimNight : PAL.craterRimDay;
  const rockCol = dark ? PAL.rockStrata1Night : PAL.rockStrata1Day;

  let h = (s.sector.seed ^ Math.imul(s.sector.index + 3, 0x9e3779b1)) >>> 0;
  const nextRnd = () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 0x100000000;
  };

  for (let i = 0; i < 16; i++) {
    const cx = -18 + nextRnd() * (WORLD_W + 36);
    if (cx > padX0 && cx < padX1) continue;
    const hit = yAtPts(near.pts, cx);
    const cz = -2.4 + nextRnd() * 4.8;
    const rad = 0.85 + nextRnd() * 1.15;
    r.push();
    r.translate(cx, hit.y + 0.02, cz);
    r.rotateZ(hit.slope);
    r.scale(rad, 0.85, rad * 0.88);
    r.material('stone', 20 + i);
    r.mesh(m.craterRim, 0, 0, 0, rimCol);
    r.pop();
    r.push();
    r.translate(cx + 0.06, hit.y + 0.03, cz);
    r.rotateZ(hit.slope);
    r.material('matte');
    r.cylinder(0, 0, 0, rad * 0.44, 0.04, shadowCol);
    r.pop();
  }

  for (let i = 0; i < s.sector.rocks.length; i++) {
    const rk = s.sector.rocks[i];
    const hit = yAtPts(near.pts, rk.x);
    const sx = rk.rx;
    const sy = rk.ry / 0.88;
    const sz = rk.rz;
    r.push();
    r.translate(rk.x, hit.y + sy * 0.14, rk.z);
    r.rotateZ(hit.slope);
    r.rotateY(rk.yaw);
    r.scale(sx, sy, sz);
    r.material('stone', 40 + i);
    r.mesh(m.boulder, 0, 0, 0, rockCol);
    r.pop();
    r.push();
    r.translate(rk.x + sx * 0.62, hit.y + 0.03, rk.z - sz * 0.24);
    r.rotateZ(hit.slope);
    r.scale(1.25, 1, 0.78);
    r.material('matte');
    r.cylinder(0, 0, 0, sx * 0.92, 0.04, shadowCol);
    r.pop();
  }

  if (s.sector.padMoveAmp > 0) {
    const rw = s.sector.padMoveAmp * 2 + s.sector.padW + 1.6;
    r.material('steel');
    r.box(s.sector.padBaseX, s.sector.padY - 0.55, 0, rw, 0.4, 3.2, PAL.steelLo, 0);
    r.box(s.sector.padBaseX, s.sector.padY - 0.85, -1.2, rw, 0.25, 0.4, PAL.steel, 0);
    r.box(s.sector.padBaseX, s.sector.padY - 0.85, 1.2, rw, 0.25, 0.4, PAL.steel, 0);
  }
}

export function staticBakeKeyOf(
  sector: Pick<Sector, 'seed' | 'index' | 'diff'>,
  dark: boolean,
  layoutKey: string,
  quality: string,
): string {
  return `${sector.seed}:${sector.index}:${sector.diff}:${dark ? 'n' : 'd'}:${layoutKey}:${quality}`;
}

export function drawMoon3D(r: Renderer3D, lc: LunarCamera, st: DrawState, layoutKey: string): void {
  const dark = r.theme.dark;
  const m = meshesOf();
  stState = st;
  stDark = dark;
  stNearKey = terrainKeyOf(st.sector);
  const staticKey = staticBakeKeyOf(st.sector, dark, layoutKey, r.level);

  r.begin(lc.camera, dark ? LOOK_EVENING : LOOK_DAY);
  r.still('lunar-static', bake, drawStaticLunar, staticKey);

  const aspect = lc.area.width / Math.max(1, lc.area.height);
  const effHalfH = lc.area.width > lc.area.height * 1.1 ? st.camera.halfH * (11.0 / 15.5) : st.camera.halfH;
  const scale = lc.area.height / (effHalfH * 2);
  const effCamY = st.camera.camY - (lc.area.height * 0.5 - lc.area.height * 0.36) / scale;
  const dist0 = effHalfH / TAN_HALF_FOV;
  const ez = -52;
  const scaleZ = (dist0 - ez) / dist0;
  const wide = lc.area.width > lc.area.height * 1.1;
  const pxFrac = wide ? 0.64 : 0.58;
  const pyFrac = wide ? 0.56 : 0.48;
  const ex = st.camera.camX + effHalfH * aspect * pxFrac * scaleZ - (st.camera.camX - WORLD_W * 0.5) * 0.04;
  const ey = effCamY + ez * Math.tan(PITCH) + effHalfH * pyFrac * scaleZ;
  const er = effHalfH * (wide ? 0.14 : 0.11) * scaleZ;

  r.push();
  r.translate(ex, ey, ez);
  r.scale(er);
  r.material('matte');
  r.glow(0.04);
  r.mesh(m.earthNight, 0, 0, 0, PAL.earthNight);
  r.glow(0.18);
  r.mesh(m.earthDusk, 0, 0, 0, PAL.earthDusk);
  r.glow(0.28);
  r.mesh(m.earthLit, 0, 0, 0, PAL.earthOcean);
  r.glow(0.12);
  r.mesh(m.earthLand, 0, 0, 0, PAL.earthLand);
  r.glow(0.35);
  r.mesh(m.earthCloud, 0, 0, 0, PAL.earthCloud);
  r.glow(0.95);
  r.mesh(m.earthRim, 0, 0, 0, PAL.earthRim);
  r.pop();

  const pc = padCenterAt(st.sector, st.craft.time);
  const py = st.sector.padY;
  const pw = st.sector.padW;
  const env = envelopeOf(st.craft, st.sector);
  const envOk = env.vyOk && env.vxOk && env.tiltOk;
  const ringCol = envOk ? PAL.padRingOk : PAL.padRingWarn;
  const lampHalo = envOk ? PAL.padBeaconHalo : PAL.padWarnHalo;

  r.material('steel');
  r.box(pc, py - 0.24, 0, pw, 0.56, 4.6, PAL.padDeckDark, 0.04);
  r.box(pc, py + 0.04, 2.24, pw, 0.12, 0.18, PAL.padDeckTrim, 0);
  r.box(pc, py + 0.04, -2.24, pw, 0.12, 0.18, PAL.padDeckTrim, 0);

  const stripes = 6;
  const stripeW = pw / (stripes * 2);
  r.material('enamel');
  for (let s = 0; s < stripes; s++) {
    const sx = pc - pw * 0.5 + (s * 2 + 0.55) * stripeW;
    r.box(sx, py - 0.2, 2.34, stripeW * 0.9, 0.24, 0.06, PAL.padMark, 0);
  }

  r.push();
  r.translate(pc, py + 0.05, 0);
  r.scale(pw * 0.42, 1.0, 1.85);
  r.glow(0.72);
  r.material('enamel');
  r.mesh(m.padRing, 0, 0, 0, ringCol);
  r.pop();

  r.push();
  r.glow(0.32);
  r.material('enamel');
  r.box(pc - 1.15, py + 0.08, 0, 0.48, 0.08, 2.2, PAL.padMark, 0);
  r.box(pc + 1.15, py + 0.08, 0, 0.48, 0.08, 2.2, PAL.padMark, 0);
  r.box(pc, py + 0.08, 0, 2.3, 0.08, 0.46, PAL.padMark, 0);
  r.pop();

  const lampX = pw * 0.5 - 0.38;
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) {
      const mx = pc + sx * (sz < 0 ? lampX - 0.55 : lampX);
      const mz = sz * 1.88;
      const mh = sz < 0 ? 2.05 : 1.32;
      r.material('steel');
      r.cylinder(mx, py + mh * 0.5, mz, 0.16, mh, PAL.padDeckTrim);
      r.push();
      r.glow(0.95);
      r.material('enamel');
      r.sphere(mx, py + mh + 0.18, mz, 0.36, ringCol);
      r.pop();
      r.halo(mx, py + mh + 0.18, mz, 2.6, lampHalo);
    }
  }

  const bob = r.reducedMotion ? 0 : Math.sin(st.time * 4) * 0.35;
  r.push();
  r.translate(pc, py + 3.6 + bob, 0);
  r.rotateZ(Math.PI);
  r.glow(0.75);
  r.material('enamel');
  r.cone(0, 0, 0, 0.72, 1.25, ringCol);
  r.pop();

  if (st.sector.pickup && !st.craft.pickupTaken) {
    const spin = r.reducedMotion ? 0 : st.time * 1.4;
    r.push();
    r.translate(st.sector.pickup.x, st.sector.pickup.y, 0);
    r.rotateY(spin);
    r.glow(0.65);
    r.material('brass');
    r.cylinder(0, 0, 0, 0.65, 1.65, PAL.pickupCore);
    r.material('steel');
    r.cylinder(0, 0.85, 0, 0.72, 0.16, PAL.steelHi);
    r.cylinder(0, -0.85, 0, 0.72, 0.16, PAL.steelHi);
    r.pop();
    r.halo(st.sector.pickup.x, st.sector.pickup.y, 0, 3.8, PAL.pickupHalo);
  }

  const alt = terrainClearance(st.sector, st.craft.x, st.craft.y, st.craft.time);
  const groundY = st.craft.y - LEG_H - alt;
  if (alt < 28) {
    const sw = 2.6 + alt * 0.22;
    r.shadow(st.craft.x, groundY + 0.08, 0, sw * 1.8, sw * 1.1);
    r.halo(st.craft.x, groundY + 0.12, 0, sw * 1.5, PAL.spotPatch, true);
    r.push();
    r.translate(st.craft.x, groundY + alt * 0.5, 0);
    r.material('glass');
    r.cone(0, 0, 0, sw * 0.85, Math.max(0.4, alt), PAL.spotCone);
    r.pop();
  }

  if (!r.reducedMotion) {
    r.material('matte');
    for (let i = 0; i < DUST_COUNT; i++) {
      if (st.dust.life[i] <= 0) continue;
      const t = 1 - st.dust.life[i] / Math.max(0.01, st.dust.maxLife[i]);
      r.sphere(st.dust.x[i], st.dust.y[i], (i % 3 - 1) * 0.4, 0.35 + t * 0.85, PAL.dustCol);
    }
  }

  const damaged = st.phase === 'crash';
  const crashT = Math.min(1, st.crashAge / 0.65);
  const leanSign = st.craft.theta >= 0 ? 1 : -1;
  const renderTheta = damaged ? st.craft.theta + leanSign * (0.28 * crashT + 0.08) : st.craft.theta;
  const dropY = damaged ? -0.38 * crashT : 0;

  if (damaged) {
    r.material('matte');
    for (let i = 0; i < 5; i++) {
      r.sphere(st.craft.x + (i - 2) * 1.2, groundY + 0.35 + (i % 2) * 0.25, (i % 3 - 1) * 0.55, 0.68 + (i % 2) * 0.28, PAL.dustCol);
    }
    for (let i = 0; i < DEBRIS.length; i++) {
      const p = DEBRIS[i];
      r.push();
      const bounce = Math.sin(crashT * Math.PI) * 1.25;
      r.translate(st.craft.x + p.vx * (0.25 + crashT * 0.9), groundY + 0.16 + bounce, p.vz);
      r.rotateZ(r.reducedMotion ? p.spin * 0.3 : p.spin * crashT);
      r.rotateY(p.spin * 0.5);
      r.material(p.foil ? 'brass' : 'steel');
      r.box(0, 0, 0, p.w, p.h, p.d, p.foil ? PAL.foilHi : PAL.steel, 0);
      r.pop();
    }
  }

  const footY = -LEG_H + st.strutCompress;
  r.push();
  r.translate(st.craft.x, st.craft.y + dropY, 0);
  r.rotateZ(renderTheta);

  r.material('brass', 1.2);
  r.mesh(m.body, 0, 0, 0, PAL.foil);
  r.box(0, 0, 1.38, 1.35, 0.9, 0.12, PAL.foilHi, 0);
  r.box(0, 0, -1.38, 1.35, 0.9, 0.12, PAL.foilLo, 0);

  r.material('steel');
  r.sphere(0, 0.35, 0, 0.92, PAL.steel);
  r.material('brass');
  r.cylinder(0, 0.65, 0, 0.98, 0.14, PAL.foilLo);

  r.material('steel');
  r.mesh(m.bell, 0, 0, 0, PAL.steelLo);

  r.material('enamel');
  r.box(0, 1.28, 0, 1.56, 1.18, 1.44, PAL.cabin, 0);
  r.box(0, 1.92, 0, 1.22, 0.18, 1.14, PAL.cabinLo, 0);
  r.material('glass');
  r.box(-0.36, 1.4, 0.74, 0.42, 0.34, 0.08, PAL.visor, 0);
  r.box(0.36, 1.4, 0.74, 0.42, 0.34, 0.08, PAL.visor, 0);
  r.material('steel');
  r.sphere(-0.98, 1.28, 0, 0.16, PAL.steelLo);
  r.sphere(0.98, 1.28, 0, 0.16, PAL.steelLo);

  r.cylinder(0.46, 2.28, 0.12, 0.06, 0.95, PAL.steelHi);
  r.push();
  r.translate(0.54, 2.74, 0.12);
  r.rotateZ(-0.55);
  r.material('brass');
  r.mesh(m.dish, 0, 0, 0, PAL.foilHi);
  r.pop();

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const sx = Math.cos(a);
    const sz = Math.sin(a);
    const fx = sx * FOOT_SPAN;
    const fz = sz * FOOT_SPAN * 0.85;
    if (damaged && i === (leanSign > 0 ? 0 : 1)) {
      const kx = sx * 1.48;
      const ky = -1.05;
      const kz = sz * 1.28;
      const bfx = sx * (FOOT_SPAN + 0.78);
      const bfy = footY + 0.72;
      const bfz = fz + sz * 0.25;
      r.push();
      r.translate((sx * 0.95 + kx) * 0.5, (-0.28 + ky) * 0.5, (sz * 0.95 + kz) * 0.5);
      r.rotateY(-a);
      r.rotateZ(0.68);
      r.material('steel');
      r.cylinder(0, 0, 0, 0.095, Math.hypot(1.48 - 0.95, ky + 0.28), PAL.steel);
      r.pop();
      r.push();
      r.translate((kx + bfx) * 0.5, (ky + bfy) * 0.5, (kz + bfz) * 0.5);
      r.rotateY(-a);
      r.rotateZ(-0.42);
      r.material('steel');
      r.cylinder(0, 0, 0, 0.095, Math.hypot(bfx - kx, bfy - ky), PAL.steel);
      r.pop();
      r.push();
      r.translate(bfx, bfy, bfz);
      r.rotateZ(leanSign * 0.72);
      r.material('brass');
      r.cylinder(0, 0, 0, 0.36, 0.12, PAL.foilHi);
      r.pop();
    } else {
      r.push();
      r.translate((sx * 0.95 + fx) * 0.5, (-0.28 + footY) * 0.5, (sz * 0.95 + fz) * 0.5);
      r.rotateY(-a);
      r.rotateZ(0.32);
      r.material('steel');
      r.cylinder(0, 0, 0, 0.095, Math.hypot(FOOT_SPAN - 0.95, footY + 0.28), PAL.steel);
      r.pop();
      r.material('brass');
      r.cylinder(fx, footY, fz, 0.36, 0.12, PAL.foilHi);
    }
  }

  r.material('steel');
  r.box(0.42, 0.05, 1.48, 0.06, 1.25, 0.06, PAL.steelHi, 0);
  r.box(0.76, 0.05, 1.48, 0.06, 1.25, 0.06, PAL.steelHi, 0);
  for (let rung = 0; rung < 4; rung++) {
    r.box(0.59, -0.45 + rung * 0.32, 1.48, 0.34, 0.05, 0.06, PAL.steelHi, 0);
  }

  if (st.thrust > 0 && st.craft.fuel > 0 && !damaged) {
    const flicker = r.reducedMotion ? 1 : 0.88 + Math.sin(st.time * 48) * 0.14;
    const pScaleY = (0.9 + st.thrust * 0.95) * flicker;
    r.push();
    r.translate(0, -1.28, 0);
    r.scale(1.0 + st.thrust * 0.35, pScaleY, 1.0 + st.thrust * 0.35);
    r.glow(1.0);
    r.material('glass');
    r.mesh(m.plume, 0, 0, 0, PAL.plumeOuter);
    r.scale(0.55, 0.65, 0.55);
    r.mesh(m.plume, 0, 0, 0, PAL.plumeCore);
    r.pop();
    r.halo(0, -2.0, 0, 5.2 + st.thrust * 2.5, PAL.plumeHalo);
  }

  r.pop();
}
