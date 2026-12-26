import { drawButton, faceOf, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import {
  BUTTON_IDS,
  type ButtonId,
  type Layout,
  MAP_H,
  MAP_W,
  mapScale,
  mapToScreen,
  type Pt,
  vecToScreen,
} from './layout';
import {
  BEACON_RADIUS,
  CRAFT_RADIUS,
  HINTS_PER_ROUND,
  type Launch,
  launchVelocity,
  type LevelDef,
  LEVELS_PER_CHAPTER,
  type Matter,
  moonPos,
} from './rules';
import { texts } from './texts';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const inBoard = (ux: number, uy: number, pad = 0.12): boolean =>
  ux >= pad && ux <= MAP_W - pad && uy >= pad && uy <= MAP_H - pad;

export const PAL = {
  oakNight: hex(0x281e15),
  oakDay: hex(0x4b3624),
  oakRimNight: hex(0x3a2b1d),
  oakRimDay: hex(0x63472e),
  slateNight: hex(0x162438),
  slateDay: hex(0x1e3048),
  slateInnerNight: hex(0x19293f),
  slateInnerDay: hex(0x233752),
  gridNight: [0.68, 0.56, 0.34, 0.12] as Color,
  gridDay: [0.76, 0.65, 0.42, 0.14] as Color,
  starLine: [0.76, 0.64, 0.38, 0.24] as Color,
  starSmall: [0.74, 0.68, 0.50, 0.38] as Color,
  starMed: [0.80, 0.72, 0.52, 0.46] as Color,
  starBig: [0.86, 0.77, 0.55, 0.54] as Color,
  brass: hex(0xbf964a),
  brassDark: hex(0x5c4622),
  brassBright: hex(0xe6c87a),
  brassSoft: [0.84, 0.69, 0.38, 0.42] as Color,
  brassPullInner: [0.86, 0.72, 0.42, 0.52] as Color,
  brassPullMid: [0.82, 0.67, 0.38, 0.34] as Color,
  brassPullOuter: [0.78, 0.64, 0.36, 0.20] as Color,
  steel: hex(0xdce5ee),
  steelHi: hex(0xf6fbff),
  steelLo: hex(0x7c8a98),
  ivory: hex(0xf2e8d0),
  ivoryDim: hex(0xb8ad96),
  shadow: [0.02, 0.04, 0.07, 0.46] as Color,
  enamel: hex(0x2278c4),
  enamelBright: hex(0x66bff4),
  enamelGlow: [0.28, 0.70, 0.96, 0.34] as Color,
  targetCore: hex(0x7ed4ff),
  lanternAmber: hex(0xffd76e),
  lanternHalo: [1.0, 0.82, 0.36, 0.42] as Color,
  lanternLit: hex(0x74d494),
  lanternLitHalo: [0.36, 0.86, 0.54, 0.36] as Color,
  stone: hex(0x88847c),
  stoneHi: hex(0xb5b0a6),
  stoneLo: hex(0x56534d),
  crater: hex(0x5c5850),
  glass: hex(0x2b76b8),
  glassHi: hex(0x82c4f2),
  glassLo: hex(0x16446c),
  cloud: [0.94, 0.96, 0.99, 0.72] as Color,
  copper: hex(0xb95f3a),
  copperHi: hex(0xde8c64),
  copperLo: hex(0x6f321c),
  rustBand: hex(0x843b22),
  iceCap: hex(0xeef3f6),
  gasBase: hex(0xd2a46a),
  gasLo: hex(0x8a5b32),
  gasBandA: hex(0xa85f34),
  gasBandB: hex(0xedd9b4),
  ivoryBody: hex(0xdad0b8),
  ivoryHi: hex(0xf5eedc),
  ivoryLo: hex(0x9b9079),
  moon: hex(0xc6cdda),
  moonHi: hex(0xeaf0f8),
  moonLo: hex(0x737c8b),
  darkStar: hex(0x141923),
  darkFacet: hex(0x2d3646),
  darkEdge: hex(0x7987a0),
  dustTray: hex(0x7c6848),
  dustSand: hex(0xa8916b),
  dustHi: hex(0xc6b086),
  hintArrow: [0.70, 0.93, 0.80, 0.85] as Color,
  lastArrow: [0.85, 0.78, 0.62, 0.56] as Color,
  aimNear: hex(0xf2d98e),
  aimMid: hex(0xe0be6f),
  aimFar: [0.82, 0.72, 0.48, 0.62] as Color,
  panelDay: hex(0xf7efdb),
  panelEdgeDay: hex(0x9e6f24),
  panelInkDay: hex(0x2c1a0f),
  panelSubDay: hex(0x5c4228),
  panelNight: hex(0xf0e2c2),
  panelEdgeNight: hex(0x8d6220),
  panelInkNight: hex(0x2c1a0f),
  panelSubNight: hex(0x543b22),
  danger: hex(0xd85c48),
};

export interface StarDot {
  readonly x: number;
  readonly y: number;
  readonly size: 0 | 1 | 2;
}

export interface StarLink {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface StarChart {
  readonly stars: readonly StarDot[];
  readonly links: readonly StarLink[];
}

const starCache = new Map<number, StarChart>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointClear(level: LevelDef, ux: number, uy: number, extra: number): boolean {
  if (Math.hypot(ux - level.launch.x, uy - level.launch.y) < 1.05 + extra) return false;
  if (Math.hypot(ux - level.target.x, uy - level.target.y) < 1.2 + extra) return false;
  for (let i = 0; i < level.beacons.length; i++) {
    const bc = level.beacons[i];
    if (Math.hypot(ux - bc.x, uy - bc.y) < 0.72 + extra) return false;
  }
  for (let i = 0; i < level.bodies.length; i++) {
    const b = level.bodies[i];
    if (b.kind === 'dust') {
      if (Math.hypot(ux - b.x, uy - b.y) < b.r + 0.25 + extra) return false;
    } else if (b.kind === 'moon') {
      const d = Math.hypot(ux - b.cx, uy - b.cy);
      if (d < 0.55 + extra) return false;
      if (Math.abs(d - b.orbitR) < b.r + 0.26 + extra) return false;
    } else {
      if (Math.hypot(ux - b.x, uy - b.y) < b.r + 0.55 + extra) return false;
    }
  }
  return true;
}

/** Deterministic inlaid star chart for a level, avoiding every body, beacon, launch and target. */
export function buildStarChart(level: LevelDef): StarChart {
  const cached = starCache.get(level.id);
  if (cached) return cached;
  const rnd = mulberry32(Math.imul(level.id + 17, 0x9e3779b1) ^ 0x85ebca6b);
  const stars: StarDot[] = [];
  for (let attempt = 0; attempt < 420 && stars.length < 34; attempt++) {
    const ux = 0.42 + rnd() * (MAP_W - 0.84);
    const uy = 0.42 + rnd() * (MAP_H - 0.84);
    if (!pointClear(level, ux, uy, 0)) continue;
    let tooClose = false;
    for (let j = 0; j < stars.length; j++) {
      if (Math.hypot(ux - stars[j].x, uy - stars[j].y) < 0.58) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    const roll = rnd();
    const size: 0 | 1 | 2 = roll < 0.55 ? 0 : roll < 0.85 ? 1 : 2;
    stars.push({ x: ux, y: uy, size });
  }
  const links: StarLink[] = [];
  const deg = new Uint8Array(stars.length);
  for (let i = 0; i < stars.length && links.length < 13; i++) {
    if (deg[i] >= 2) continue;
    let bestJ = -1;
    let bestD = 99;
    for (let j = i + 1; j < stars.length; j++) {
      if (deg[j] >= 2) continue;
      const d = Math.hypot(stars[j].x - stars[i].x, stars[j].y - stars[i].y);
      if (d < 1.05 || d > 2.35 || d >= bestD) continue;
      const mx = (stars[i].x + stars[j].x) * 0.5;
      const my = (stars[i].y + stars[j].y) * 0.5;
      const q1x = stars[i].x * 0.75 + stars[j].x * 0.25;
      const q1y = stars[i].y * 0.75 + stars[j].y * 0.25;
      const q2x = stars[i].x * 0.25 + stars[j].x * 0.75;
      const q2y = stars[i].y * 0.25 + stars[j].y * 0.75;
      if (!pointClear(level, mx, my, -0.1) || !pointClear(level, q1x, q1y, -0.12) || !pointClear(level, q2x, q2y, -0.12)) {
        continue;
      }
      bestD = d;
      bestJ = j;
    }
    if (bestJ >= 0) {
      deg[i]++;
      deg[bestJ]++;
      links.push({ x1: stars[i].x, y1: stars[i].y, x2: stars[bestJ].x, y2: stars[bestJ].y });
    }
  }
  const chart: StarChart = { stars, links };
  starCache.set(level.id, chart);
  return chart;
}

export interface DrawState {
  level: LevelDef;
  chapter: number;
  levelIndex: number;
  tries: number;
  starsEarned: number;
  hintsLeft: number;
  ringRadius: number;
  phase: 'aim' | 'fly' | 'lost' | 'won';
  aiming: boolean;
  aimLaunch: Launch;
  lastLaunch: Launch | null;
  lastPath: readonly number[];
  previewPath: readonly number[];
  hintShown: boolean;
  craftX: number;
  craftY: number;
  craftVx: number;
  craftVy: number;
  flightTime: number;
  collectedMask: number;
  livePath: Float64Array | readonly number[];
  livePathLen: number;
  btnFocus: ButtonId | null;
  pressed: ButtonId | null;
  time: number;
}

const optR5 = { radius: 5 };
const optR6 = { radius: 6 };
const optR8 = { radius: 8 };
const optR6S = { radius: 6, stroke: 1.5 };
const optR8S = { radius: 8, stroke: 1.8 };
const optS1 = { stroke: 1 };
const optS12 = { stroke: 1.2 };
const optS15 = { stroke: 1.5 };
const optS2 = { stroke: 2 };
const optS3 = { stroke: 3 };
const optHalo = { halo: true as const };
const optLbl = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'label' as const };

const pA: Pt = { x: 0, y: 0 };
const pB: Pt = { x: 0, y: 0 };
const poly6 = [0, 0, 0, 0, 0, 0];
const poly12 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const pent10 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

function matterColors(m: Matter): readonly [Color, Color, Color] {
  if (m === 'glass') return [PAL.glass, PAL.glassHi, PAL.glassLo];
  if (m === 'copper') return [PAL.copper, PAL.copperHi, PAL.copperLo];
  if (m === 'ivory') return [PAL.ivoryBody, PAL.ivoryHi, PAL.ivoryLo];
  return [PAL.stone, PAL.stoneHi, PAL.stoneLo];
}

function clampReachToBoard(ux: number, uy: number, vx: number, vy: number, maxReach: number): number {
  const len = Math.hypot(vx, vy);
  if (len < 1e-4) return 0;
  const dx = vx / len;
  const dy = vy / len;
  let t = maxReach;
  if (dx > 1e-4) t = Math.min(t, (MAP_W - 0.2 - ux) / dx);
  else if (dx < -1e-4) t = Math.min(t, (0.2 - ux) / dx);
  if (dy > 1e-4) t = Math.min(t, (MAP_H - 0.2 - uy) / dy);
  else if (dy < -1e-4) t = Math.min(t, (0.2 - uy) / dy);
  return Math.max(0, t);
}

function drawVectorArrow(r: Renderer, layout: Layout, ux: number, uy: number, launch: Launch, color: Color, width: number) {
  const s = mapScale(layout);
  const v = launchVelocity(launch);
  const len = Math.hypot(v.vx, v.vy);
  if (len < 0.01) return;
  const reachU = clampReachToBoard(ux, uy, v.vx, v.vy, 0.45 + launch.force * 1.85);
  if (reachU < 0.35) return;
  mapToScreen(layout, ux, uy, pA);
  vecToScreen(layout, v.vx, v.vy, pB);
  const sLen = Math.hypot(pB.x, pB.y) || 1;
  const nx = pB.x / sLen;
  const ny = pB.y / sLen;
  const reach = reachU * s;
  const tx = pA.x + nx * reach;
  const ty = pA.y + ny * reach;
  r.line(pA.x + nx * s * 0.28, pA.y + ny * s * 0.28, tx, ty, width, color);
  const head = Math.max(5.5, s * 0.24);
  r.line(tx, ty, tx - nx * head + ny * head * 0.55, ty - ny * head - nx * head * 0.55, width, color);
  r.line(tx, ty, tx - nx * head - ny * head * 0.55, ty - ny * head + nx * head * 0.55, width, color);
}

const RESTART_ARC: readonly (readonly [number, number])[] = [
  [0.89, 0.45],
  [0.31, 0.95],
  [-0.45, 0.89],
  [-0.95, 0.31],
  [-0.89, -0.45],
  [-0.31, -0.95],
  [0.18, -0.98],
];

function drawButtonIcon(r: Renderer, id: ButtonId, cx: number, cy: number, size: number, ink: Color) {
  const h = size * 0.45;
  if (id === 'hint') {
    r.circle(cx, cy - h * 0.12, h * 0.56, ink, optS15);
    r.line(cx - h * 0.28, cy + h * 0.68, cx + h * 0.28, cy + h * 0.68, 1.8, ink);
    r.line(cx, cy - h * 1.02, cx, cy - h * 0.72, 1.5, ink);
  } else {
    const rad = h * 0.70;
    for (let k = 0; k < RESTART_ARC.length - 1; k++) {
      const a = RESTART_ARC[k];
      const b = RESTART_ARC[k + 1];
      r.line(cx + a[0] * rad, cy + a[1] * rad, cx + b[0] * rad, cy + b[1] * rad, 1.6, ink);
    }
    const last = RESTART_ARC[RESTART_ARC.length - 1];
    const tx = cx + last[0] * rad;
    const ty = cy + last[1] * rad;
    r.line(tx, ty, tx - rad * 0.52, ty - rad * 0.40, 1.6, ink);
    r.line(tx, ty, tx - rad * 0.40, ty + rad * 0.44, 1.6, ink);
  }
}

function drawLampIcon(r: Renderer, cx: number, cy: number, size: number, rim: Color, lit: boolean) {
  const rad = size * 0.36;
  r.circle(cx, cy, rad, lit ? PAL.lanternLit : PAL.lanternAmber);
  r.circle(cx, cy, rad, rim, optS1);
  r.line(cx - rad * 0.75, cy + rad + 1.4, cx + rad * 0.75, cy + rad + 1.4, 1.5, rim);
  r.line(cx - rad * 0.45, cy - rad - 1.2, cx + rad * 0.45, cy - rad - 1.2, 1.3, rim);
  r.line(cx, cy - rad - 2.6, cx, cy - rad - 1.0, 1.2, rim);
}

function drawStarIcon(r: Renderer, cx: number, cy: number, outerR: number, fill: Color, edge: Color) {
  const innerR = outerR * 0.44;
  for (let k = 0; k < 5; k++) {
    const ao = -Math.PI / 2 + (k * Math.PI * 2) / 5;
    const a1 = ao - Math.PI / 5;
    const a2 = ao + Math.PI / 5;
    pent10[k * 2] = cx + Math.cos(a2) * innerR;
    pent10[k * 2 + 1] = cy + Math.sin(a2) * innerR;
    poly6[0] = cx + Math.cos(a1) * innerR;
    poly6[1] = cy + Math.sin(a1) * innerR;
    poly6[2] = cx + Math.cos(ao) * outerR;
    poly6[3] = cy + Math.sin(ao) * outerR;
    poly6[4] = cx + Math.cos(a2) * innerR;
    poly6[5] = cy + Math.sin(a2) * innerR;
    r.poly(poly6, fill);
    r.line(poly6[0], poly6[1], poly6[2], poly6[3], 0.9, edge);
    r.line(poly6[2], poly6[3], poly6[4], poly6[5], 0.9, edge);
  }
  r.poly(pent10, fill);
}

function drawPlanetMarks2D(r: Renderer, cx: number, cy: number, br: number, kind: 'planet' | 'ringed', matter: Matter, ringTilt: number) {
  if (kind === 'ringed') {
    const ca = Math.cos(ringTilt);
    const sa = Math.sin(ringTilt);
    // Back half of Saturn ring.
    r.line(cx - ca * br * 1.68, cy - sa * br * 1.68, cx + ca * br * 1.68, cy + sa * br * 1.68, Math.max(4, br * 0.36), PAL.brassDark);
    r.line(cx - ca * br * 1.60, cy - sa * br * 1.60, cx + ca * br * 1.60, cy + sa * br * 1.60, Math.max(2.5, br * 0.22), PAL.ivory);
    // Banded gas giant body.
    r.circle(cx, cy, br, PAL.gasLo);
    r.circle(cx - br * 0.06, cy - br * 0.06, br * 0.90, PAL.gasBase);
    r.line(cx - br * 0.80, cy - br * 0.28, cx + br * 0.78, cy - br * 0.14, Math.max(2, br * 0.22), PAL.gasBandA);
    r.line(cx - br * 0.86, cy + br * 0.08, cx + br * 0.84, cy + br * 0.18, Math.max(2, br * 0.18), PAL.gasBandB);
    r.line(cx - br * 0.68, cy + br * 0.42, cx + br * 0.66, cy + br * 0.48, Math.max(1.5, br * 0.15), PAL.gasBandA);
    r.circle(cx - br * 0.30, cy - br * 0.34, br * 0.22, PAL.ivoryHi);
    r.circle(cx, cy, br, PAL.brassDark, optS12);
    // Front ribbon of ring passing across the front of the planet.
    r.line(cx - ca * br * 0.95, cy + br * 0.22 - sa * br * 0.45, cx + ca * br * 1.56, cy + sa * br * 1.56, Math.max(2, br * 0.16), PAL.ivory);
    return;
  }
  const [base, hi, lo] = matterColors(matter);
  r.circle(cx, cy, br, lo);
  r.circle(cx - br * 0.06, cy - br * 0.06, br * 0.90, base);
  if (matter === 'stone' || matter === 'ivory') {
    // Cratered rocky world / pale moon.
    const rimCol = matter === 'ivory' ? PAL.ivoryHi : PAL.stoneHi;
    const pitCol = matter === 'ivory' ? PAL.ivoryLo : PAL.crater;
    r.circle(cx + br * 0.28, cy + br * 0.16, br * 0.26, pitCol);
    r.circle(cx + br * 0.28, cy + br * 0.16, br * 0.26, rimCol, optS1);
    r.circle(cx - br * 0.24, cy + br * 0.30, br * 0.17, pitCol);
    r.circle(cx - br * 0.24, cy + br * 0.30, br * 0.17, rimCol, optS1);
    r.circle(cx + br * 0.08, cy - br * 0.36, br * 0.14, pitCol);
    r.circle(cx - br * 0.32, cy - br * 0.26, br * 0.22, hi);
  } else if (matter === 'glass') {
    // Blue glass world with swirling white clouds.
    r.line(cx - br * 0.56, cy - br * 0.18, cx + br * 0.44, cy - br * 0.28, Math.max(2, br * 0.18), PAL.cloud);
    r.line(cx - br * 0.38, cy + br * 0.26, cx + br * 0.60, cy + br * 0.14, Math.max(2, br * 0.15), PAL.cloud);
    r.circle(cx - br * 0.30, cy - br * 0.32, br * 0.22, PAL.glassHi);
  } else {
    // Rust desert world with icy polar cap and dark rust canyon stripe.
    r.line(cx - br * 0.72, cy + br * 0.14, cx + br * 0.72, cy + br * 0.24, Math.max(2, br * 0.18), PAL.rustBand);
    r.circle(cx - br * 0.08, cy - br * 0.54, br * 0.34, PAL.iceCap);
    r.circle(cx + br * 0.16, cy - br * 0.50, br * 0.22, PAL.iceCap);
    r.circle(cx - br * 0.30, cy - br * 0.24, br * 0.18, hi);
  }
  r.circle(cx, cy, br, PAL.brassDark, optS12);
}

function drawSpringLauncher2D(r: Renderer, layout: Layout, ux: number, uy: number, launch: Launch, compressed: boolean) {
  const s = mapScale(layout);
  mapToScreen(layout, ux, uy, pA);
  const v = launchVelocity(launch);
  vecToScreen(layout, v.vx, v.vy, pB);
  const dLen = Math.hypot(pB.x, pB.y) || 1;
  const fx = pB.x / dLen;
  const fy = pB.y / dLen;
  const px = -fy;
  const py = fx;

  const railOff = Math.max(4, s * 0.20);
  const fwd = Math.max(6, s * 0.24);
  const back = Math.max(5, s * 0.20);
  // Two slim brass guide rails flanking the steel marble.
  r.line(pA.x + px * railOff - fx * back, pA.y + py * railOff - fy * back, pA.x + px * railOff + fx * fwd, pA.y + py * railOff + fy * fwd, 2.2, PAL.brass);
  r.line(pA.x - px * railOff - fx * back, pA.y - py * railOff - fy * back, pA.x - px * railOff + fx * fwd, pA.y - py * railOff + fy * fwd, 2.2, PAL.brass);
  // Cross bridge behind the marble.
  r.line(pA.x + px * railOff - fx * back, pA.y + py * railOff - fy * back, pA.x - px * railOff - fx * back, pA.y - py * railOff - fy * back, 3.0, PAL.brassDark);

  // Coiled spring shortens as force increases.
  const normF = compressed ? (launch.force - 0.15) / 0.85 : 0.15;
  const springLen = (0.48 - normF * 0.26) * s;
  const startBack = back + 2;
  const endBack = startBack + springLen;
  r.line(pA.x - fx * startBack, pA.y - fy * startBack, pA.x - fx * (endBack + 4), pA.y - fy * (endBack + 4), 2.0, PAL.steelLo);
  const coilHalf = Math.max(3, s * 0.12);
  for (let c = 0; c < 4; c++) {
    const t = startBack + ((c + 0.5) / 4) * springLen;
    r.line(pA.x - fx * t + px * coilHalf, pA.y - fy * t + py * coilHalf, pA.x - fx * t - px * coilHalf, pA.y - fy * t - py * coilHalf, 1.8, PAL.brassBright);
  }
  r.circle(pA.x - fx * (endBack + 5), pA.y - fy * (endBack + 5), Math.max(2.6, s * 0.08), PAL.brassBright);
}

export function drawOrrery2D(r: Renderer, layout: Layout, st: DrawState) {
  const dark = r.theme.dark;
  const s = mapScale(layout);
  const { board: b } = layout;
  const frameW = Math.max(5.5, Math.min(8, s * 0.21));

  r.clear(dark ? PAL.oakNight : PAL.oakDay);
  // Warm wooden surround + beveled brass frame around deep night-blue slate.
  r.rect(b.x - frameW - 3, b.y - frameW - 3, b.width + (frameW + 3) * 2, b.height + (frameW + 3) * 2, dark ? PAL.oakRimNight : PAL.oakRimDay, optR8);
  r.rect(b.x - frameW, b.y - frameW, b.width + frameW * 2, b.height + frameW * 2, PAL.brassDark, optR6);
  r.rect(b.x - frameW + 1.4, b.y - frameW + 1.4, b.width + (frameW - 1.4) * 2, b.height + (frameW - 1.4) * 2, PAL.brass, optR5);
  r.rect(b.x, b.y, b.width, b.height, dark ? PAL.slateNight : PAL.slateDay, optR5);
  r.rect(b.x + 2, b.y + 2, b.width - 4, b.height - 4, dark ? PAL.slateInnerNight : PAL.slateInnerDay, optR5);

  // Subtle engraved brass coordinate hairlines.
  const gridCol = dark ? PAL.gridNight : PAL.gridDay;
  const cols = layout.wide ? 14 : 9;
  const rows = layout.wide ? 9 : 14;
  for (let c = 1; c < cols; c++) {
    const x = b.x + c * s;
    r.line(x, b.y + 3, x, b.y + b.height - 3, 0.8, gridCol);
  }
  for (let rw = 1; rw < rows; rw++) {
    const y = b.y + rw * s;
    r.line(b.x + 3, y, b.x + b.width - 3, y, 0.8, gridCol);
  }

  // Graduated scale ticks on all four brass frame rails (fine every 1, longer every 5).
  for (let c = 1; c < cols; c++) {
    const x = b.x + c * s;
    const major = c % 5 === 0;
    const len = major ? frameW * 0.78 : frameW * 0.42;
    const w = major ? 1.6 : 0.9;
    const col = major ? PAL.ivory : PAL.brassDark;
    r.line(x, b.y - len, x, b.y - 0.5, w, col);
    r.line(x, b.y + b.height + 0.5, x, b.y + b.height + len, w, col);
  }
  for (let rw = 1; rw < rows; rw++) {
    const y = b.y + rw * s;
    const major = rw % 5 === 0;
    const len = major ? frameW * 0.78 : frameW * 0.42;
    const w = major ? 1.6 : 0.9;
    const col = major ? PAL.ivory : PAL.brassDark;
    r.line(b.x - len, y, b.x - 0.5, y, w, col);
    r.line(b.x + b.width + 0.5, y, b.x + b.width + len, y, w, col);
  }

  // Four brass corner medallions with enamel cabochons.
  const mrCorner = Math.max(4.5, frameW * 0.78);
  for (let sx = 0; sx <= 1; sx++) {
    for (let sy = 0; sy <= 1; sy++) {
      const rx = b.x + (sx === 0 ? -frameW * 0.48 : b.width + frameW * 0.48);
      const ry = b.y + (sy === 0 ? -frameW * 0.48 : b.height + frameW * 0.48);
      r.circle(rx, ry, mrCorner, PAL.brassDark);
      r.circle(rx, ry, mrCorner * 0.78, PAL.brassBright);
      r.circle(rx, ry, mrCorner * 0.34, PAL.enamel);
    }
  }

  // Deterministic engraved brass star lines and dim inlaid stars of 3 sizes.
  const chart = buildStarChart(st.level);
  for (let i = 0; i < chart.links.length; i++) {
    const ln = chart.links[i];
    mapToScreen(layout, ln.x1, ln.y1, pA);
    mapToScreen(layout, ln.x2, ln.y2, pB);
    r.line(pA.x, pA.y, pB.x, pB.y, 0.9, PAL.starLine);
  }
  for (let i = 0; i < chart.stars.length; i++) {
    const sd = chart.stars[i];
    mapToScreen(layout, sd.x, sd.y, pA);
    if (sd.size === 0) {
      r.circle(pA.x, pA.y, Math.max(0.9, s * 0.026), PAL.starSmall);
    } else if (sd.size === 1) {
      r.circle(pA.x, pA.y, Math.max(1.3, s * 0.040), PAL.starMed);
    } else {
      const sr = Math.max(1.9, s * 0.056);
      r.circle(pA.x, pA.y, sr * 0.72, PAL.starBig);
      r.line(pA.x - sr * 1.35, pA.y, pA.x + sr * 1.35, pA.y, 0.8, PAL.starLine);
      r.line(pA.x, pA.y - sr * 1.35, pA.x, pA.y + sr * 1.35, 0.8, PAL.starLine);
    }
  }

  // Dust cloud sand trays first (flat on the slate).
  for (let i = 0; i < st.level.bodies.length; i++) {
    const body = st.level.bodies[i];
    if (body.kind !== 'dust') continue;
    mapToScreen(layout, body.x, body.y, pA);
    const rr = body.r * s;
    r.circle(pA.x, pA.y, rr + 2, PAL.brassDark);
    r.circle(pA.x, pA.y, rr, PAL.dustTray);
    r.circle(pA.x, pA.y, rr * 0.9, PAL.dustSand);
    r.circle(pA.x, pA.y, rr * 0.65, PAL.dustHi, optS1);
    r.circle(pA.x, pA.y, rr * 0.35, PAL.brassDark, optS1);
  }

  // Moon brass circular tracks and pivot pins.
  for (let i = 0; i < st.level.bodies.length; i++) {
    const body = st.level.bodies[i];
    if (body.kind !== 'moon') continue;
    mapToScreen(layout, body.cx, body.cy, pA);
    r.circle(pA.x, pA.y, body.orbitR * s, PAL.brassSoft, optS12);
    r.circle(pA.x, pA.y, 3.8, PAL.brassDark);
    r.circle(pA.x, pA.y, 1.8, PAL.brassBright);
  }

  // Three fine engraved pull circles around planets/ringed bodies, outward chevrons around dark stars.
  for (let i = 0; i < st.level.bodies.length; i++) {
    const body = st.level.bodies[i];
    if (body.kind === 'dust' || body.kind === 'moon') continue;
    mapToScreen(layout, body.x, body.y, pA);
    const rr = body.r * s;
    if (body.kind === 'dark') {
      r.circle(pA.x, pA.y, rr * 1.48, PAL.darkEdge, optS1);
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const base = rr * 1.38;
        const tip = rr * 1.92;
        r.line(pA.x + dx * tip, pA.y + dy * tip, pA.x + dx * base - dy * rr * 0.24, pA.y + dy * base + dx * rr * 0.24, 1.6, PAL.darkEdge);
        r.line(pA.x + dx * tip, pA.y + dy * tip, pA.x + dx * base + dy * rr * 0.24, pA.y + dy * base - dx * rr * 0.24, 1.6, PAL.darkEdge);
      }
    } else {
      r.circle(pA.x, pA.y, rr * 1.38, PAL.brassPullInner, optS1);
      r.circle(pA.x, pA.y, rr * 1.82, PAL.brassPullMid, optS1);
      r.circle(pA.x, pA.y, rr * 2.30, PAL.brassPullOuter, optS1);
    }
  }

  // Launch compass rose on the slate.
  mapToScreen(layout, st.level.launch.x, st.level.launch.y, pA);
  const lr = s * 0.58;
  r.circle(pA.x, pA.y, lr, PAL.brassDark, optS2);
  r.circle(pA.x, pA.y, lr - 1.6, PAL.brass, optS1);
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    const inner = k % 3 === 0 ? lr * 0.62 : lr * 0.80;
    r.line(pA.x + Math.cos(a) * inner, pA.y + Math.sin(a) * inner, pA.x + Math.cos(a) * lr, pA.y + Math.sin(a) * lr, 1.2, PAL.brassBright);
  }

  // Arrival ring: polished brass bezel with cobalt enamel edge and warm light within.
  mapToScreen(layout, st.level.target.x, st.level.target.y, pA);
  const tr = st.ringRadius * s;
  r.circle(pA.x, pA.y, tr * 1.48, PAL.enamelGlow, optHalo);
  r.circle(pA.x + 1.5, pA.y + 2.5, tr * 1.12, PAL.shadow);
  r.circle(pA.x, pA.y, tr * 1.12, PAL.brassDark);
  r.circle(pA.x, pA.y, tr * 1.08, PAL.brass);
  r.circle(pA.x, pA.y, tr * 0.87, PAL.enamel);
  r.circle(pA.x, pA.y, tr * 0.66, PAL.targetCore);
  r.circle(pA.x, pA.y, tr * 0.87, PAL.enamelBright, optS12);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    r.circle(pA.x + Math.cos(a) * (tr * 0.99), pA.y + Math.sin(a) * (tr * 0.99), Math.max(1.2, s * 0.045), PAL.brassBright);
  }

  // Previous try dotted track and launch arrow (strictly inside board).
  if (st.lastPath.length >= 2) {
    for (let i = 0; i < st.lastPath.length; i += 2) {
      const ux = st.lastPath[i];
      const uy = st.lastPath[i + 1];
      if (!inBoard(ux, uy)) continue;
      mapToScreen(layout, ux, uy, pA);
      r.circle(pA.x, pA.y, Math.max(1.2, s * 0.048), PAL.ivoryDim);
    }
  }
  if (st.lastLaunch) {
    drawVectorArrow(r, layout, st.level.launch.x, st.level.launch.y, st.lastLaunch, PAL.lastArrow, 1.8);
  }
  if (st.hintShown) {
    drawVectorArrow(r, layout, st.level.launch.x, st.level.launch.y, st.level.answer, PAL.hintArrow, 3.0);
  }

  // Aim preview dots taper smaller as they go (strictly inside board).
  if (st.phase === 'aim' && st.previewPath.length >= 2) {
    const nDots = st.previewPath.length / 2;
    for (let i = 0; i < st.previewPath.length; i += 2) {
      const ux = st.previewPath[i];
      const uy = st.previewPath[i + 1];
      if (!inBoard(ux, uy)) continue;
      mapToScreen(layout, ux, uy, pA);
      const t = (i / 2) / Math.max(1, nDots - 1);
      const rad = Math.max(1.1, (0.068 - t * 0.042) * s);
      const col = t < 0.35 ? PAL.aimNear : t < 0.72 ? PAL.aimMid : PAL.aimFar;
      r.circle(pA.x, pA.y, rad, col);
    }
  }

  // Live flight ivory pins (strictly inside board).
  if (st.phase !== 'aim' && st.livePathLen >= 2) {
    for (let i = 0; i < st.livePathLen; i += 2) {
      const ux = st.livePath[i];
      const uy = st.livePath[i + 1];
      if (!inBoard(ux, uy)) continue;
      mapToScreen(layout, ux, uy, pA);
      r.circle(pA.x + 1, pA.y + 1.5, Math.max(1.5, s * 0.062), PAL.shadow);
      r.circle(pA.x, pA.y, Math.max(1.3, s * 0.056), PAL.ivory);
    }
  }

  // Solid bodies drawn above tracks and pins.
  for (let i = 0; i < st.level.bodies.length; i++) {
    const body = st.level.bodies[i];
    if (body.kind === 'dust') continue;
    if (body.kind === 'moon') {
      const mp = moonPos(body, st.flightTime);
      mapToScreen(layout, mp.x, mp.y, pA);
      const mr = body.r * 1.04 * s;
      r.circle(pA.x + 2, pA.y + 3, mr, PAL.shadow);
      r.circle(pA.x, pA.y, mr, PAL.moonLo);
      r.circle(pA.x - mr * 0.06, pA.y - mr * 0.06, mr * 0.90, PAL.moon);
      r.circle(pA.x + mr * 0.24, pA.y + mr * 0.16, mr * 0.24, PAL.crater);
      r.circle(pA.x - mr * 0.28, pA.y - mr * 0.28, mr * 0.28, PAL.moonHi);
      r.circle(pA.x, pA.y, mr, PAL.brassDark, optS1);
    } else if (body.kind === 'dark') {
      mapToScreen(layout, body.x, body.y, pA);
      const dr = body.r * 1.03 * s;
      r.circle(pA.x + 2.5, pA.y + 3.5, dr * 1.04, PAL.shadow);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        r.line(pA.x, pA.y, pA.x + Math.cos(a) * dr * 1.15, pA.y + Math.sin(a) * dr * 1.15, 3.0, PAL.brass);
      }
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + 0.2;
        poly12[k * 2] = pA.x + Math.cos(a) * dr;
        poly12[k * 2 + 1] = pA.y + Math.sin(a) * dr;
      }
      r.poly(poly12, PAL.darkStar);
      poly6[0] = pA.x;
      poly6[1] = pA.y;
      poly6[2] = poly12[6];
      poly6[3] = poly12[7];
      poly6[4] = poly12[8];
      poly6[5] = poly12[9];
      r.poly(poly6, PAL.darkFacet);
      r.circle(pA.x, pA.y, dr * 0.34, PAL.darkEdge, optS1);
    } else {
      mapToScreen(layout, body.x, body.y, pA);
      const br = body.r * 1.04 * s;
      r.circle(pA.x + 2.5, pA.y + 3.5, br * 1.02, PAL.shadow);
      drawPlanetMarks2D(r, pA.x, pA.y, br, body.kind, body.matter, body.kind === 'ringed' ? body.ringTilt : 0);
    }
  }

  // Beacon lanterns.
  for (let i = 0; i < st.level.beacons.length; i++) {
    const bc = st.level.beacons[i];
    const lit = (st.collectedMask & (1 << i)) !== 0;
    mapToScreen(layout, bc.x, bc.y, pA);
    const br = Math.max(6.5, BEACON_RADIUS * s * 0.52);
    r.circle(pA.x, pA.y, br * 2.0, lit ? PAL.lanternLitHalo : PAL.lanternHalo, optHalo);
    r.circle(pA.x, pA.y, br, PAL.brassDark);
    r.circle(pA.x, pA.y, br * 0.72, lit ? PAL.lanternLit : PAL.lanternAmber);
    r.circle(pA.x, pA.y, br, PAL.brassBright, optS12);
  }

  // Real brass spring launcher at launch point.
  const launcherVec = st.phase === 'aim' ? st.aimLaunch : (st.lastLaunch ?? st.aimLaunch);
  drawSpringLauncher2D(r, layout, st.level.launch.x, st.level.launch.y, launcherVec, st.phase === 'aim');
  if (st.phase === 'aim') {
    drawVectorArrow(r, layout, st.level.launch.x, st.level.launch.y, st.aimLaunch, PAL.aimNear, 2.4);
  }

  // Polished steel marble with visible highlight (kept inside board).
  if (inBoard(st.craftX, st.craftY, 0.02)) {
    mapToScreen(layout, st.craftX, st.craftY, pA);
    const mr = Math.max(4.8, CRAFT_RADIUS * 1.15 * s);
    r.circle(pA.x + 1.5, pA.y + 2.2, mr, PAL.shadow);
    r.circle(pA.x, pA.y, mr, st.phase === 'lost' ? PAL.danger : PAL.steelLo);
    r.circle(pA.x - mr * 0.08, pA.y - mr * 0.08, mr * 0.88, st.phase === 'lost' ? PAL.danger : PAL.steel);
    r.circle(pA.x - mr * 0.30, pA.y - mr * 0.32, mr * 0.30, PAL.steelHi);
    r.circle(pA.x, pA.y, mr, PAL.brassDark, optS1);
  }
}

export function drawOverlay(r: Renderer, layout: Layout, st: DrawState) {
  const dark = r.theme.dark;
  const px = (r as Renderer & { pixels?: number }).pixels ?? 1;
  const fill = dark ? PAL.panelNight : PAL.panelDay;
  const edge = dark ? PAL.panelEdgeNight : PAL.panelEdgeDay;
  const ink = dark ? PAL.panelInkNight : PAL.panelInkDay;
  const sub = dark ? PAL.panelSubNight : PAL.panelSubDay;
  const sz = fontSize(layout.wide && layout.info.width < 160 ? 10.5 : 12.2, px);
  const szBig = fontSize(layout.wide && layout.info.width < 160 ? 12 : 13.5, px);
  const totalBeacons = st.level.beacons.length;
  let collected = 0;
  for (let i = 0; i < totalBeacons; i++) if ((st.collectedMask & (1 << i)) !== 0) collected++;
  const stageText = texts.stageLabel(st.levelIndex + 1, LEVELS_PER_CHAPTER);
  const shownTry = st.phase === 'aim' ? st.tries + 1 : Math.max(1, st.tries);
  const tryText = texts.tryNum(shownTry);
  const parText = texts.parLine(st.level.par);
  const inlineText = texts.tryInline(shownTry, st.level.par);
  const beaconText = `${collected}/${totalBeacons}`;
  const starText = `${st.starsEarned}`;

  const info = layout.info;
  if (!layout.wide) {
    // One thin counter line at y = 6..32 across the width: no side panels.
    r.rect(info.x, info.y, info.width, info.height, fill, optR6);
    r.rect(info.x, info.y, info.width, info.height, edge, optR6S);
    const cy = info.y + info.height / 2;
    const x1 = info.x + info.width * 0.19;
    const x2 = info.x + info.width * 0.53;
    const iconSz = Math.min(11, info.height * 0.42);
    r.text(stageText, x1, cy, sz, ink, optLbl);
    r.text(inlineText, x2, cy, sz, sub, optLbl);
    const btw = r.measureText(beaconText, sz, optLbl);
    const bxStart = info.x + info.width * 0.78 - (iconSz + 4 + btw) / 2;
    drawLampIcon(r, bxStart + iconSz * 0.45, cy, iconSz, edge, collected === totalBeacons);
    r.text(beaconText, bxStart + iconSz + 4, cy, sz, ink, optLeft);
    const stw = r.measureText(starText, sz, optLbl);
    const sxStart = info.x + info.width * 0.92 - (iconSz + 4 + stw) / 2;
    drawStarIcon(r, sxStart + iconSz * 0.45, cy, iconSz * 0.52, PAL.brassBright, edge);
    r.text(starText, sxStart + iconSz + 4, cy, sz, ink, optLeft);
  } else {
    r.rect(info.x, info.y, info.width, info.height, fill, optR8);
    r.rect(info.x, info.y, info.width, info.height, edge, optR8S);
    const icx = info.x + info.width / 2;
    if (info.height < 64) {
      const cy = info.y + info.height / 2;
      const wStage = r.measureText(stageText, sz, optLbl);
      const wTry = r.measureText(tryText, sz, optLbl);
      const wB = r.measureText(beaconText, sz, optLbl);
      const wS = r.measureText(starText, sz, optLbl);
      const iconSz = 10;
      const gap = 8;
      const totalW = wStage + gap + wTry + gap + iconSz + 3 + wB + gap + iconSz + 3 + wS;
      let cur = icx - totalW / 2;
      r.text(stageText, cur, cy, sz, ink, optLeft);
      cur += wStage + gap;
      r.text(tryText, cur, cy, sz, sub, optLeft);
      cur += wTry + gap;
      drawLampIcon(r, cur + iconSz * 0.45, cy, iconSz, edge, collected === totalBeacons);
      r.text(beaconText, cur + iconSz + 3, cy, sz, ink, optLeft);
      cur += iconSz + 3 + wB + gap;
      drawStarIcon(r, cur + iconSz * 0.45, cy, iconSz * 0.5, PAL.brassBright, edge);
      r.text(starText, cur + iconSz + 3, cy, sz, ink, optLeft);
    } else {
      const iconSz = Math.min(12, sz);
      r.text(texts.chapterTitle(st.chapter), icx, info.y + info.height * 0.16, sz, sub, optLbl);
      r.text(stageText, icx, info.y + info.height * 0.35, szBig, ink, optLbl);
      r.text(tryText, icx, info.y + info.height * 0.54, sz, sub, optLbl);
      r.text(parText, icx, info.y + info.height * 0.70, sz, sub, optLbl);
      const rowY = info.y + info.height * 0.86;
      const btw = r.measureText(beaconText, sz, optLbl);
      const stw = r.measureText(starText, sz, optLbl);
      const pairGap = 14;
      const pairW = iconSz + 4 + btw + pairGap + iconSz + 4 + stw;
      let cur = icx - pairW / 2;
      drawLampIcon(r, cur + iconSz * 0.45, rowY, iconSz, edge, collected === totalBeacons);
      r.text(beaconText, cur + iconSz + 4, rowY, sz, ink, optLeft);
      cur += iconSz + 4 + btw + pairGap;
      drawStarIcon(r, cur + iconSz * 0.45, rowY, iconSz * 0.52, PAL.brassBright, edge);
      r.text(starText, cur + iconSz + 4, rowY, sz, ink, optLeft);
    }
  }

  const readyLook = faceOf(r.theme, 'ready');
  for (let i = 0; i < BUTTON_IDS.length; i++) {
    const id = BUTTON_IDS[i];
    const btn = layout.buttons[id];
    const focused = st.btnFocus === id;
    const held = st.pressed === id;
    const look = focused ? 'strong' : id === 'hint' && st.hintsLeft <= 0 ? 'flat' : 'ready';
    const midY = drawButton(r, btn, look, held, focused, 11);
    const btnInk = look === 'strong' ? inkOf(r.theme, 'strong') : look === 'flat' ? inkOf(r.theme, 'flat') : readyLook.ink;
    const word = texts.buttons[id];
    const bsz = fontSize(layout.wide && btn.width < 70 ? 10.2 : layout.wide ? 12.2 : 13.5, px);
    const iconSize = btn.width < 70 ? 8 : btn.width < 110 ? 10 : 12;
    const iconGap = btn.width < 70 ? 3 : 5;
    const tw = r.measureText(word, bsz, optLbl);
    const startX = btn.x + (btn.width - (iconSize + iconGap + tw)) / 2;
    const labelY = id === 'hint' ? midY - 6 : midY;
    drawButtonIcon(r, id, startX + iconSize / 2, labelY, iconSize, btnInk);
    r.text(word, startX + iconSize + iconGap, labelY, bsz, btnInk, optLeft);
    if (id === 'hint') {
      // Three hint pips drawn right under the word inside the Hint button.
      const pipGap = btn.width < 70 ? 9 : 12;
      const pipR = btn.width < 70 ? 2.4 : 3.0;
      const pipY = midY + 11;
      const cx = btn.x + btn.width / 2;
      for (let p = 0; p < HINTS_PER_ROUND; p++) {
        const pxDot = cx + (p - 1) * pipGap;
        if (p < st.hintsLeft) r.circle(pxDot, pipY, pipR, btnInk);
        else r.circle(pxDot, pipY, pipR, btnInk, optS12);
      }
    }
  }
}
