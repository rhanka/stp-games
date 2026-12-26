import { contrast, hex } from '../../gl/color';
import { drawButton, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { CONTROL_IDS, type ControlId, type Layout } from './layout';
import {
  type CraftState,
  envelopeOf,
  FOOT_SPAN,
  FUEL_MAX,
  LEG_H,
  LIVES_MAX,
  padCenterAt,
  SECTOR_COUNT,
  type Sector,
  terrainClearance,
  WORLD_W,
} from './rules';
import { texts } from './texts';

export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const DUST_COUNT = 18;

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
  farRidgeDay: hex(0x3a4960),
  midRidgeDay: hex(0x526075),
  rockBodyDay: hex(0x475162),
  rockTopDay: hex(0x9ca5b4),
  rockShadeDay: hex(0x2c3442),
  skyTopNight: hex(0x050811),
  skyBotNight: hex(0x111a2c),
  farRidgeNight: hex(0x1b2434),
  midRidgeNight: hex(0x293244),
  rockBodyNight: hex(0x262e3c),
  rockTopNight: hex(0x747e90),
  rockShadeNight: hex(0x141923),
  starSolid: hex(0xf2f7ff),
  starBright: [0.95, 0.97, 1.0, 0.9] as Color,
  starDim: [0.76, 0.84, 0.98, 0.55] as Color,
  earthOcean: hex(0x2472b8),
  earthDeep: hex(0x124478),
  earthLand: hex(0x4b9468),
  earthCloudSolid: hex(0xeaf2fc),
  earthCloud: [0.94, 0.97, 1.0, 0.72] as Color,
  earthHalo: [0.36, 0.68, 1.0, 0.34] as Color,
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
  crashTint: hex(0xd85846),
  padDeck: hex(0x98a4b2),
  padEdge: hex(0xe5b84b),
  padBeaconOk: hex(0x52e0ff),
  padBeaconHalo: [0.32, 0.86, 1.0, 0.42] as Color,
  padAmber: hex(0xffbd48),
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

const farRidgePts = Array.from({ length: 18 }, (_, i) => ({
  x: (i / 17) * WORLD_W,
  y: 38 + Math.sin(i * 0.95 + 0.5) * 9 + Math.cos(i * 2.1) * 4,
}));
const midRidgePts = Array.from({ length: 20 }, (_, i) => ({
  x: (i / 19) * WORLD_W,
  y: 27 + Math.sin(i * 1.2 + 2.0) * 7 + Math.cos(i * 2.6) * 3.5,
}));

export function worldToScreenX(wx: number, cam: CameraState, scale: number, viewW: number): number {
  return viewW * 0.5 + (wx - cam.camX) * scale;
}

export function worldToScreenY(wy: number, cam: CameraState, scale: number, viewH: number): number {
  return viewH * 0.5 - (wy - cam.camY) * scale;
}

function drawRidgePlane(
  r: Renderer,
  pts: readonly { readonly x: number; readonly y: number }[],
  cam: CameraState,
  scale: number,
  viewW: number,
  viewH: number,
  parallax: number,
  col: Color,
  topCol: Color | null,
) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const x0 = viewW * 0.5 + (a.x - cam.camX * parallax - WORLD_W * 0.5 * (1 - parallax)) * scale;
    const x1 = viewW * 0.5 + (b.x - cam.camX * parallax - WORLD_W * 0.5 * (1 - parallax)) * scale;
    if (x1 < -10 || x0 > viewW + 10) continue;
    const y0 = worldToScreenY(a.y, cam, scale, viewH);
    const y1 = worldToScreenY(b.y, cam, scale, viewH);
    quadPoly[0] = x0 - 0.5;
    quadPoly[1] = y0;
    quadPoly[2] = x1 + 0.5;
    quadPoly[3] = y1;
    quadPoly[4] = x1 + 0.5;
    quadPoly[5] = viewH + 2;
    quadPoly[6] = x0 - 0.5;
    quadPoly[7] = viewH + 2;
    r.poly(quadPoly, col);
    if (topCol) r.line(x0, y0, x1, y1, Math.max(1.8, scale * 0.28), topCol);
  }
}

export function drawMoon2D(r: Renderer, layout: Layout, st: DrawState): void {
  const dark = r.theme.dark;
  const W = layout.width;
  const H = layout.height;
  const cam = st.camera;
  const scale = H / (cam.halfH * 2);

  r.clear(dark ? PAL.skyTopNight : PAL.skyTopDay);
  r.rect(0, H * 0.36, W, H * 0.64, dark ? PAL.skyBotNight : PAL.skyBotDay);

  for (let i = 0; i < STARS.length; i++) {
    const s = STARS[i];
    r.circle(s.u * W, s.v * H, s.size, s.bright ? PAL.starBright : PAL.starDim);
  }

  const ex = W * 0.72 - (cam.camX - WORLD_W * 0.5) * 0.25;
  const ey = H * 0.22;
  const er = Math.max(24, Math.min(44, H * 0.08));
  r.circle(ex, ey, er * 1.65, PAL.earthHalo, optHalo);
  r.circle(ex, ey, er, PAL.earthDeep);
  r.circle(ex - er * 0.08, ey - er * 0.08, er * 0.88, PAL.earthOcean);
  r.circle(ex - er * 0.26, ey - er * 0.14, er * 0.28, PAL.earthLand);
  r.circle(ex + er * 0.18, ey + er * 0.12, er * 0.22, PAL.earthLand);
  r.line(ex - er * 0.62, ey - er * 0.32, ex + er * 0.42, ey - er * 0.22, er * 0.14, PAL.earthCloud);
  r.line(ex - er * 0.44, ey + er * 0.28, ex + er * 0.56, ey + er * 0.16, er * 0.11, PAL.earthCloud);

  drawRidgePlane(r, farRidgePts, cam, scale, W, H, 0.32, dark ? PAL.farRidgeNight : PAL.farRidgeDay, null);
  drawRidgePlane(r, midRidgePts, cam, scale, W, H, 0.62, dark ? PAL.midRidgeNight : PAL.midRidgeDay, null);
  drawRidgePlane(
    r,
    st.sector.points,
    cam,
    scale,
    W,
    H,
    1.0,
    dark ? PAL.rockBodyNight : PAL.rockBodyDay,
    dark ? PAL.rockTopNight : PAL.rockTopDay,
  );

  const pc = padCenterAt(st.sector, st.craft.time);
  const px0 = worldToScreenX(pc - st.sector.padW * 0.5, cam, scale, W);
  const px1 = worldToScreenX(pc + st.sector.padW * 0.5, cam, scale, W);
  const py = worldToScreenY(st.sector.padY, cam, scale, H);
  const pw = px1 - px0;
  const deckH = Math.max(5, scale * 0.75);
  const env = envelopeOf(st.craft, st.sector);
  const allOk = env.vyOk && env.vxOk && env.tiltOk;
  const beaconCol = allOk ? PAL.padBeaconOk : PAL.padAmber;

  if (st.sector.padMoveAmp > 0) {
    const r0 = worldToScreenX(st.sector.padBaseX - st.sector.padMoveAmp - st.sector.padW * 0.5, cam, scale, W);
    const r1 = worldToScreenX(st.sector.padBaseX + st.sector.padMoveAmp + st.sector.padW * 0.5, cam, scale, W);
    r.rect(r0, py + deckH, r1 - r0, Math.max(3, scale * 0.45), PAL.steelLo);
  }
  r.rect(px0, py, pw, deckH, PAL.padDeck, optR4);
  r.rect(px0, py, pw, Math.max(2, deckH * 0.34), PAL.padEdge);
  const mastH = Math.max(10, scale * 1.9);
  for (let side = 0; side < 2; side++) {
    const mx = side === 0 ? px0 + 2 : px1 - 2;
    r.line(mx, py, mx, py - mastH, Math.max(2, scale * 0.22), PAL.steel);
    r.circle(mx, py - mastH, Math.max(8, scale * 1.6), PAL.padBeaconHalo, optHalo);
    r.circle(mx, py - mastH, Math.max(2.6, scale * 0.42), beaconCol);
  }
  const pmx = (px0 + px1) * 0.5;
  const bob = r.reducedMotion ? 0 : Math.sin(st.time * 4) * 2.5;
  const triY = py - mastH - 8 + bob;
  triPoly[0] = pmx - 6;
  triPoly[1] = triY - 8;
  triPoly[2] = pmx + 6;
  triPoly[3] = triY - 8;
  triPoly[4] = pmx;
  triPoly[5] = triY;
  r.poly(triPoly, beaconCol);

  if (st.sector.pickup && !st.craft.pickupTaken) {
    const fx = worldToScreenX(st.sector.pickup.x, cam, scale, W);
    const fy = worldToScreenY(st.sector.pickup.y, cam, scale, H);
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
      const dy = worldToScreenY(st.dust.y[i], cam, scale, H);
      const t = 1 - st.dust.life[i] / Math.max(0.01, st.dust.maxLife[i]);
      const dr = Math.max(2, (0.35 + t * 0.9) * scale);
      r.circle(dx, dy, dr, PAL.dustCol);
    }
  }

  const cx = worldToScreenX(st.craft.x, cam, scale, W);
  const cy = worldToScreenY(st.craft.y, cam, scale, H);
  const alt = terrainClearance(st.sector, st.craft.x, st.craft.y, st.craft.time);
  if (alt < 26) {
    const gy = worldToScreenY(st.craft.y - LEG_H - alt, cam, scale, H);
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

  const sinT = Math.sin(st.craft.theta);
  const cosT = Math.cos(st.craft.theta);
  const lx = (x: number, y: number) => cx + (x * cosT - y * sinT) * scale;
  const ly = (x: number, y: number) => cy - (x * sinT + y * cosT) * scale;

  if (st.thrust > 0 && st.craft.fuel > 0 && st.phase !== 'crash') {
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
    r.line(lx(s * 0.85, -0.35), ly(s * 0.85, -0.35), lx(s * FOOT_SPAN, footY), ly(s * FOOT_SPAN, footY), legW, PAL.steel);
    r.line(lx(s * 1.12, 0.35), ly(s * 1.12, 0.35), lx(s * (FOOT_SPAN * 0.72), footY * 0.55), ly(s * (FOOT_SPAN * 0.72), footY * 0.55), legW * 0.78, PAL.steelLo);
    r.line(lx(s * (FOOT_SPAN - 0.38), footY), ly(s * (FOOT_SPAN - 0.38), footY), lx(s * (FOOT_SPAN + 0.38), footY), ly(s * (FOOT_SPAN + 0.38), footY), Math.max(2.6, scale * 0.32), PAL.foilHi);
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

  const damaged = st.phase === 'crash';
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
  r.poly(hexPoly, damaged ? PAL.crashTint : PAL.foil);

  quadPoly[0] = lx(-1.2, 0.52);
  quadPoly[1] = ly(-1.2, 0.52);
  quadPoly[2] = lx(0.1, 0.52);
  quadPoly[3] = ly(0.1, 0.52);
  quadPoly[4] = lx(0.1, -0.52);
  quadPoly[5] = ly(0.1, -0.52);
  quadPoly[6] = lx(-1.2, -0.52);
  quadPoly[7] = ly(-1.2, -0.52);
  r.poly(quadPoly, damaged ? PAL.crashTint : PAL.foilHi);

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
  const scale = H / (cam.halfH * 2);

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
  const padSy = worldToScreenY(st.sector.padY, cam, scale, H);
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
  const frac = Math.max(0, Math.min(1, st.craft.fuel / FUEL_MAX));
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
