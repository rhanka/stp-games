import { contrast, hex } from '../../gl/color';
import { drawButton, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { CONTROL_IDS, type ControlId, type Layout } from './layout';
import {
  type CraftState,
  envelopeOf,
  FOOT_SPAN,
  LEG_H,
  LIVES_MAX,
  padCenterAt,
  SECTOR_COUNT,
  type Sector,
  terrainClearance,
  type TerrainPoint,
  WORLD_W,
} from './rules';
import { texts } from './texts';

export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const DUST_COUNT = 18;
const WIDE_ZOOM = 11.0 / 15.5;

export interface DustPool {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly life: Float32Array;
  readonly maxLife: Float32Array;
  cursor: number;
}

export function createDustPool(): DustPool {
  return {
    x: new Float32Array(DUST_COUNT),
    y: new Float32Array(DUST_COUNT),
    vx: new Float32Array(DUST_COUNT),
    vy: new Float32Array(DUST_COUNT),
    life: new Float32Array(DUST_COUNT),
    maxLife: new Float32Array(DUST_COUNT),
    cursor: 0,
  };
}

export function clearDust(pool: DustPool): void {
  pool.life.fill(0);
  pool.cursor = 0;
}

export function spawnDust(pool: DustPool, x: number, y: number, vx: number, vy: number, maxLife: number): void {
  const i = pool.cursor;
  pool.x[i] = x;
  pool.y[i] = y;
  pool.vx[i] = vx;
  pool.vy[i] = vy;
  pool.life[i] = maxLife;
  pool.maxLife[i] = maxLife;
  pool.cursor = (i + 1) % DUST_COUNT;
}

export function stepDust(pool: DustPool, dt: number): void {
  for (let i = 0; i < DUST_COUNT; i++) {
    if (pool.life[i] <= 0) continue;
    pool.life[i] -= dt;
    pool.x[i] += pool.vx[i] * dt;
    pool.y[i] += pool.vy[i] * dt;
    pool.vy[i] -= 0.9 * dt;
  }
}

export interface CameraState {
  camX: number;
  camY: number;
  halfH: number;
}

export interface DrawState {
  sector: Sector;
  sectorIndex: number;
  lives: number;
  score: number;
  craft: CraftState;
  thrust: number;
  turn: -1 | 0 | 1;
  phase: 'play' | 'pause' | 'crash' | 'won' | 'lost';
  crashAge: number;
  strutCompress: number;
  heldLeft: boolean;
  heldRight: boolean;
  heldThrust: boolean;
  camera: CameraState;
  dust: DustPool;
  time: number;
}

export const PAL = {
  skyTopDay: hex(0x16243a),
  skyBotDay: hex(0x2d4361),
  farRidgeDay: hex(0x728298),
  midRidgeDay: hex(0x4d5b6e),
  rockTopDay: hex(0x9aa6b6),
  rockStrata1Day: hex(0x3b4656),
  rockStrata2Day: hex(0x2c3543),
  rockStrata3Day: hex(0x1f2631),
  rockShadowDay: hex(0x1c232f),
  craterRimDay: hex(0x8895a7),
  craterBowlDay: hex(0x343e4d),
  skyTopNight: hex(0x050811),
  skyBotNight: hex(0x111a2c),
  farRidgeNight: hex(0x3f4c62),
  midRidgeNight: hex(0x293345),
  rockTopNight: hex(0x717d92),
  rockStrata1Night: hex(0x212936),
  rockStrata2Night: hex(0x171d27),
  rockStrata3Night: hex(0x10141c),
  rockShadowNight: hex(0x0c1017),
  craterRimNight: hex(0x5d697e),
  craterBowlNight: hex(0x181f2b),
  starSolid: hex(0xf2f7ff),
  starBright: [0.95, 0.97, 1.0, 0.9] as Color,
  starDim: [0.76, 0.84, 0.98, 0.55] as Color,
  earthNight: hex(0x091322),
  earthDusk: hex(0x144b82),
  earthOcean: hex(0x2174bc),
  earthLand: hex(0x558a62),
  earthCloud: [0.93, 0.97, 1.0, 0.56] as Color,
  earthRim: [0.38, 0.74, 1.0, 0.34] as Color,
  earthHalo: [0.34, 0.68, 1.0, 0.24] as Color,
  foilHi: hex(0xf0c960),
  foil: hex(0xd19b30),
  foilLo: hex(0x8e6416),
  steelHi: hex(0xe2eaf2),
  steel: hex(0x9eaab8),
  steelLo: hex(0x4f5a68),
  cabin: hex(0xc7d0da),
  cabinLo: hex(0x7f8b99),
  visor: hex(0x142235),
  plumeCore: [1.0, 0.96, 0.82, 0.96] as Color,
  plumeOuter: [1.0, 0.68, 0.24, 0.72] as Color,
  plumeHalo: [1.0, 0.72, 0.28, 0.42] as Color,
  spotCone: [0.92, 0.96, 1.0, 0.14] as Color,
  spotPatch: [0.94, 0.97, 1.0, 0.26] as Color,
  dustCol: [0.72, 0.75, 0.8, 0.48] as Color,
  padDeckDark: hex(0x252f3d),
  padDeckTrim: hex(0xc9d4e2),
  padMark: hex(0xf4f8fc),
  padRingOk: hex(0xe8fbff),
  padRingWarn: hex(0xffcc54),
  padBeaconHalo: [0.82, 0.95, 1.0, 0.42] as Color,
  padWarnHalo: [1.0, 0.80, 0.32, 0.38] as Color,
  pickupCore: hex(0x4fd2a2),
  pickupHalo: [0.31, 0.82, 0.63, 0.38] as Color,
  panelDay: hex(0xf5efe0),
  panelEdgeDay: hex(0x7d6235),
  panelInkDay: hex(0x1a1e26),
  panelSubDay: hex(0x3a4250),
  panelNight: hex(0x131b29),
  panelEdgeNight: hex(0x63799b),
  panelInkNight: hex(0xf2f6fc),
  panelSubNight: hex(0xb8c7dc),
  okDay: hex(0x155d47),
  okNight: hex(0x65e4c2),
  badDay: hex(0x9e2a1e),
  badNight: hex(0xff8e7a),
  fuelBgDay: hex(0xd7ccb5),
  fuelBgNight: hex(0x283449),
  fuelFillDay: hex(0x9c6509),
  fuelFillNight: hex(0xf2be54),
  arrowBgDay: hex(0xf5efe0),
  arrowBgNight: hex(0x131b29),
  windCol: [0.68, 0.82, 0.96, 0.42] as Color,
};

interface Star {
  readonly u: number;
  readonly v: number;
  readonly size: number;
  readonly bright: boolean;
}

const STARS: readonly Star[] = Array.from({ length: 44 }, (_, i) => {
  const a = ((i * 73 + 19) % 97) / 97;
  const b = ((i * 41 + 11) % 89) / 89;
  return { u: a, v: b * 0.62, size: i % 5 === 0 ? 1.7 : 1.0, bright: i % 3 === 0 };
});

const optR4 = { radius: 4 };
const optR6 = { radius: 6 };
const optR8 = { radius: 8 };
const optR8S = { radius: 8, stroke: 1.8 };
const optR6S = { radius: 6, stroke: 1.5 };
const optS1 = { stroke: 1 };
const optS15 = { stroke: 1.5 };
const optHalo = { halo: true as const };
const optCenter = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'label' as const };
const optRight = { align: 'right' as const, baseline: 'middle' as const, weight: 'label' as const };

const quadPoly = [0, 0, 0, 0, 0, 0, 0, 0];
const triPoly = [0, 0, 0, 0, 0, 0];
const hexPoly = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const ellipsePoly = new Array<number>(24).fill(0);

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

const farRidgePts: readonly TerrainPoint[] = Array.from({ length: 96 }, (_, i) => {
  const x = -80 + (i / 95) * (WORLD_W + 160);
  const base = 46 + Math.sin(x * 0.055 + 0.6) * 7.2 + Math.cos(x * 0.11 - 0.9) * 3.8 + Math.sin(x * 0.23 + 1.4) * 1.4;
  return {
    x,
    y: base - craterDip(x, 12, 11, 3.2) - craterDip(x, 48, 14, 4.0) - craterDip(x, 96, 12, 3.6) - craterDip(x, -26, 13, 3.4) - craterDip(x, 142, 13, 3.5),
  };
});

const midRidgePts: readonly TerrainPoint[] = Array.from({ length: 96 }, (_, i) => {
  const x = -80 + (i / 95) * (WORLD_W + 160);
  const base = 32 + Math.sin(x * 0.072 + 2.3) * 5.8 + Math.cos(x * 0.145 + 0.4) * 3.2 + Math.sin(x * 0.29 - 0.5) * 1.3;
  return {
    x,
    y: base - craterDip(x, -14, 9, 2.8) - craterDip(x, 28, 10, 3.0) - craterDip(x, 72, 11, 3.4) - craterDip(x, 110, 9, 2.6) - craterDip(x, 152, 10, 2.8),
  };
});

interface EarthPatch2D {
  readonly cx: number;
  readonly cy: number;
  readonly pts: readonly number[];
}

function makeEarthPatch(cx: number, cy: number, rx: number, ry: number, seed: number, segs = 14): EarthPatch2D {
  const pts: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const f = 1 + 0.22 * Math.sin(a * 2 + seed) + 0.16 * Math.cos(a * 3 - seed * 1.3);
    let px = cx + Math.cos(a) * rx * f;
    let py = cy + Math.sin(a) * ry * f;
    const len = Math.hypot(px, py);
    if (len > 0.94) {
      px = (px / len) * 0.94;
      py = (py / len) * 0.94;
    }
    pts.push(px, py);
  }
  return { cx, cy, pts };
}

const EARTH_LIT_SEGS = 28;
const EARTH_LIT_POLY: readonly number[] = (() => {
  const out: number[] = [];
  const startA = Math.PI * 0.68;
  const endA = Math.PI * 1.68;
  for (let i = 0; i <= EARTH_LIT_SEGS; i++) {
    const a = startA + (i / EARTH_LIT_SEGS) * (endA - startA);
    out.push(Math.cos(a), Math.sin(a));
  }
  return out;
})();

const EARTH_LAND_2D: readonly EarthPatch2D[] = [
  makeEarthPatch(-0.28, -0.26, 0.28, 0.2, 1.3),
  makeEarthPatch(-0.34, 0.22, 0.2, 0.24, 2.7),
  makeEarthPatch(0.16, -0.18, 0.18, 0.14, 4.1),
  makeEarthPatch(-0.08, 0.42, 0.11, 0.08, 5.5),
];

const EARTH_CLOUDS_2D: readonly (readonly number[])[] = [
  [-0.78, -0.06, -0.42, -0.14, -0.04, -0.1, 0.34, -0.02],
  [-0.68, -0.42, -0.34, -0.5, 0.06, -0.44, 0.4, -0.32],
  [-0.62, 0.28, -0.26, 0.22, 0.1, 0.3, 0.42, 0.36],
  [-0.24, -0.68, 0.04, -0.72, 0.34, -0.64, 0.56, -0.52],
];

const earthScratch = new Array<number>((EARTH_LIT_SEGS + 1) * 2).fill(0);

const DEBRIS_2D = [
  { vx: -2.8, w: 0.72, h: 0.18, spin: 2.0, foil: true },
  { vx: 2.6, w: 0.58, h: 0.16, spin: -1.8, foil: true },
  { vx: 1.7, w: 0.82, h: 0.12, spin: 2.9, foil: false },
  { vx: -1.6, w: 0.6, h: 0.12, spin: -2.5, foil: false },
  { vx: 3.4, w: 0.46, h: 0.16, spin: 1.4, foil: true },
] as const;

interface CachedCrater {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
}

interface CachedRock {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly tilt: number;
}

interface CachedTerrain2D {
  key: string;
  pts: TerrainPoint[];
  craters: CachedCrater[];
  rocks: CachedRock[];
}

const terrainCache: CachedTerrain2D = { key: '', pts: [], craters: [], rocks: [] };

function ensureTerrain2D(sector: Sector): CachedTerrain2D {
  const key = `${sector.seed}:${sector.index}`;
  if (terrainCache.key === key) return terrainCache;
  terrainCache.key = key;
  const pts = terrainCache.pts;
  pts.length = 0;

  const first = sector.points[0];
  for (let i = 10; i >= 1; i--) {
    pts.push({ x: -i * 8, y: first.y + Math.sin(i * 0.45) * 2.4 + i * 0.35 });
  }
  for (let i = 0; i < sector.points.length; i++) pts.push(sector.points[i]);
  const last = sector.points[sector.points.length - 1];
  for (let i = 1; i <= 10; i++) {
    pts.push({ x: WORLD_W + i * 8, y: last.y + Math.sin(i * 0.42 + 0.8) * 2.4 + i * 0.35 });
  }

  const trenchHalf = sector.padMoveAmp > 0 ? sector.padMoveAmp + sector.padW * 0.5 + 2.4 : sector.padW * 0.5 + 1.8;
  const padX0 = sector.padBaseX - trenchHalf;
  const padX1 = sector.padBaseX + trenchHalf;

  const yAt = (x: number): number => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (x <= b.x) {
        const span = b.x - a.x;
        return span <= 1e-5 ? a.y : a.y + ((b.y - a.y) * (x - a.x)) / span;
      }
    }
    return pts[pts.length - 1].y;
  };

  terrainCache.craters.length = 0;
  terrainCache.rocks.length = 0;
  let h = (sector.seed ^ Math.imul(sector.index + 3, 0x9e3779b1)) >>> 0;
  const nextRnd = () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 0x100000000;
  };

  for (let i = 0; i < 16; i++) {
    const x = -12 + nextRnd() * (WORLD_W + 24);
    if (x > padX0 && x < padX1) continue;
    terrainCache.craters.push({ x, y: yAt(x), rx: 1.4 + nextRnd() * 1.9 });
  }
  for (let i = 0; i < 20; i++) {
    const x = -16 + nextRnd() * (WORLD_W + 32);
    if (x > padX0 && x < padX1) continue;
    terrainCache.rocks.push({
      x,
      y: yAt(x),
      rx: 0.65 + nextRnd() * 1.05,
      ry: 0.45 + nextRnd() * 0.72,
      tilt: (nextRnd() - 0.5) * 0.35,
    });
  }
  return terrainCache;
}

export function effHalfHOf(layout: Layout, cam: CameraState): number {
  return layout.wide ? cam.halfH * WIDE_ZOOM : cam.halfH;
}

export function effScaleOf(layout: Layout, cam: CameraState): number {
  return layout.height / (effHalfHOf(layout, cam) * 2);
}

export function effCamYOf(layout: Layout, cam: CameraState, scale: number): number {
  const playMid = layout.playArea.y + layout.playArea.height * 0.5;
  return cam.camY - (layout.height * 0.5 - playMid) / scale;
}

export function worldToScreenX(wx: number, cam: CameraState, scale: number, viewW: number): number {
  return viewW * 0.5 + (wx - cam.camX) * scale;
}

export function worldToScreenY(wy: number, camY: number, scale: number, viewH: number): number {
  return viewH * 0.5 - (wy - camY) * scale;
}

function drawEarth2D(r: Renderer, ex: number, ey: number, er: number) {
  r.circle(ex, ey, er * 1.38, PAL.earthHalo, optHalo);
  r.circle(ex - er * 0.05, ey - er * 0.04, er * 1.11, PAL.earthRim);
  r.circle(ex, ey, er, PAL.earthNight);

  for (let i = 0; i <= EARTH_LIT_SEGS; i++) {
    earthScratch[i * 2] = ex + EARTH_LIT_POLY[i * 2] * er;
    earthScratch[i * 2 + 1] = ey + EARTH_LIT_POLY[i * 2 + 1] * er;
  }
  r.poly(earthScratch, PAL.earthDusk);

  const lOff = er * 0.06;
  for (let i = 0; i <= EARTH_LIT_SEGS; i++) {
    earthScratch[i * 2] = ex - lOff + EARTH_LIT_POLY[i * 2] * (er * 0.94);
    earthScratch[i * 2 + 1] = ey - lOff + EARTH_LIT_POLY[i * 2 + 1] * (er * 0.94);
  }
  r.poly(earthScratch, PAL.earthOcean);

  for (let p = 0; p < EARTH_LAND_2D.length; p++) {
    const patch = EARTH_LAND_2D[p];
    const cx = ex + patch.cx * er;
    const cy = ey + patch.cy * er;
    const n = patch.pts.length;
    for (let i = 0; i < n; i += 2) {
      const ni = (i + 2) % n;
      triPoly[0] = cx;
      triPoly[1] = cy;
      triPoly[2] = ex + patch.pts[i] * er;
      triPoly[3] = ey + patch.pts[i + 1] * er;
      triPoly[4] = ex + patch.pts[ni] * er;
      triPoly[5] = ey + patch.pts[ni + 1] * er;
      r.poly(triPoly, PAL.earthLand);
    }
  }

  const cw = Math.max(1.2, er * 0.075);
  for (let c = 0; c < EARTH_CLOUDS_2D.length; c++) {
    const cl = EARTH_CLOUDS_2D[c];
    for (let i = 0; i < cl.length - 2; i += 2) {
      r.line(
        ex + cl[i] * er,
        ey + cl[i + 1] * er,
        ex + cl[i + 2] * er,
        ey + cl[i + 3] * er,
        cw * (i === 2 ? 1.15 : 0.72),
        PAL.earthCloud,
      );
    }
  }
}

function drawHillBand2D(
  r: Renderer,
  pts: readonly TerrainPoint[],
  cam: CameraState,
  camY: number,
  scale: number,
  viewW: number,
  viewH: number,
  parallax: number,
  col: Color,
) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const x0 = viewW * 0.5 + (a.x - cam.camX * parallax - WORLD_W * 0.5 * (1 - parallax)) * scale;
    const x1 = viewW * 0.5 + (b.x - cam.camX * parallax - WORLD_W * 0.5 * (1 - parallax)) * scale;
    if (x1 < -12 || x0 > viewW + 12) continue;
    const y0 = worldToScreenY(a.y, camY, scale, viewH);
    const y1 = worldToScreenY(b.y, camY, scale, viewH);
    quadPoly[0] = x0 - 0.8;
    quadPoly[1] = y0;
    quadPoly[2] = x1 + 0.8;
    quadPoly[3] = y1;
    quadPoly[4] = x1 + 0.8;
    quadPoly[5] = viewH + 4;
    quadPoly[6] = x0 - 0.8;
    quadPoly[7] = viewH + 4;
    r.poly(quadPoly, col);
  }
}

function drawEllipse(r: Renderer, cx: number, cy: number, rx: number, ry: number, col: Color) {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ellipsePoly[i * 2] = cx + Math.cos(a) * rx;
    ellipsePoly[i * 2 + 1] = cy + Math.sin(a) * ry;
  }
  r.poly(ellipsePoly, col);
}

function drawNearTerrain2D(
  r: Renderer,
  sector: Sector,
  cam: CameraState,
  camY: number,
  scale: number,
  viewW: number,
  viewH: number,
  dark: boolean,
) {
  const cached = ensureTerrain2D(sector);
  const pts = cached.pts;
  const topCol = dark ? PAL.rockTopNight : PAL.rockTopDay;
  const s1Col = dark ? PAL.rockStrata1Night : PAL.rockStrata1Day;
  const s2Col = dark ? PAL.rockStrata2Night : PAL.rockStrata2Day;
  const s3Col = dark ? PAL.rockStrata3Night : PAL.rockStrata3Day;
  const rimCol = dark ? PAL.craterRimNight : PAL.craterRimDay;
  const bowlCol = dark ? PAL.craterBowlNight : PAL.craterBowlDay;
  const shadowCol = dark ? PAL.rockShadowNight : PAL.rockShadowDay;
  const rimW = Math.max(4, scale * 0.62);

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const x0 = worldToScreenX(a.x, cam, scale, viewW);
    const x1 = worldToScreenX(b.x, cam, scale, viewW);
    if (x1 < -16 || x0 > viewW + 16) continue;
    const y0 = worldToScreenY(a.y, camY, scale, viewH);
    const y1 = worldToScreenY(b.y, camY, scale, viewH);
    const d1a = (2.8 + Math.sin(a.x * 0.11 + 0.5) * 1.4) * scale;
    const d1b = (2.8 + Math.sin(b.x * 0.11 + 0.5) * 1.4) * scale;
    const d2a = (8.6 + Math.sin(a.x * 0.08 + 2.1) * 2.2) * scale;
    const d2b = (8.6 + Math.sin(b.x * 0.08 + 2.1) * 2.2) * scale;

    quadPoly[0] = x0 - 0.8;
    quadPoly[1] = y0 + rimW * 0.4;
    quadPoly[2] = x1 + 0.8;
    quadPoly[3] = y1 + rimW * 0.4;
    quadPoly[4] = x1 + 0.8;
    quadPoly[5] = viewH + 4;
    quadPoly[6] = x0 - 0.8;
    quadPoly[7] = viewH + 4;
    r.poly(quadPoly, s3Col);

    quadPoly[4] = x1 + 0.8;
    quadPoly[5] = y1 + d2b;
    quadPoly[6] = x0 - 0.8;
    quadPoly[7] = y0 + d2a;
    r.poly(quadPoly, s2Col);

    quadPoly[4] = x1 + 0.8;
    quadPoly[5] = y1 + d1b;
    quadPoly[6] = x0 - 0.8;
    quadPoly[7] = y0 + d1a;
    r.poly(quadPoly, s1Col);

    r.line(x0, y0 + rimW * 0.35, x1, y1 + rimW * 0.35, rimW, topCol);
  }

  for (let i = 0; i < cached.craters.length; i++) {
    const c = cached.craters[i];
    const cx = worldToScreenX(c.x, cam, scale, viewW);
    if (cx < -40 || cx > viewW + 40) continue;
    const cy = worldToScreenY(c.y, camY, scale, viewH) + rimW * 0.55;
    const rx = c.rx * scale;
    drawEllipse(r, cx, cy, rx, Math.max(2.5, rx * 0.28), rimCol);
    drawEllipse(r, cx, cy + 1, rx * 0.72, Math.max(1.8, rx * 0.19), bowlCol);
  }

  for (let i = 0; i < cached.rocks.length; i++) {
    const rk = cached.rocks[i];
    const rx = worldToScreenX(rk.x, cam, scale, viewW);
    if (rx < -40 || rx > viewW + 40) continue;
    const ry = worldToScreenY(rk.y, camY, scale, viewH);
    const rw = rk.rx * scale;
    const rh = rk.ry * scale;
    drawEllipse(r, rx + rw * 0.72, ry + 1.5, rw * 1.1, Math.max(2.5, rh * 0.28), shadowCol);
    hexPoly[0] = rx - rw;
    hexPoly[1] = ry + 1.5;
    hexPoly[2] = rx - rw * 0.65;
    hexPoly[3] = ry - rh * 0.75;
    hexPoly[4] = rx - rw * 0.08 + rk.tilt * rw;
    hexPoly[5] = ry - rh;
    hexPoly[6] = rx + rw * 0.55;
    hexPoly[7] = ry - rh * 0.65;
    hexPoly[8] = rx + rw;
    hexPoly[9] = ry + 1.5;
    hexPoly[10] = rx;
    hexPoly[11] = ry + 2.5;
    r.poly(hexPoly, s1Col);
    r.line(hexPoly[2], hexPoly[3], hexPoly[4], hexPoly[5], Math.max(1.4, scale * 0.16), topCol);
  }
}

export function drawMoon2D(r: Renderer, layout: Layout, st: DrawState): void {
  const dark = r.theme.dark;
  const W = layout.width;
  const H = layout.height;
  const cam = st.camera;
  const scale = effScaleOf(layout, cam);
  const camY = effCamYOf(layout, cam, scale);

  r.clear(dark ? PAL.skyTopNight : PAL.skyTopDay);
  r.rect(0, H * 0.36, W, H * 0.64, dark ? PAL.skyBotNight : PAL.skyBotDay);

  for (let i = 0; i < STARS.length; i++) {
    const s = STARS[i];
    r.circle(s.u * W, s.v * H, s.size, s.bright ? PAL.starBright : PAL.starDim);
  }

  const ex = W * (layout.wide ? 0.82 : 0.78) - (cam.camX - WORLD_W * 0.5) * 0.08;
  const ey = H * (layout.wide ? 0.22 : 0.26);
  const er = Math.min(layout.wide ? 30 : 28, H * (layout.wide ? 0.075 : 0.056));
  drawEarth2D(r, ex, ey, er);

  drawHillBand2D(r, farRidgePts, cam, camY, scale, W, H, 0.3, dark ? PAL.farRidgeNight : PAL.farRidgeDay);
  drawHillBand2D(r, midRidgePts, cam, camY, scale, W, H, 0.58, dark ? PAL.midRidgeNight : PAL.midRidgeDay);
  drawNearTerrain2D(r, st.sector, cam, camY, scale, W, H, dark);

  const pc = padCenterAt(st.sector, st.craft.time);
  const px0 = worldToScreenX(pc - st.sector.padW * 0.5, cam, scale, W);
  const px1 = worldToScreenX(pc + st.sector.padW * 0.5, cam, scale, W);
  const py = worldToScreenY(st.sector.padY, camY, scale, H);
  const pw = px1 - px0;
  const deckH = Math.max(8, scale * 0.68);
  const env = envelopeOf(st.craft, st.sector);
  const allOk = env.vyOk && env.vxOk && env.tiltOk;
  const ringCol = allOk ? PAL.padRingOk : PAL.padRingWarn;
  const lampHalo = allOk ? PAL.padBeaconHalo : PAL.padWarnHalo;

  if (st.sector.padMoveAmp > 0) {
    const r0 = worldToScreenX(st.sector.padBaseX - st.sector.padMoveAmp - st.sector.padW * 0.5, cam, scale, W);
    const r1 = worldToScreenX(st.sector.padBaseX + st.sector.padMoveAmp + st.sector.padW * 0.5, cam, scale, W);
    r.rect(r0, py + deckH, r1 - r0, Math.max(4, scale * 0.42), PAL.steelLo);
  }
  r.rect(px0, py, pw, deckH, PAL.padDeckDark, optR4);
  const stripeCount = 6;
  const stripeW = pw / (stripeCount * 2);
  for (let s = 0; s < stripeCount; s++) {
    r.rect(px0 + s * stripeW * 2 + 2, py + deckH * 0.48, stripeW * 0.9, deckH * 0.36, PAL.padMark);
  }
  r.rect(px0 - 1, py - 2, pw + 2, Math.max(3, deckH * 0.36), ringCol, optR4);
  const pmx = (px0 + px1) * 0.5;
  r.rect(pmx - Math.max(10, pw * 0.14), py + 2, Math.max(20, pw * 0.28), Math.max(3, deckH * 0.24), PAL.padMark);

  const mastHs = [1.8, 1.25, 1.25, 1.8];
  const mastFracs = [0.02, 0.26, 0.74, 0.98];
  for (let i = 0; i < 4; i++) {
    const mx = px0 + pw * mastFracs[i];
    const mh = Math.max(9, scale * mastHs[i]);
    r.line(mx, py, mx, py - mh, Math.max(2, scale * 0.18), PAL.padDeckTrim);
    r.circle(mx, py - mh, Math.max(7, scale * 0.95), lampHalo, optHalo);
    r.circle(mx, py - mh, Math.max(2.6, scale * 0.3), ringCol);
  }

  const bob = r.reducedMotion ? 0 : Math.sin(st.time * 4) * 2.5;
  const triY = py - Math.max(14, scale * 2.2) - 6 + bob;
  triPoly[0] = pmx - 7;
  triPoly[1] = triY - 9;
  triPoly[2] = pmx + 7;
  triPoly[3] = triY - 9;
  triPoly[4] = pmx;
  triPoly[5] = triY;
  r.poly(triPoly, PAL.padDeckDark);
  triPoly[0] = pmx - 5;
  triPoly[1] = triY - 8;
  triPoly[2] = pmx + 5;
  triPoly[3] = triY - 8;
  triPoly[4] = pmx;
  triPoly[5] = triY - 2;
  r.poly(triPoly, ringCol);

  if (st.sector.pickup && !st.craft.pickupTaken) {
    const fx = worldToScreenX(st.sector.pickup.x, cam, scale, W);
    const fy = worldToScreenY(st.sector.pickup.y, camY, scale, H);
    const fr = Math.max(5, scale * 0.9);
    r.circle(fx, fy, fr * 2.2, PAL.pickupHalo, optHalo);
    r.rect(fx - fr * 0.65, fy - fr, fr * 1.3, fr * 2, PAL.pickupCore, optR4);
    r.rect(fx - fr * 0.65, fy - fr * 0.2, fr * 1.3, fr * 0.4, PAL.steelHi);
  }

  if (st.sector.windAmp > 0 && !r.reducedMotion) {
    const dir = Math.sin(st.sector.windFreq * st.craft.time + st.sector.windPhase);
    const wLen = Math.max(10, Math.abs(dir) * 26);
    for (let i = 0; i < 6; i++) {
      const wx = (((i * 68 + st.time * dir * 48) % (W + 40)) + (W + 40)) % (W + 40) - 20;
      const wy = H * (0.14 + (i % 4) * 0.14);
      r.line(wx, wy, wx + (dir >= 0 ? wLen : -wLen), wy, 1.4, PAL.windCol);
    }
  }

  if (!r.reducedMotion) {
    for (let i = 0; i < DUST_COUNT; i++) {
      if (st.dust.life[i] <= 0) continue;
      const dx = worldToScreenX(st.dust.x[i], cam, scale, W);
      const dy = worldToScreenY(st.dust.y[i], camY, scale, H);
      const t = 1 - st.dust.life[i] / Math.max(0.01, st.dust.maxLife[i]);
      const dr = Math.max(2, (0.35 + t * 0.9) * scale);
      r.circle(dx, dy, dr, PAL.dustCol);
    }
  }

  const damaged = st.phase === 'crash';
  const crashT = Math.min(1, st.crashAge / 0.65);
  const leanSign = st.craft.theta >= 0 ? 1 : -1;
  const renderTheta = damaged ? st.craft.theta + leanSign * (0.28 * crashT + 0.08) : st.craft.theta;
  const dropY = damaged ? -0.38 * crashT : 0;

  const cx = worldToScreenX(st.craft.x, cam, scale, W);
  const cy = worldToScreenY(st.craft.y + dropY, camY, scale, H);
  const alt = terrainClearance(st.sector, st.craft.x, st.craft.y, st.craft.time);
  const gy = worldToScreenY(st.craft.y - LEG_H - alt, camY, scale, H);
  if (alt < 26) {
    const sw = Math.max(8, (2.2 + alt * 0.28) * scale);
    triPoly[0] = cx;
    triPoly[1] = cy + scale * 0.6;
    triPoly[2] = cx - sw;
    triPoly[3] = gy;
    triPoly[4] = cx + sw;
    triPoly[5] = gy;
    r.poly(triPoly, PAL.spotCone);
    r.circle(cx, gy, sw * 0.75, PAL.spotPatch, optHalo);
  }

  if (damaged) {
    for (let i = 0; i < 4; i++) {
      const dx = cx + (i - 1.5) * scale * 1.15;
      r.circle(dx, gy - scale * 0.2, Math.max(4, scale * (0.65 + (i % 2) * 0.25)), PAL.dustCol);
    }
    for (let i = 0; i < DEBRIS_2D.length; i++) {
      const p = DEBRIS_2D[i];
      const ddx = cx + p.vx * (0.25 + crashT * 0.9) * scale;
      const bounce = Math.sin(crashT * Math.PI) * 1.25 * scale;
      const ddy = gy - p.h * 0.5 * scale - bounce;
      r.rect(ddx - p.w * 0.5 * scale, ddy - p.h * 0.5 * scale, p.w * scale, p.h * scale, p.foil ? PAL.foilHi : PAL.steel, {
        rotation: r.reducedMotion ? p.spin * 0.3 : p.spin * crashT,
      });
    }
  }

  const sinT = Math.sin(renderTheta);
  const cosT = Math.cos(renderTheta);
  const lx = (x: number, y: number) => cx + (x * cosT - y * sinT) * scale;
  const ly = (x: number, y: number) => cy - (x * sinT + y * cosT) * scale;

  if (st.thrust > 0 && st.craft.fuel > 0 && !damaged) {
    const flicker = r.reducedMotion ? 1 : 0.88 + Math.sin(st.time * 48) * 0.14;
    const pLen = (2.6 + st.thrust * 2.4) * flicker;
    r.circle(lx(0, -1.8), ly(0, -1.8), Math.max(10, scale * 2.6), PAL.plumeHalo, optHalo);
    triPoly[0] = lx(-0.62, -1.05);
    triPoly[1] = ly(-0.62, -1.05);
    triPoly[2] = lx(0.62, -1.05);
    triPoly[3] = ly(0.62, -1.05);
    triPoly[4] = lx(0, -1.05 - pLen);
    triPoly[5] = ly(0, -1.05 - pLen);
    r.poly(triPoly, PAL.plumeOuter);
    triPoly[0] = lx(-0.34, -1.05);
    triPoly[1] = ly(-0.34, -1.05);
    triPoly[2] = lx(0.34, -1.05);
    triPoly[3] = ly(0.34, -1.05);
    triPoly[4] = lx(0, -1.05 - pLen * 0.62);
    triPoly[5] = ly(0, -1.05 - pLen * 0.62);
    r.poly(triPoly, PAL.plumeCore);
  }

  const footY = -LEG_H + st.strutCompress;
  const legW = Math.max(1.8, scale * 0.2);
  for (let s = -1; s <= 1; s += 2) {
    if (damaged && s === leanSign) {
      const kx = s * 1.48;
      const ky = -1.05;
      const fx = s * (FOOT_SPAN + 0.72);
      const fy = footY + 0.68;
      r.line(lx(s * 0.85, -0.35), ly(s * 0.85, -0.35), lx(kx, ky), ly(kx, ky), legW, PAL.steel);
      r.line(lx(kx, ky), ly(kx, ky), lx(fx, fy), ly(fx, fy), legW, PAL.steel);
      r.line(lx(fx - 0.34, fy + 0.22), ly(fx - 0.34, fy + 0.22), lx(fx + 0.34, fy - 0.22), ly(fx + 0.34, fy - 0.22), Math.max(2.6, scale * 0.32), PAL.foilHi);
    } else {
      r.line(lx(s * 0.85, -0.35), ly(s * 0.85, -0.35), lx(s * FOOT_SPAN, footY), ly(s * FOOT_SPAN, footY), legW, PAL.steel);
      r.line(lx(s * 1.12, 0.35), ly(s * 1.12, 0.35), lx(s * (FOOT_SPAN * 0.72), footY * 0.55), ly(s * (FOOT_SPAN * 0.72), footY * 0.55), legW * 0.78, PAL.steelLo);
      r.line(lx(s * (FOOT_SPAN - 0.38), footY), ly(s * (FOOT_SPAN - 0.38), footY), lx(s * (FOOT_SPAN + 0.38), footY), ly(s * (FOOT_SPAN + 0.38), footY), Math.max(2.6, scale * 0.32), PAL.foilHi);
    }
  }

  quadPoly[0] = lx(-0.34, -0.6);
  quadPoly[1] = ly(-0.34, -0.6);
  quadPoly[2] = lx(0.34, -0.6);
  quadPoly[3] = ly(0.34, -0.6);
  quadPoly[4] = lx(0.62, -1.25);
  quadPoly[5] = ly(0.62, -1.25);
  quadPoly[6] = lx(-0.62, -1.25);
  quadPoly[7] = ly(-0.62, -1.25);
  r.poly(quadPoly, PAL.steelLo);

  hexPoly[0] = lx(-1.25, -0.58);
  hexPoly[1] = ly(-1.25, -0.58);
  hexPoly[2] = lx(1.25, -0.58);
  hexPoly[3] = ly(1.25, -0.58);
  hexPoly[4] = lx(1.42, -0.1);
  hexPoly[5] = ly(1.42, -0.1);
  hexPoly[6] = lx(1.25, 0.6);
  hexPoly[7] = ly(1.25, 0.6);
  hexPoly[8] = lx(-1.25, 0.6);
  hexPoly[9] = ly(-1.25, 0.6);
  hexPoly[10] = lx(-1.42, -0.1);
  hexPoly[11] = ly(-1.42, -0.1);
  r.poly(hexPoly, PAL.foil);

  quadPoly[0] = lx(-1.2, 0.52);
  quadPoly[1] = ly(-1.2, 0.52);
  quadPoly[2] = lx(0.1, 0.52);
  quadPoly[3] = ly(0.1, 0.52);
  quadPoly[4] = lx(0.1, -0.52);
  quadPoly[5] = ly(0.1, -0.52);
  quadPoly[6] = lx(-1.2, -0.52);
  quadPoly[7] = ly(-1.2, -0.52);
  r.poly(quadPoly, PAL.foilHi);

  r.line(lx(0.45, 0.55), ly(0.45, 0.55), lx(0.45, -0.6), ly(0.45, -0.6), Math.max(1.2, scale * 0.12), PAL.steelHi);
  r.line(lx(0.75, 0.55), ly(0.75, 0.55), lx(0.75, -0.6), ly(0.75, -0.6), Math.max(1.2, scale * 0.12), PAL.steelHi);
  for (let rung = 0; rung < 3; rung++) {
    const ry = -0.35 + rung * 0.34;
    r.line(lx(0.45, ry), ly(0.45, ry), lx(0.75, ry), ly(0.75, ry), Math.max(1, scale * 0.09), PAL.steelHi);
  }

  quadPoly[0] = lx(-0.92, 0.6);
  quadPoly[1] = ly(-0.92, 0.6);
  quadPoly[2] = lx(0.92, 0.6);
  quadPoly[3] = ly(0.92, 0.6);
  quadPoly[4] = lx(0.72, 1.85);
  quadPoly[5] = ly(0.72, 1.85);
  quadPoly[6] = lx(-0.72, 1.85);
  quadPoly[7] = ly(-0.72, 1.85);
  r.poly(quadPoly, PAL.cabin);
  r.circle(lx(-0.32, 1.32), ly(-0.32, 1.32), Math.max(2.2, scale * 0.28), PAL.visor);
  r.circle(lx(0.32, 1.32), ly(0.32, 1.32), Math.max(2.2, scale * 0.28), PAL.visor);
  r.line(lx(0.42, 1.85), ly(0.42, 1.85), lx(0.65, 2.55), ly(0.65, 2.55), Math.max(1.4, scale * 0.13), PAL.steelHi);
  r.circle(lx(0.68, 2.58), ly(0.68, 2.58), Math.max(2.6, scale * 0.4), PAL.foilHi);
}

function drawStatusShape(r: Renderer, cx: number, cy: number, rad: number, ok: boolean, color: Color) {
  if (ok) {
    quadPoly[0] = cx;
    quadPoly[1] = cy - rad;
    quadPoly[2] = cx + rad;
    quadPoly[3] = cy;
    quadPoly[4] = cx;
    quadPoly[5] = cy + rad;
    quadPoly[6] = cx - rad;
    quadPoly[7] = cy;
    r.poly(quadPoly, color);
  } else {
    r.line(cx, cy - rad, cx + rad, cy + rad * 0.8, 1.8, color);
    r.line(cx + rad, cy + rad * 0.8, cx - rad, cy + rad * 0.8, 1.8, color);
    r.line(cx - rad, cy + rad * 0.8, cx, cy - rad, 1.8, color);
  }
}

function drawControlIcon(r: Renderer, id: ControlId, cx: number, cy: number, size: number, ink: Color) {
  const rad = size * 0.6;
  if (id === 'left') {
    r.line(cx + rad * 0.65, cy - rad * 0.7, cx - rad * 0.45, cy, 2.6, ink);
    r.line(cx - rad * 0.45, cy, cx + rad * 0.65, cy + rad * 0.7, 2.6, ink);
    r.circle(cx - rad * 0.45, cy, 2.2, ink);
  } else if (id === 'right') {
    r.line(cx - rad * 0.65, cy - rad * 0.7, cx + rad * 0.45, cy, 2.6, ink);
    r.line(cx + rad * 0.45, cy, cx - rad * 0.65, cy + rad * 0.7, 2.6, ink);
    r.circle(cx + rad * 0.45, cy, 2.2, ink);
  } else {
    triPoly[0] = cx;
    triPoly[1] = cy - rad * 0.85;
    triPoly[2] = cx + rad * 0.78;
    triPoly[3] = cy + rad * 0.5;
    triPoly[4] = cx - rad * 0.78;
    triPoly[5] = cy + rad * 0.5;
    r.poly(triPoly, ink);
  }
}

export function drawOverlay(r: Renderer, layout: Layout, st: DrawState): void {
  const dark = r.theme.dark;
  const px = r.pixels ?? 1;
  const W = layout.width;
  const H = layout.height;
  const cam = st.camera;
  const scale = effScaleOf(layout, cam);
  const camY = effCamYOf(layout, cam, scale);

  const panel = dark ? PAL.panelNight : PAL.panelDay;
  const edge = dark ? PAL.panelEdgeNight : PAL.panelEdgeDay;
  const ink = dark ? PAL.panelInkNight : PAL.panelInkDay;
  const sub = dark ? PAL.panelSubNight : PAL.panelSubDay;
  const okCol = dark ? PAL.okNight : PAL.okDay;
  const badCol = dark ? PAL.badNight : PAL.badDay;
  const fuelBg = dark ? PAL.fuelBgNight : PAL.fuelBgDay;
  const fuelFill = dark ? PAL.fuelFillNight : PAL.fuelFillDay;

  const pc = padCenterAt(st.sector, st.craft.time);
  const padSx = worldToScreenX(pc, cam, scale, W);
  const padSy = worldToScreenY(st.sector.padY, camY, scale, H);
  const offLeft = padSx < 12;
  const offRight = padSx > W - 12;
  const offDown = padSy > layout.playArea.height + 6;
  if (offLeft || offRight || offDown) {
    const distM = Math.hypot(pc - st.craft.x, st.sector.padY - st.craft.y);
    const label = texts.padDist(distM);
    const sz = fontSize(12.2, px);
    const pillW = Math.max(66, r.measureText(label, sz, optCenter) + 28);
    const pillH = 26;
    const ax = offLeft ? 10 : offRight ? W - pillW - 10 : Math.max(10, Math.min(W - pillW - 10, padSx - pillW * 0.5));
    const ay = offDown
      ? layout.playArea.height - pillH - 6
      : Math.max(layout.wide ? 12 : 128, Math.min(layout.playArea.height - pillH - 6, padSy - pillH * 0.5));
    r.rect(ax, ay, pillW, pillH, dark ? PAL.arrowBgNight : PAL.arrowBgDay, optR6);
    r.rect(ax, ay, pillW, pillH, edge, optR6S);
    const cx = offLeft ? ax + 11 : offRight ? ax + pillW - 11 : ax + 11;
    const cy = ay + pillH * 0.5;
    if (offLeft) {
      triPoly[0] = cx - 5;
      triPoly[1] = cy;
      triPoly[2] = cx + 4;
      triPoly[3] = cy - 5;
      triPoly[4] = cx + 4;
      triPoly[5] = cy + 5;
    } else if (offRight) {
      triPoly[0] = cx + 5;
      triPoly[1] = cy;
      triPoly[2] = cx - 4;
      triPoly[3] = cy - 5;
      triPoly[4] = cx - 4;
      triPoly[5] = cy + 5;
    } else {
      triPoly[0] = cx;
      triPoly[1] = cy + 5;
      triPoly[2] = cx - 5;
      triPoly[3] = cy - 4;
      triPoly[4] = cx + 5;
      triPoly[5] = cy - 4;
    }
    r.poly(triPoly, ink);
    r.text(label, offLeft ? ax + pillW * 0.5 + 7 : offRight ? ax + pillW * 0.5 - 7 : ax + pillW * 0.5 + 7, cy, sz, ink, optCenter);
  }

  const hud = layout.hud;
  r.rect(hud.x, hud.y, hud.width, hud.height, panel, optR8);
  r.rect(hud.x, hud.y, hud.width, hud.height, edge, optR8S);

  const sz = fontSize(hud.width < 270 ? 11.2 : 12.2, px);
  const topY = hud.y + 13;
  r.text(texts.sector(st.sectorIndex + 1, SECTOR_COUNT), hud.x + 10, topY, sz, ink, optLeft);
  const pipCenterX = hud.x + hud.width * 0.54;
  for (let i = 0; i < LIVES_MAX; i++) {
    const pxDot = pipCenterX + (i - 1) * 14;
    if (i < st.lives) r.circle(pxDot, topY, 4.5, okCol);
    else r.circle(pxDot, topY, 4.5, sub, optS15);
  }
  r.text(String(Math.round(st.score)), hud.x + hud.width - 10, topY, sz, ink, optRight);

  const divY = hud.y + 24;
  r.line(hud.x + 8, divY, hud.x + hud.width - 8, divY, 1, edge);

  const cellW = hud.width / 4;
  const row1Y = divY + (hud.height - 24) * 0.30;
  const row2Y = divY + (hud.height - 24) * 0.72;
  const env = envelopeOf(st.craft, st.sector);

  const fx = hud.x + cellW * 0.5;
  r.text(texts.gauges.fuel, fx, row1Y, sz, sub, optCenter);
  const barW = Math.max(36, cellW - 18);
  const barH = 10;
  const bx = fx - barW * 0.5;
  const by = row2Y - barH * 0.5;
  r.rect(bx, by, barW, barH, fuelBg, optR4);
  const frac = Math.max(0, Math.min(1, st.craft.fuel / st.sector.fuelMax));
  if (frac > 0.01) r.rect(bx, by, barW * frac, barH, frac <= 0.2 ? badCol : fuelFill, optR4);
  r.rect(bx, by, barW, barH, edge, optS1);

  const drawGauge = (idx: number, valStr: string, ok: boolean, badWord: string) => {
    const gx = hud.x + cellW * (idx + 0.5);
    const col = ok ? okCol : badCol;
    const word = ok ? texts.gauges.ok : badWord;
    r.text(valStr, gx, row1Y, sz, ink, optCenter);
    const tw = r.measureText(word, sz, optCenter);
    const shapeR = 4.6;
    const totalW = shapeR * 2 + 4 + tw;
    const sx = gx - totalW * 0.5 + shapeR;
    drawStatusShape(r, sx, row2Y, shapeR, ok, col);
    r.text(word, sx + shapeR + 4, row2Y, sz, col, optLeft);
  };

  drawGauge(1, Math.abs(st.craft.vy).toFixed(1), env.vyOk, texts.gauges.fallBad);
  drawGauge(2, Math.abs(env.relVx).toFixed(1), env.vxOk, texts.gauges.driftBad);
  const deg = Math.round(Math.abs((st.craft.theta * 180) / Math.PI));
  drawGauge(3, `${deg}°`, env.tiltOk, texts.gauges.tiltBad);

  for (let i = 0; i < CONTROL_IDS.length; i++) {
    const id: ControlId = CONTROL_IDS[i];
    const btn = layout.buttons[id];
    const held = id === 'left' ? st.heldLeft : id === 'right' ? st.heldRight : st.heldThrust;
    const look = id === 'thrust' ? 'strong' : 'ready';
    const midY = drawButton(r, btn, look, held, false, 12);
    const btnInk = inkOf(r.theme, look);
    drawControlIcon(r, id, btn.x + btn.width * 0.5, midY - 9, 15, btnInk);
    r.text(texts.buttons[id], btn.x + btn.width * 0.5, midY + 14, fontSize(12.2, px), btnInk, optCenter);
  }
}

export const panelContrast = {
  day: contrast(PAL.panelInkDay, PAL.panelDay),
  daySub: contrast(PAL.panelSubDay, PAL.panelDay),
  night: contrast(PAL.panelInkNight, PAL.panelNight),
  nightSub: contrast(PAL.panelSubNight, PAL.panelNight),
};
