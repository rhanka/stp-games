import { drawButton, faceOf, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import {
  BUTTON_IDS,
  type ButtonId,
  type Layout,
  mapScale,
  mapToScreen,
  type Pt,
  vecToScreen,
} from './layout';
import {
  BEACON_RADIUS,
  DT,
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

export const PAL = {
  oakNight: hex(0x281e15),
  oakDay: hex(0x4b3624),
  oakRimNight: hex(0x3a2b1d),
  oakRimDay: hex(0x63472e),
  slateNight: hex(0x182028),
  slateDay: hex(0x26323d),
  slateInnerNight: hex(0x1e2832),
  slateInnerDay: hex(0x2d3b47),
  gridNight: [0.68, 0.56, 0.32, 0.14] as Color,
  gridDay: [0.8, 0.68, 0.44, 0.18] as Color,
  brass: hex(0xb58d46),
  brassDark: hex(0x5c4622),
  brassBright: hex(0xe2c178),
  brassSoft: [0.82, 0.66, 0.34, 0.55] as Color,
  steel: hex(0xc7d2db),
  ivory: hex(0xf2e8d0),
  ivoryDim: hex(0xb8ad96),
  shadow: [0.03, 0.04, 0.06, 0.42] as Color,
  enamel: hex(0x2a76b0),
  enamelBright: hex(0x5bb2ec),
  enamelDark: hex(0x164166),
  enamelGlow: [0.24, 0.64, 0.92, 0.25] as Color,
  lanternAmber: hex(0xffd76e),
  lanternHalo: [1.0, 0.82, 0.36, 0.38] as Color,
  lanternLit: hex(0x74d494),
  lanternLitHalo: [0.36, 0.86, 0.54, 0.32] as Color,
  stone: hex(0x7e7a72),
  stoneHi: hex(0xa9a398),
  stoneLo: hex(0x4e4b45),
  glass: hex(0x366fa0),
  glassHi: hex(0x74b2e0),
  glassLo: hex(0x1d4060),
  copper: hex(0xb36c45),
  copperHi: hex(0xda976d),
  copperLo: hex(0x6e3d24),
  ivoryBody: hex(0xdad0b8),
  ivoryHi: hex(0xf5eedc),
  ivoryLo: hex(0x9b9079),
  moon: hex(0xc6cdda),
  moonHi: hex(0xeaf0f8),
  moonLo: hex(0x737c8b),
  darkStar: hex(0x15181f),
  darkFacet: hex(0x2c3340),
  darkEdge: hex(0x6f7b90),
  dustTray: hex(0x7c6848),
  dustSand: hex(0xa8916b),
  dustHi: hex(0xc6b086),
  hintArrow: [0.76, 0.92, 0.82, 0.82] as Color,
  lastArrow: [0.85, 0.78, 0.62, 0.58] as Color,
  aimLine: hex(0xe6c87a),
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
  livePath: readonly number[];
  btnFocus: ButtonId | null;
  pressed: ButtonId | null;
  time: number;
}

const optR6 = { radius: 6 };
const optR8 = { radius: 8 };
const optR12 = { radius: 12 };
const optR8S = { radius: 8, stroke: 1.8 };
const optR10S = { radius: 10, stroke: 2 };
const optS1 = { stroke: 1 };
const optS15 = { stroke: 1.5 };
const optS2 = { stroke: 2 };
const optS25 = { stroke: 2.5 };
const optS3 = { stroke: 3 };
const optS4 = { stroke: 4 };
const optHalo = { halo: true as const };
const optLbl = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'label' as const };

const pA: Pt = { x: 0, y: 0 };
const pB: Pt = { x: 0, y: 0 };
const poly6 = [0, 0, 0, 0, 0, 0];
const poly8 = [0, 0, 0, 0, 0, 0, 0, 0];
const poly12 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

function matterColors(m: Matter): readonly [Color, Color, Color] {
  if (m === 'glass') return [PAL.glass, PAL.glassHi, PAL.glassLo];
  if (m === 'copper') return [PAL.copper, PAL.copperHi, PAL.copperLo];
  if (m === 'ivory') return [PAL.ivoryBody, PAL.ivoryHi, PAL.ivoryLo];
  return [PAL.stone, PAL.stoneHi, PAL.stoneLo];
}

function drawVectorArrow(r: Renderer, layout: Layout, ux: number, uy: number, launch: Launch, color: Color, width: number) {
  const s = mapScale(layout);
  mapToScreen(layout, ux, uy, pA);
  const v = launchVelocity(launch);
  vecToScreen(layout, v.vx, v.vy, pB);
  const len = Math.hypot(pB.x, pB.y);
  if (len < 0.01) return;
  const nx = pB.x / len;
  const ny = pB.y / len;
  const reach = (0.45 + launch.force * 1.9) * s;
  const tx = pA.x + nx * reach;
  const ty = pA.y + ny * reach;
  r.line(pA.x + nx * s * 0.25, pA.y + ny * s * 0.25, tx, ty, width, color);
  const head = Math.max(6, s * 0.26);
  r.line(tx, ty, tx - nx * head + ny * head * 0.55, ty - ny * head - nx * head * 0.55, width, color);
  r.line(tx, ty, tx - nx * head - ny * head * 0.55, ty - ny * head + nx * head * 0.55, width, color);
}

function drawButtonIcon(r: Renderer, id: ButtonId, cx: number, cy: number, size: number, ink: Color) {
  const h = size * 0.45;
  if (id === 'hint') {
    r.circle(cx, cy - h * 0.12, h * 0.58, ink, optS15);
    r.line(cx - h * 0.28, cy + h * 0.7, cx + h * 0.28, cy + h * 0.7, 2, ink);
    r.line(cx, cy - h * 1.05, cx, cy - h * 0.75, 1.6, ink);
  } else {
    r.circle(cx, cy, h * 0.72, ink, optS15);
    r.line(cx + h * 0.15, cy - h * 0.72, cx + h * 0.65, cy - h * 0.95, 1.8, ink);
    r.line(cx + h * 0.15, cy - h * 0.72, cx + h * 0.55, cy - h * 0.28, 1.8, ink);
  }
}

export function drawOrrery2D(r: Renderer, layout: Layout, st: DrawState) {
  const dark = r.theme.dark;
  const s = mapScale(layout);
  const { board: b } = layout;

  r.clear(dark ? PAL.oakNight : PAL.oakDay);
  // Warm wooden rim framing the recessed dark slate orrery table.
  r.rect(b.x - 12, b.y - 12, b.width + 24, b.height + 24, dark ? PAL.oakRimNight : PAL.oakRimDay, optR12);
  r.rect(b.x - 6, b.y - 6, b.width + 12, b.height + 12, PAL.brassDark, optR8);
  r.rect(b.x - 4, b.y - 4, b.width + 8, b.height + 8, PAL.brass, optR8);
  r.rect(b.x, b.y, b.width, b.height, dark ? PAL.slateNight : PAL.slateDay, optR6);
  r.rect(b.x + 3, b.y + 3, b.width - 6, b.height - 6, dark ? PAL.slateInnerNight : PAL.slateInnerDay, optR6);

  // Subtle brass grid lines engraved in the slate.
  const gridCol = dark ? PAL.gridNight : PAL.gridDay;
  const cols = layout.wide ? 14 : 9;
  const rows = layout.wide ? 9 : 14;
  for (let c = 1; c < cols; c++) {
    const x = b.x + c * s;
    r.line(x, b.y + 4, x, b.y + b.height - 4, 1, gridCol);
  }
  for (let rw = 1; rw < rows; rw++) {
    const y = b.y + rw * s;
    r.line(b.x + 4, y, b.x + b.width - 4, y, 1, gridCol);
  }

  // Corner brass rivets.
  for (const sx of [0, 1]) {
    for (const sy of [0, 1]) {
      const rx = b.x + (sx === 0 ? 7 : b.width - 7);
      const ry = b.y + (sy === 0 ? 7 : b.height - 7);
      r.circle(rx, ry, 2.5, PAL.brassDark);
      r.circle(rx - 0.5, ry - 0.5, 1.4, PAL.brassBright);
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
    r.circle(pA.x, pA.y, body.orbitR * s, PAL.brassSoft, optS15);
    r.circle(pA.x, pA.y, 4, PAL.brassDark);
    r.circle(pA.x, pA.y, 2, PAL.brassBright);
  }

  // Puller inward rings and pusher outward chevrons etched around each body.
  for (let i = 0; i < st.level.bodies.length; i++) {
    const body = st.level.bodies[i];
    if (body.kind === 'dust') continue;
    if (body.kind === 'moon') continue;
    mapToScreen(layout, body.x, body.y, pA);
    const rr = body.r * s;
    if (body.kind === 'dark') {
      r.circle(pA.x, pA.y, rr * 1.65, PAL.darkEdge, optS1);
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const base = rr * 1.3;
        const tip = rr * 1.85;
        r.line(pA.x + dx * tip, pA.y + dy * tip, pA.x + dx * base - dy * rr * 0.24, pA.y + dy * base + dx * rr * 0.24, 1.5, PAL.darkEdge);
        r.line(pA.x + dx * tip, pA.y + dy * tip, pA.x + dx * base + dy * rr * 0.24, pA.y + dy * base - dx * rr * 0.24, 1.5, PAL.darkEdge);
      }
    } else {
      r.circle(pA.x, pA.y, rr * 1.5, PAL.brassSoft, optS1);
      if (body.kind === 'ringed') {
        r.circle(pA.x, pA.y, rr * 2.05, PAL.brassSoft, optS1);
      }
    }
  }

  // Launch ring compass rose on the slate.
  mapToScreen(layout, st.level.launch.x, st.level.launch.y, pA);
  const lr = s * 0.56;
  r.circle(pA.x, pA.y, lr, PAL.brassDark, optS3);
  r.circle(pA.x, pA.y, lr - 2, PAL.brass, optS15);
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    const inner = k % 3 === 0 ? lr * 0.62 : lr * 0.78;
    r.line(pA.x + Math.cos(a) * inner, pA.y + Math.sin(a) * inner, pA.x + Math.cos(a) * lr, pA.y + Math.sin(a) * lr, 1.3, PAL.brassBright);
  }

  // Arrival ring: thick blue enamel portal.
  mapToScreen(layout, st.level.target.x, st.level.target.y, pA);
  const tr = st.ringRadius * s;
  r.circle(pA.x, pA.y, tr * 1.38, PAL.enamelGlow, optHalo);
  r.circle(pA.x + 2, pA.y + 3, tr + 3, PAL.shadow, optS4);
  r.circle(pA.x, pA.y, tr + 4, PAL.brassDark, optS2);
  r.circle(pA.x, pA.y, tr, PAL.enamel, optS4);
  r.circle(pA.x, pA.y, Math.max(2, tr - 2.5), PAL.enamelBright, optS15);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    r.circle(pA.x + Math.cos(a) * (tr - 1), pA.y + Math.sin(a) * (tr - 1), 1.8, PAL.brassBright);
  }

  // Previous try dotted ivory-pin track and launch vector arrow.
  if (st.lastPath.length >= 2) {
    for (let i = 0; i < st.lastPath.length; i += 2) {
      mapToScreen(layout, st.lastPath[i], st.lastPath[i + 1], pA);
      r.circle(pA.x, pA.y, Math.max(1.5, s * 0.06), PAL.ivoryDim);
    }
  }
  if (st.lastLaunch) {
    drawVectorArrow(r, layout, st.level.launch.x, st.level.launch.y, st.lastLaunch, PAL.lastArrow, 2);
  }
  if (st.hintShown) {
    drawVectorArrow(r, layout, st.level.launch.x, st.level.launch.y, st.level.answer, PAL.hintArrow, 3.2);
  }

  // Live prediction arc while aiming.
  if (st.phase === 'aim' && st.previewPath.length >= 2) {
    for (let i = 0; i < st.previewPath.length; i += 2) {
      mapToScreen(layout, st.previewPath[i], st.previewPath[i + 1], pA);
      r.circle(pA.x, pA.y, Math.max(1.8, s * 0.07), PAL.aimLine);
    }
  }

  // Live flight ivory pins.
  if (st.phase !== 'aim' && st.livePath.length >= 2) {
    for (let i = 0; i < st.livePath.length; i += 2) {
      mapToScreen(layout, st.livePath[i], st.livePath[i + 1], pA);
      r.circle(pA.x + 1, pA.y + 1.5, Math.max(2, s * 0.075), PAL.shadow);
      r.circle(pA.x, pA.y, Math.max(1.8, s * 0.07), PAL.ivory);
    }
  }

  // Solid bodies drawn above tracks and pins.
  for (let i = 0; i < st.level.bodies.length; i++) {
    const body = st.level.bodies[i];
    if (body.kind === 'dust') continue;
    if (body.kind === 'moon') {
      const mp = moonPos(body, st.flightTime);
      mapToScreen(layout, mp.x, mp.y, pA);
      const mr = body.r * s;
      r.circle(pA.x + 2, pA.y + 3, mr, PAL.shadow);
      r.circle(pA.x, pA.y, mr, PAL.moonLo);
      r.circle(pA.x - mr * 0.08, pA.y - mr * 0.08, mr * 0.9, PAL.moon);
      r.circle(pA.x - mr * 0.3, pA.y - mr * 0.3, mr * 0.32, PAL.moonHi);
      r.circle(pA.x, pA.y, mr, PAL.brassDark, optS1);
    } else if (body.kind === 'dark') {
      mapToScreen(layout, body.x, body.y, pA);
      const dr = body.r * s;
      r.circle(pA.x + 3, pA.y + 4, dr * 1.05, PAL.shadow);
      // 4-prong brass claw beneath the dark faceted star.
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        r.line(pA.x, pA.y, pA.x + Math.cos(a) * dr * 1.18, pA.y + Math.sin(a) * dr * 1.18, 3.2, PAL.brass);
      }
      // Faceted hexagonal silhouette.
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
      r.circle(pA.x, pA.y, dr * 0.36, PAL.darkEdge, optS1);
    } else {
      mapToScreen(layout, body.x, body.y, pA);
      const br = body.r * s;
      const [base, hi, lo] = matterColors(body.matter);
      r.circle(pA.x + 3, pA.y + 4, br * 1.04, PAL.shadow);
      if (body.kind === 'ringed') {
        const ca = Math.cos(body.ringTilt);
        const sa = Math.sin(body.ringTilt);
        r.line(pA.x - ca * br * 1.72, pA.y - sa * br * 1.72, pA.x + ca * br * 1.72, pA.y + sa * br * 1.72, Math.max(5, br * 0.42), PAL.brassDark);
        r.line(pA.x - ca * br * 1.65, pA.y - sa * br * 1.65, pA.x + ca * br * 1.65, pA.y + sa * br * 1.65, Math.max(3, br * 0.24), PAL.ivory);
      }
      r.circle(pA.x, pA.y, br, lo);
      r.circle(pA.x - br * 0.08, pA.y - br * 0.08, br * 0.88, base);
      r.circle(pA.x - br * 0.32, pA.y - br * 0.32, br * 0.3, hi);
      r.circle(pA.x, pA.y, br, PAL.brassDark, optS15);
    }
  }

  // Beacon lanterns.
  for (let i = 0; i < st.level.beacons.length; i++) {
    const bc = st.level.beacons[i];
    const lit = (st.collectedMask & (1 << i)) !== 0;
    mapToScreen(layout, bc.x, bc.y, pA);
    const br = Math.max(7, BEACON_RADIUS * s * 0.55);
    r.circle(pA.x, pA.y, br * 2.1, lit ? PAL.lanternLitHalo : PAL.lanternHalo, optHalo);
    r.circle(pA.x, pA.y, br, PAL.brassDark);
    r.circle(pA.x, pA.y, br * 0.72, lit ? PAL.lanternLit : PAL.lanternAmber);
    r.circle(pA.x, pA.y, br, PAL.brassBright, optS15);
  }

  // Craft dart and pull-back aim vector.
  if (st.phase === 'aim') {
    drawVectorArrow(r, layout, st.level.launch.x, st.level.launch.y, st.aimLaunch, PAL.aimLine, 2.8);
  }
  mapToScreen(layout, st.craftX, st.craftY, pA);
  let dirX = st.craftVx;
  let dirY = st.craftVy;
  if (st.phase === 'aim') {
    const av = launchVelocity(st.aimLaunch);
    dirX = av.vx;
    dirY = av.vy;
  }
  vecToScreen(layout, dirX, dirY, pB);
  const dLen = Math.hypot(pB.x, pB.y) || 1;
  const fx = pB.x / dLen;
  const fy = pB.y / dLen;
  const px = -fy;
  const py = fx;
  const dartLen = Math.max(10, s * 0.44);
  const dartW = Math.max(4.5, s * 0.19);
  poly8[0] = pA.x + fx * dartLen * 1.15;
  poly8[1] = pA.y + fy * dartLen * 1.15;
  poly8[2] = pA.x - fx * dartLen * 0.45 + px * dartW;
  poly8[3] = pA.y - fy * dartLen * 0.45 + py * dartW;
  poly8[4] = pA.x - fx * dartLen * 0.18;
  poly8[5] = pA.y - fy * dartLen * 0.18;
  poly8[6] = pA.x - fx * dartLen * 0.45 - px * dartW;
  poly8[7] = pA.y - fy * dartLen * 0.45 - py * dartW;
  r.poly(poly8, st.phase === 'lost' ? PAL.danger : PAL.brassBright);
  r.line(pA.x + fx * dartLen * 0.5, pA.y + fy * dartLen * 0.5, pA.x + fx * dartLen * 1.15, pA.y + fy * dartLen * 1.15, 2.2, PAL.steel);
  r.circle(pA.x, pA.y, 2.2, PAL.brassDark);
  void DT;
}

export function drawOverlay(r: Renderer, layout: Layout, st: DrawState) {
  const dark = r.theme.dark;
  const px = r.pixels ?? 1;
  const fill = dark ? PAL.panelNight : PAL.panelDay;
  const edge = dark ? PAL.panelEdgeNight : PAL.panelEdgeDay;
  const ink = dark ? PAL.panelInkNight : PAL.panelInkDay;
  const sub = dark ? PAL.panelSubNight : PAL.panelSubDay;
  const sz = fontSize(12.2, px);
  const szBig = fontSize(14, px);
  const totalBeacons = st.level.beacons.length;
  let collected = 0;
  for (let i = 0; i < totalBeacons; i++) if ((st.collectedMask & (1 << i)) !== 0) collected++;

  if (!layout.wide) {
    // Narrow side brass plaques beside the 9:14 table.
    const lt = layout.leftTag;
    const rt = layout.rightTag;
    r.rect(lt.x, lt.y, lt.width, lt.height, fill, optR8);
    r.rect(lt.x, lt.y, lt.width, lt.height, edge, optR8S);
    const lcx = lt.x + lt.width / 2;
    r.text(`Ch.${st.chapter}`, lcx, lt.y + 34, sz, sub, optLbl);
    r.text(`${st.levelIndex + 1}/${LEVELS_PER_CHAPTER}`, lcx, lt.y + 58, szBig, ink, optLbl);
    r.text(texts.parLabel, lcx, lt.y + 114, sz, sub, optLbl);
    r.text(`${st.level.par}`, lcx, lt.y + 138, szBig, ink, optLbl);
    r.text(texts.tryLabel, lcx, lt.y + 194, sz, sub, optLbl);
    r.text(`${st.tries}`, lcx, lt.y + 218, szBig, ink, optLbl);

    r.rect(rt.x, rt.y, rt.width, rt.height, fill, optR8);
    r.rect(rt.x, rt.y, rt.width, rt.height, edge, optR8S);
    const rcx = rt.x + rt.width / 2;
    r.text(texts.beaconLabel, rcx, rt.y + 34, sz, sub, optLbl);
    r.text(`${collected}/${totalBeacons}`, rcx, rt.y + 58, szBig, ink, optLbl);
    r.text(texts.starLabel, rcx, rt.y + 114, sz, sub, optLbl);
    r.text(`${st.starsEarned}`, rcx, rt.y + 138, szBig, ink, optLbl);
    r.text(texts.hintLabel, rcx, rt.y + 194, sz, sub, optLbl);
    r.text(`${st.hintsLeft}`, rcx, rt.y + 218, szBig, ink, optLbl);
  } else {
    const info = layout.info;
    r.rect(info.x, info.y, info.width, info.height, fill, optR8);
    r.rect(info.x, info.y, info.width, info.height, edge, optR8S);
    const icx = info.x + info.width / 2;
    if (info.height < 64) {
      r.text(`${texts.chapterShort(st.chapter, st.levelIndex + 1, LEVELS_PER_CHAPTER)}  ${collected}/${totalBeacons}  ${st.starsEarned}`, icx, info.y + info.height / 2, sz, ink, optLbl);
    } else if (info.width >= 150) {
      r.text(texts.chapterShort(st.chapter, st.levelIndex + 1, LEVELS_PER_CHAPTER), icx, info.y + 28, szBig, ink, optLbl);
      r.text(`${texts.parLabel} ${st.level.par}  ${texts.tryLabel} ${st.tries}`, icx, info.y + 62, sz, sub, optLbl);
      r.text(`${texts.beaconLabel} ${collected}/${totalBeacons}  ${texts.hintLabel} ${st.hintsLeft}`, icx, info.y + 92, sz, ink, optLbl);
      r.text(`${texts.starLabel} ${st.starsEarned}`, icx, info.y + 122, szBig, ink, optLbl);
    } else {
      r.text(`${st.chapter}:${st.levelIndex + 1}/${LEVELS_PER_CHAPTER}`, icx, info.y + 22, sz, ink, optLbl);
      r.text(`${texts.tryLabel} ${st.tries}/${st.level.par}`, icx, info.y + 46, sz, sub, optLbl);
      r.text(`${texts.beaconLabel} ${collected}/${totalBeacons}`, icx, info.y + 70, sz, ink, optLbl);
      r.text(`${texts.starLabel} ${st.starsEarned}`, icx, info.y + 94, sz, ink, optLbl);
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
    const bsz = fontSize(layout.wide ? 12.2 : 13.5, px);
    const iconSize = btn.width < 104 ? 10 : 12;
    const iconGap = 5;
    const tw = r.measureText(word, bsz, optLbl);
    const startX = btn.x + (btn.width - (iconSize + iconGap + tw)) / 2;
    drawButtonIcon(r, id, startX + iconSize / 2, midY, iconSize, btnInk);
    r.text(word, startX + iconSize + iconGap, midY, bsz, btnInk, optLeft);
  }
  void optR10S;
}
