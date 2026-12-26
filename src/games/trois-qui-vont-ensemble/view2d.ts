import { drawButton, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { type ButtonId, type Layout, type MutableRect, slotRectInto } from './layout';
import { enamelOf, hangerOf, metalOf, shapeOf } from './rules';
import { texts } from './texts';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color): number => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const P = {
  tableDay: hex(0x6d4528), tableGrainDay: hex(0x5d3920), tableHiDay: hex(0x7d5130),
  tableNight: hex(0x2a1a10), tableGrainNight: hex(0x21130b), tableHiNight: hex(0x352216),
  frameDark: hex(0x321c0f), frameMid: hex(0x5c361e), frameHi: hex(0x7f4f2d),
  velvetDay: hex(0x3c1824), velvetDeepDay: hex(0x280e17), velvetEdgeDay: hex(0x582536),
  velvetNight: hex(0x2e111b), velvetDeepNight: hex(0x1b0910), velvetEdgeNight: hex(0x451c29),
  cornerBrass: hex(0xd19f47), cornerShade: hex(0x785016), cornerHi: hex(0xf6da8e),
  shadow: [0.05, 0.02, 0.03, 0.48] as Color,
  slotWell: [0.06, 0.02, 0.04, 0.34] as Color,
  // Metals: polished gold (beaded), sterling silver (smooth), dark blued steel (notched, #3f5f8a brightest).
  metals: [hex(0xd9a53b), hex(0xdce2e9), hex(0x2b4263)] as readonly Color[],
  metalRims: [hex(0x7a5112), hex(0x788290), hex(0x162438)] as readonly Color[],
  metalFields: [hex(0xb88626), hex(0xbec6d1), hex(0x20344f)] as readonly Color[],
  metalHis: [hex(0xffe59b), hex(0xffffff), hex(0x3f5f8a)] as readonly Color[],
  // Deep fired vitreous enamel: midnight sapphire, indigo slate, obsidian navy.
  enamelBg: [hex(0x14223a), hex(0x1a2133), hex(0x1c212c)] as readonly Color[],
  // Relief inlay: warm ivory (star), bright ivory (moon), polished gold (sun).
  enamelGlow: [hex(0xf8f0dc), hex(0xf2efe6), hex(0xf0c95e)] as readonly Color[],
  enamelShade: [0.02, 0.02, 0.05, 0.42] as Color,
  enamelShine: [1, 1, 1, 0.42] as Color,
  enamelGlint: [1, 1, 1, 0.72] as Color,
  hintHalo: [0.35, 0.9, 0.62, 0.42] as Color,
  hintRing: hex(0x69e29c),
  goodHalo: [1.0, 0.85, 0.38, 0.58] as Color,
  goodRing: hex(0xffd966),
  badRing: hex(0xf06b57),
  focusHalo: hex(0x1d130d),
  focusLine: hex(0xfff7e2),
  inkDark: hex(0x2c1a0f),
  pipOn: hex(0x8a4b0c),
  pipOff: [0.55, 0.42, 0.25, 0.35] as Color,
  white: hex(0xffffff),
};

export type AnimPhase = 'idle' | 'good' | 'bad' | 'refill';

export interface Flight {
  readonly slot: number;
  readonly nest: number;
  readonly toNest: boolean;
  t: number;
}

export interface DrawState {
  tray: readonly number[];
  traySize: 9 | 12;
  features: 3 | 4;
  selected: readonly number[];
  hintLit: readonly number[];
  hintsLeft: number;
  cursor: number;
  pressed: ButtonId | null;
  phase: AnimPhase;
  phaseT: number;
  flights: readonly Flight[];
  refillSlots: readonly number[];
  time: number;
  won: boolean;
}

const optR = { radius: 0 };
const optRS = { radius: 0, stroke: 0 };
const optS = { stroke: 0 };
const optH = { halo: true as const };
const optLbl = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };

// 144 samples around (double the 72 minimum): 6 samples per lobe/notch for silky scalloped gold, smooth silver, crisp machined steel.
export function buildOutline2D(shape: number, metal: number): readonly [number, number][] {
  const n = 144;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let x = Math.cos(a), y = Math.sin(a);
    if (shape === 0) {
      // Teardrop: full rounded belly below, gracefully tapered jeweller's point above.
      const top = Math.max(0, y);
      x *= 0.86 * (1 - 0.54 * top * top);
      y = y > 0 ? y * 1.08 : y * 0.86;
    } else if (shape === 1) {
      x *= 0.88;
      y *= 0.88;
    } else {
      // Heraldic heater shield: strictly convex arched crown, crisp shoulders, smooth taper to tip (no collinear points).
      const c = Math.abs(x);
      let far: number;
      if (y >= 0) {
        far = 0.84 / (c ** 4 + (y / 0.98) ** 4) ** 0.25;
      } else {
        const d = -y / 1.04;
        const b = c / 0.84 + 0.35 * d;
        far = 2 / (b + Math.sqrt(b * b + 2.6 * d * d));
      }
      x *= far;
      y *= far;
    }
    if (metal === 0) {
      // 24 regular rounded scallop lobes matching the 24 rim beads.
      const lobe = 1 + 0.036 * Math.cos(24 * a);
      x *= lobe;
      y *= lobe;
    } else if (metal === 2) {
      // 24 clean regular flat-topped machined notches.
      const s = Math.sin(24 * a) * 2.2;
      const notch = 1 + 0.048 * (s < -1 ? -1 : s > 1 ? 1 : s);
      x *= notch;
      y *= notch;
    }
    pts.push([x, y]);
  }
  return pts;
}

// Shared clean single-plate inlay outlines (y up, scaled to sit inside the 60% radius enamel dome).
export const STAR_PTS: readonly [number, number][] = Array.from({ length: 12 }, (_, i) => {
  const a = Math.PI / 2 + (i * Math.PI) / 6;
  const r = i % 2 === 0 ? 0.355 : 0.355 / Math.sqrt(3);
  return [Math.cos(a) * r, Math.sin(a) * r];
});

const CRESCENT_OUT: [number, number][] = [];
const CRESCENT_IN: [number, number][] = [];

export const CRESCENT_PTS: readonly [number, number][] = (() => {
  const R = 0.34, rIn = 0.27, d = 0.18;
  const xInt = (R * R - rIn * rIn + d * d) / (2 * d);
  const yInt = Math.sqrt(R * R - xInt * xInt);
  const aOut = Math.atan2(yInt, xInt);
  const aIn = Math.atan2(yInt, xInt - d);
  const tilt = 0.42;
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  // Nudge visual centroid to the dome centre, then tilt so the crescent opens upper-right.
  const place = (x: number, y: number): [number, number] => {
    const sx = x + 0.04;
    return [sx * ct - y * st, sx * st + y * ct];
  };
  const outSteps = 20, inSteps = 16;
  const pts: [number, number][] = [];
  for (let i = 0; i <= outSteps; i++) {
    const a = aOut + ((Math.PI * 2 - 2 * aOut) * i) / outSteps;
    const b = aIn + ((Math.PI * 2 - 2 * aIn) * i) / outSteps;
    const op = place(Math.cos(a) * R, Math.sin(a) * R);
    CRESCENT_OUT.push(op);
    CRESCENT_IN.push(place(d + Math.cos(b) * rIn, Math.sin(b) * rIn));
    pts.push(op);
  }
  for (let i = 1; i < inSteps; i++) {
    const a = Math.PI * 2 - aIn - ((Math.PI * 2 - 2 * aIn) * i) / inSteps;
    pts.push(place(d + Math.cos(a) * rIn, Math.sin(a) * rIn));
  }
  return pts;
})();

export const SUN_PTS: readonly [number, number][] = (() => {
  const pts: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    pts.push([Math.cos(a - Math.PI / 8) * 0.178, Math.sin(a - Math.PI / 8) * 0.178]);
    pts.push([Math.cos(a - 0.16) * 0.184, Math.sin(a - 0.16) * 0.184]);
    pts.push([Math.cos(a - 0.045) * 0.355, Math.sin(a - 0.045) * 0.355]);
    pts.push([Math.cos(a + 0.045) * 0.355, Math.sin(a + 0.045) * 0.355]);
    pts.push([Math.cos(a + 0.16) * 0.184, Math.sin(a + 0.16) * 0.184]);
  }
  return pts;
})();

const OUTLINES: readonly (readonly [number, number][])[] = Array.from({ length: 9 }, (_, i) =>
  buildOutline2D(i % 3, Math.floor(i / 3)),
);
const POLY_BUF: number[] = Array<number>(288).fill(0);
const STAR_BUF: number[] = Array<number>((STAR_PTS.length + 2) * 2).fill(0);
const SUN_BUF: number[] = Array<number>((SUN_PTS.length + 2) * 2).fill(0);
const TRI_BUF: number[] = [0, 0, 0, 0, 0, 0];
const TMP_RECT: MutableRect = { x: 0, y: 0, width: 0, height: 0 };
const FLYING: boolean[] = Array<boolean>(12).fill(false);
const HINTS_TXT = ['0', '1', '2', '3'];
const CORNER_SIGNS: readonly (readonly [number, number])[] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

function writePoly(cx: number, cy: number, rad: number, pts: readonly [number, number][], buf = POLY_BUF): number[] {
  for (let i = 0; i < pts.length; i++) {
    buf[i * 2] = cx + pts[i][0] * rad;
    buf[i * 2 + 1] = cy - pts[i][1] * rad;
  }
  return buf;
}

function writeFan(cx: number, cy: number, rad: number, pts: readonly [number, number][], buf: number[]): number[] {
  buf[0] = cx;
  buf[1] = cy;
  for (let i = 0; i < pts.length; i++) {
    buf[(i + 1) * 2] = cx + pts[i][0] * rad;
    buf[(i + 1) * 2 + 1] = cy - pts[i][1] * rad;
  }
  const end = (pts.length + 1) * 2;
  buf[end] = cx + pts[0][0] * rad;
  buf[end + 1] = cy - pts[0][1] * rad;
  return buf;
}

function drawTri(r: Renderer, cx: number, cy: number, rad: number, a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], color: Color) {
  TRI_BUF[0] = cx + a[0] * rad; TRI_BUF[1] = cy - a[1] * rad;
  TRI_BUF[2] = cx + b[0] * rad; TRI_BUF[3] = cy - b[1] * rad;
  TRI_BUF[4] = cx + c[0] * rad; TRI_BUF[5] = cy - c[1] * rad;
  r.poly(TRI_BUF, color);
}

function drawMotif2D(r: Renderer, en: number, cx: number, cy: number, rad: number, color: Color) {
  if (en === 0) {
    r.poly(writeFan(cx, cy, rad, STAR_PTS, STAR_BUF), color);
  } else if (en === 1) {
    const last = CRESCENT_OUT.length - 1;
    for (let i = 0; i < last; i++) {
      const o0 = CRESCENT_OUT[i], o1 = CRESCENT_OUT[i + 1];
      const i0 = CRESCENT_IN[i], i1 = CRESCENT_IN[i + 1];
      if (i < last - 1) drawTri(r, cx, cy, rad, o0, o1, i1, color);
      if (i > 0) drawTri(r, cx, cy, rad, o0, i1, i0, color);
    }
  } else {
    r.poly(writeFan(cx, cy, rad, SUN_PTS, SUN_BUF), color);
  }
}

export function easeOut(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return 1 - (1 - c) * (1 - c);
}

export function drawPendant2D(r: Renderer, id: number, cx: number, cy: number, rad: number, features: 3 | 4, lifted = 0, dark = false) {
  const sh = shapeOf(id), mt = metalOf(id), en = enamelOf(id), hg = hangerOf(id);
  const pts = OUTLINES[sh + mt * 3];
  const basePts = OUTLINES[sh + 3];
  const offY = features === 4 ? rad * 0.14 : 0;
  const py = cy + offY - lifted * 5;
  const pRad = rad * (1 + lifted * 0.08);
  const depth = Math.max(3, pRad * 0.11);
  // Clear soft contact shadow.
  r.poly(writePoly(cx + 2 + lifted * 3, py + depth + 2.5 + lifted * 6, pRad * 1.03, pts), P.shadow);
  // Hanger at top (Difficile only).
  if (features === 4) {
    const hy = py - pRad * 1.06;
    const hr = pRad * 0.25;
    if (hg === 0) {
      optS.stroke = Math.max(2.6, pRad * 0.13);
      r.circle(cx, hy + 1, hr, P.metalRims[mt], optS);
      optS.stroke = Math.max(1.6, pRad * 0.08);
      r.circle(cx, hy, hr, P.metals[mt], optS);
      optS.stroke = Math.max(0.8, pRad * 0.03);
      r.circle(cx - 0.5, hy - 0.8, hr, P.metalHis[mt], optS);
    } else if (hg === 1) {
      const lx = pRad * 0.28;
      optR.radius = hr * 0.7;
      r.rect(cx - lx - hr * 0.9, hy - hr * 0.55, hr * 1.25, hr * 1.1, P.metalRims[mt], optR);
      r.rect(cx + lx - hr * 0.35, hy - hr * 0.55, hr * 1.25, hr * 1.1, P.metalRims[mt], optR);
      r.rect(cx - lx - hr * 0.85, hy - hr * 0.65, hr * 1.15, hr * 0.95, P.metals[mt], optR);
      r.rect(cx + lx - hr * 0.3, hy - hr * 0.65, hr * 1.15, hr * 0.95, P.metals[mt], optR);
      r.circle(cx, hy - 0.5, hr * 0.42, P.metalHis[mt]);
    } else {
      optR.radius = hr * 0.62;
      optRS.radius = hr * 0.62;
      optRS.stroke = Math.max(2.5, pRad * 0.11);
      r.rect(cx - hr * 0.56, hy - hr * 1.05, hr * 1.12, hr * 1.9, P.metalRims[mt], optRS);
      optRS.stroke = Math.max(1.5, pRad * 0.07);
      r.rect(cx - hr * 0.56, hy - hr * 1.12, hr * 1.12, hr * 1.9, P.metals[mt], optRS);
    }
  }
  // Thick metal edge, wide rounded bevel, raised rim, and slightly hollow field.
  r.poly(writePoly(cx, py + depth, pRad, pts), P.metalRims[mt]);
  r.poly(writePoly(cx, py + depth * 0.48, pRad, pts), P.metalRims[mt]);
  r.poly(writePoly(cx, py, pRad, pts), P.metals[mt]);
  r.poly(writePoly(cx - pRad * 0.04, py - pRad * 0.04, pRad * 0.91, pts), P.metalHis[mt]);
  r.poly(writePoly(cx, py, pRad * 0.86, basePts), P.metals[mt]);
  r.poly(writePoly(cx, py + 0.5, pRad * 0.79, basePts), P.metalRims[mt]);
  r.poly(writePoly(cx, py + 1.2, pRad * 0.76, basePts), P.metalFields[mt]);
  // Gold: 24 regular round beads evenly spaced along the scalloped rim.
  if (mt === 0) {
    const br = Math.max(1.6, pRad * 0.052);
    for (let i = 0; i < 24; i++) {
      const pt = pts[i * 6];
      const bx = cx + pt[0] * pRad * 0.925;
      const by = py - pt[1] * pRad * 0.925;
      r.circle(bx, by + br * 0.25, br, P.metalRims[0]);
      r.circle(bx, by, br * 0.92, P.metals[0]);
      r.circle(bx - br * 0.28, by - br * 0.28, br * 0.36, P.metalHis[0]);
    }
  }
  // Raised metal bezel collar and 60% radius glossy dark enamel cabochon.
  const er = pRad * 0.53;
  const ey = sh === 0 ? py + pRad * 0.12 : sh === 2 ? py - pRad * 0.06 : py;
  r.circle(cx, ey + 1.2, er * 1.14, P.metalRims[mt]);
  r.circle(cx - 0.5, ey - 0.5, er * 1.11, P.metalHis[mt]);
  r.circle(cx, ey, er * 1.07, P.metals[mt]);
  r.circle(cx, ey, er, P.enamelBg[en]);
  // Glossy dome highlight and tiny pinpoint glint.
  r.circle(cx - er * 0.32, ey - er * 0.34, er * 0.34, P.enamelShine);
  r.circle(cx - er * 0.4, ey - er * 0.42, er * 0.14, P.enamelGlint);
  // Engraved relief inlay: single clean star, crescent, or 8-ray sun.
  drawMotif2D(r, en, cx + 0.5, ey + 1.3, pRad, P.enamelShade);
  drawMotif2D(r, en, cx, ey, pRad, P.enamelGlow[en]);
  if (dark && mt === 2) {
    optS.stroke = 1.2;
    r.circle(cx, ey, er * 1.11, P.metalHis[2], optS);
  }
}

export function drawTray2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const { width: W, height: H, tray, velvet, nests } = layout;
  // Warm walnut table with plank seams and subtle grain bands.
  r.clear(dark ? P.tableNight : P.tableDay);
  const plankH = 74;
  for (let y = 0; y < H; y += plankH) {
    r.rect(0, y, W, 2, dark ? P.tableGrainNight : P.tableGrainDay);
    r.rect(0, y + 18, W, 5, dark ? P.tableHiNight : P.tableHiDay);
    r.rect(0, y + 48, W, 4, dark ? P.tableGrainNight : P.tableGrainDay);
  }
  // Soft shadow under tray.
  optR.radius = 16;
  r.rect(tray.x + 3, tray.y + 7, tray.width, tray.height, P.shadow, optR);
  // Rounded walnut outer frame with bevel layers.
  optR.radius = 16;
  r.rect(tray.x, tray.y, tray.width, tray.height, P.frameDark, optR);
  optR.radius = 14;
  r.rect(tray.x + 2, tray.y + 1, tray.width - 4, tray.height - 5, P.frameMid, optR);
  optR.radius = 12;
  r.rect(tray.x + 5, tray.y + 3, tray.width - 10, tray.height - 9, P.frameHi, optR);
  // Inner brass trim lip framing the deep velvet bed.
  optR.radius = 8;
  r.rect(velvet.x - 2, velvet.y - 2, velvet.width + 4, velvet.height + 4, P.cornerBrass, optR);
  optR.radius = 6;
  r.rect(velvet.x - 0.5, velvet.y - 0.5, velvet.width + 1, velvet.height + 1, dark ? P.velvetDeepNight : P.velvetDeepDay, optR);
  r.rect(velvet.x, velvet.y, velvet.width, velvet.height, dark ? P.velvetNight : P.velvetDay, optR);
  // Soft rounded brass corner brackets with domed rivet pins.
  const cw = 20, ct = 5.5;
  optR.radius = 2.5;
  for (const [sx, sy] of CORNER_SIGNS) {
    const px = sx < 0 ? tray.x + 1 : tray.x + tray.width - 1 - cw;
    const py = sy < 0 ? tray.y + 1 : tray.y + tray.height - 1 - ct;
    const vx = sx < 0 ? tray.x + 1 : tray.x + tray.width - 1 - ct;
    const vy = sy < 0 ? tray.y + 1 : tray.y + tray.height - 1 - cw;
    r.rect(px, py + 0.8, cw, ct, P.cornerShade, optR);
    r.rect(vx, vy + 0.8, ct, cw, P.cornerShade, optR);
    r.rect(px, py, cw, ct, P.cornerBrass, optR);
    r.rect(vx, vy, ct, cw, P.cornerBrass, optR);
    const rx = sx < 0 ? tray.x + 3.8 : tray.x + tray.width - 3.8;
    const ry = sy < 0 ? tray.y + 3.8 : tray.y + tray.height - 3.8;
    r.circle(rx, ry, 2.2, P.cornerHi);
  }
  // Three turned brass dishes with deep velvet liners.
  for (let i = 0; i < 3; i++) {
    const n = nests[i];
    const ncx = n.x + n.width / 2, ncy = n.y + n.height / 2;
    const nr = Math.min(n.width, n.height) * 0.46;
    r.circle(ncx + 1, ncy + 2.5, nr + 3, P.shadow);
    r.circle(ncx, ncy + 0.8, nr + 2.2, P.cornerShade);
    r.circle(ncx, ncy, nr + 1.6, P.cornerBrass);
    optS.stroke = 1.4;
    r.circle(ncx - 0.5, ncy - 0.5, nr + 0.8, P.cornerHi, optS);
    r.circle(ncx, ncy, nr - 2.2, dark ? P.velvetDeepNight : P.velvetDeepDay);
    if (s.phase === 'good') r.circle(ncx, ncy, nr * 1.18, P.goodHalo, optH);
    else if (s.phase === 'bad') {
      optS.stroke = 2.8;
      r.circle(ncx, ncy, nr + 2.5, P.badRing, optS);
    }
  }
  // Track flying slots without allocating.
  for (let i = 0; i < 12; i++) FLYING[i] = false;
  for (let i = 0; i < s.flights.length; i++) FLYING[s.flights[i].slot] = true;
  const pulse = r.reducedMotion ? 0 : Math.sin(s.time * 5) * 0.04;
  for (let i = 0; i < s.traySize; i++) {
    const sr = slotRectInto(layout, s.traySize, i, TMP_RECT);
    const cx = sr.x + sr.width / 2, cy = sr.y + sr.height / 2;
    const rad = Math.min(sr.width, sr.height) * (s.features === 4 ? 0.36 : 0.41);
    const inSel = s.selected.includes(i);
    const inHint = s.hintLit.includes(i);
    const isRefill = s.phase === 'refill' && s.refillSlots.includes(i);
    r.circle(cx, cy, rad * 0.88, P.slotWell);
    if (inHint && !inSel) {
      r.circle(cx, cy, rad * (1.28 + pulse), P.hintHalo, optH);
      optS.stroke = 3;
      r.circle(cx, cy, rad * 1.08, P.hintRing, optS);
    }
    if (inSel || FLYING[i]) continue;
    if (isRefill) {
      const k = r.reducedMotion ? 1 : easeOut(s.phaseT);
      r.opacity(k);
      drawPendant2D(r, s.tray[i], cx, cy - (1 - k) * 14, rad * (0.85 + 0.15 * k), s.features, 0, dark);
      r.opacity(1);
    } else {
      drawPendant2D(r, s.tray[i], cx, cy, rad, s.features, 0, dark);
    }
  }
  // Stationary selected pendants inside dishes.
  for (let ni = 0; ni < s.selected.length; ni++) {
    const slot = s.selected[ni];
    if (FLYING[slot]) continue;
    const n = nests[ni];
    const ncx = n.x + n.width / 2, ncy = n.y + n.height / 2;
    const nr = Math.min(n.width, n.height) * (s.features === 4 ? 0.34 : 0.38);
    if (s.phase === 'good') {
      const k = r.reducedMotion ? 1 : 1 - Math.max(0, (s.phaseT - 0.5) * 2);
      r.opacity(k);
      drawPendant2D(r, s.tray[slot], ncx, ncy, nr * (1 + (r.reducedMotion ? 0 : s.phaseT * 0.1)), s.features, 0.3, dark);
      r.opacity(1);
    } else {
      drawPendant2D(r, s.tray[slot], ncx, ncy, nr, s.features, 0, dark);
    }
  }
  // Active flights between tray slots and dishes.
  for (let i = 0; i < s.flights.length; i++) {
    const fl = s.flights[i];
    const sr = slotRectInto(layout, s.traySize, fl.slot, TMP_RECT);
    const n = nests[fl.nest];
    const ax = sr.x + sr.width / 2, ay = sr.y + sr.height / 2;
    const bx = n.x + n.width / 2, by = n.y + n.height / 2;
    const ar = Math.min(sr.width, sr.height) * (s.features === 4 ? 0.36 : 0.41);
    const br = Math.min(n.width, n.height) * (s.features === 4 ? 0.34 : 0.38);
    if (r.reducedMotion) {
      const k = easeOut(fl.t);
      const tx = fl.toNest ? bx : ax, ty = fl.toNest ? by : ay, tr = fl.toNest ? br : ar;
      r.opacity(k);
      drawPendant2D(r, s.tray[fl.slot], tx, ty, tr, s.features, 0, dark);
      r.opacity(1);
    } else {
      const k = easeOut(fl.t);
      const u = fl.toNest ? k : 1 - k;
      const lift = Math.sin(k * Math.PI);
      drawPendant2D(r, s.tray[fl.slot], ax + (bx - ax) * u, ay + (by - ay) * u, ar + (br - ar) * u, s.features, lift, dark);
    }
  }
}

export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const px = r.pixels ?? 1;
  // In 3D, draw crisp hint, good, bad and keyboard focus rings over the scene.
  if (is3D) {
    const pulse = r.reducedMotion ? 0 : Math.sin(s.time * 5) * 0.03;
    for (let i = 0; i < s.hintLit.length; i++) {
      const slot = s.hintLit[i];
      if (s.selected.includes(slot)) continue;
      const sr = slotRectInto(layout, s.traySize, slot, TMP_RECT);
      const rad = Math.min(sr.width, sr.height) * 0.44 * (1 + pulse);
      optS.stroke = 3.2;
      r.circle(sr.x + sr.width / 2, sr.y + sr.height / 2, rad, P.hintRing, optS);
    }
    if (s.phase === 'good' || s.phase === 'bad') {
      const col = s.phase === 'good' ? P.goodRing : P.badRing;
      for (let i = 0; i < 3; i++) {
        const n = layout.nests[i];
        optS.stroke = 3.2;
        r.circle(n.x + n.width / 2, n.y + n.height / 2, Math.min(n.width, n.height) * 0.48, col, optS);
      }
    }
  }
  // Keyboard focus always visible (double halo + ivory line).
  const cur = s.cursor;
  if (cur >= 0 && cur < s.traySize) {
    const sr = slotRectInto(layout, s.traySize, cur, TMP_RECT);
    optRS.radius = 12; optRS.stroke = 4.6;
    r.rect(sr.x + 2, sr.y + 2, sr.width - 4, sr.height - 4, P.focusHalo, optRS);
    optRS.radius = 11; optRS.stroke = 2.2;
    r.rect(sr.x + 3.5, sr.y + 3.5, sr.width - 7, sr.height - 7, P.focusLine, optRS);
  } else if (cur >= s.traySize && cur < s.traySize + 3) {
    const n = layout.nests[cur - s.traySize];
    const ncx = n.x + n.width / 2, ncy = n.y + n.height / 2;
    const nr = Math.min(n.width, n.height) * 0.49;
    optS.stroke = 4.6;
    r.circle(ncx, ncy, nr, P.focusHalo, optS);
    optS.stroke = 2.2;
    r.circle(ncx, ncy, nr - 1, P.focusLine, optS);
  }
  // Single shared ivory/brass button: Indice / Hint, with 3 gem pips for hints left.
  const btn = layout.buttons.hint;
  const look = s.hintsLeft > 0 ? 'ready' : 'flat';
  const focused = cur === s.traySize + 3;
  const held = s.pressed === 'hint';
  const cy = drawButton(r, btn, look, held, focused, 14);
  const ink = inkOf(r.theme, look);
  const sz = fontSize(14, px);
  r.text(texts.hintBtn, btn.x + btn.width / 2, cy - 6, sz, ink, optLbl);
  const pipY = cy + 12;
  for (let i = 0; i < 3; i++) {
    const pxPos = btn.x + btn.width / 2 + (i - 1) * 12;
    r.circle(pxPos, pipY, 3.6, i < s.hintsLeft ? P.pipOn : P.pipOff);
  }
  // Accessible count label only if someone reads 0..3 visually; keep >= 12 CSS px.
  if (s.hintsLeft < 0) r.text(HINTS_TXT[0], btn.x + btn.width / 2, cy, sz, ink, optLbl);
}
