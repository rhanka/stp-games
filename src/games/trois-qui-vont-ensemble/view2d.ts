import { drawButton, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { type ButtonId, type Layout, slotRect } from './layout';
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
  cornerBrass: hex(0xdca944), cornerShade: hex(0x7c5418), cornerHi: hex(0xffdf8c),
  shadow: [0.05, 0.02, 0.03, 0.45] as Color,
  slotWell: [0.06, 0.02, 0.04, 0.32] as Color,
  // Metals: brass (warm mid, beaded), silver (bright, plain), blued steel (cool slate, notched).
  metals: [hex(0xe6b84c), hex(0xe8edf3), hex(0x5c88be)] as readonly Color[],
  metalRims: [hex(0x8c6018), hex(0x8b95a2), hex(0x2b4668)] as readonly Color[],
  metalHis: [hex(0xffe6a0), hex(0xffffff), hex(0x9ec0ea)] as readonly Color[],
  enamelBg: [hex(0x1c2838), hex(0x1f2b3a), hex(0x1a2634)] as readonly Color[],
  enamelGlow: [hex(0xfff1c4), hex(0xf0f6ff), hex(0xffe07d)] as readonly Color[],
  enamelShine: [1, 1, 1, 0.55] as Color,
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

// Precomputed normalized outlines (unit radius 1, y up in local pendant coords) for all 9 (shape, metal) pairs.
export function buildOutline2D(shape: number, metal: number): readonly [number, number][] {
  const n = metal === 1 ? 18 : 24;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let x = Math.cos(a), y = Math.sin(a);
    if (shape === 0) {
      // Teardrop: wide bottom (y < 0), tapered point at top (y > 0).
      const top = Math.max(0, y);
      x *= 0.86 * (1 - 0.52 * top * top);
      y = y > 0 ? y * 1.06 : y * 0.86;
    } else if (shape === 1) {
      x *= 0.88; y *= 0.88;
    } else {
      // Shield: flat wide top (y > 0), curved taper to bottom tip (y < 0).
      if (y > 0.25) {
        const t = (y - 0.25) / 0.75;
        x = Math.sign(x || 1) * Math.min(0.84, Math.abs(x) * 1.18 + t * 0.14);
        y = 0.72 + Math.min(0.08, (1 - Math.abs(x) / 0.9) * 0.14);
      } else {
        const t = (0.25 - y) / 1.25;
        x *= 0.9 * (1 - 0.42 * t * t);
        y = 0.25 - t * 1.2;
      }
    }
    if (metal === 0) {
      const bead = 1 + 0.085 * Math.abs(Math.sin(a * 6));
      x *= bead; y *= bead;
    } else if (metal === 2) {
      const notch = i % 2 === 0 ? 1.08 : 0.91;
      x *= notch; y *= notch;
    }
    pts.push([x, y]);
  }
  return pts;
}

const OUTLINES: readonly (readonly [number, number][])[] = Array.from({ length: 9 }, (_, i) =>
  buildOutline2D(i % 3, Math.floor(i / 3)),
);
const POLY_BUF: number[] = Array<number>(48).fill(0);
const TRI_A: number[] = [0, 0, 0, 0, 0, 0];
const TRI_B: number[] = [0, 0, 0, 0, 0, 0];
const RAYS: readonly (readonly [number, number])[] = Array.from({ length: 8 }, (_, i) => [
  Math.cos((i / 8) * Math.PI * 2), Math.sin((i / 8) * Math.PI * 2),
]);
const HINTS_TXT = ['0', '1', '2', '3'];
const CORNER_SIGNS: readonly (readonly [number, number])[] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

function writePoly(cx: number, cy: number, rad: number, pts: readonly [number, number][]): number[] {
  const len = pts.length * 2;
  if (POLY_BUF.length !== len) POLY_BUF.length = len;
  for (let i = 0; i < pts.length; i++) {
    POLY_BUF[i * 2] = cx + pts[i][0] * rad;
    POLY_BUF[i * 2 + 1] = cy - pts[i][1] * rad;
  }
  return POLY_BUF;
}

export function easeOut(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return 1 - (1 - c) * (1 - c);
}

export function drawPendant2D(r: Renderer, id: number, cx: number, cy: number, rad: number, features: 3 | 4, lifted = 0, dark = false) {
  const sh = shapeOf(id), mt = metalOf(id), en = enamelOf(id), hg = hangerOf(id);
  const pts = OUTLINES[sh + mt * 3];
  const offY = features === 4 ? rad * 0.14 : 0;
  const py = cy + offY - lifted * 5;
  const pRad = rad * (1 + lifted * 0.08);
  // Contact shadow.
  r.poly(writePoly(cx + 2 + lifted * 3, py + 4 + lifted * 6, pRad * 1.02, pts), P.shadow);
  // Hanger at top (Difficile only).
  if (features === 4) {
    const hy = py - pRad * 1.02;
    const hr = pRad * 0.25;
    if (hg === 0) {
      optS.stroke = Math.max(2.5, pRad * 0.12);
      r.circle(cx, hy, hr, P.metalRims[mt], optS);
      optS.stroke = Math.max(1.5, pRad * 0.075);
      r.circle(cx, hy - 0.8, hr, P.metals[mt], optS);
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
      optRS.stroke = Math.max(2.4, pRad * 0.11);
      r.rect(cx - hr * 0.56, hy - hr * 1.05, hr * 1.12, hr * 1.9, P.metalRims[mt], optRS);
      optRS.stroke = Math.max(1.5, pRad * 0.07);
      r.rect(cx - hr * 0.56, hy - hr * 1.12, hr * 1.12, hr * 1.9, P.metals[mt], optRS);
    }
  }
  // Turned metal bevel and face.
  r.poly(writePoly(cx, py + 3, pRad, pts), P.metalRims[mt]);
  r.poly(writePoly(cx, py, pRad * 0.99, pts), P.metals[mt]);
  r.poly(writePoly(cx - pRad * 0.05, py - pRad * 0.05, pRad * 0.84, pts), P.metalHis[mt]);
  r.poly(writePoly(cx, py, pRad * 0.78, pts), P.metals[mt]);
  // Enamel bezel and glossy jewel inlay.
  const er = pRad * 0.48;
  const ey = sh === 0 ? py + pRad * 0.12 : sh === 2 ? py - pRad * 0.06 : py;
  r.circle(cx, ey + 1, er * 1.08, P.metalRims[mt]);
  r.circle(cx, ey, er, P.enamelBg[en]);
  // Small specular shine dot on the enamel dome.
  r.circle(cx - er * 0.36, ey - er * 0.38, er * 0.22, P.enamelShine);
  // Enamel cut motif.
  const ink = P.enamelGlow[en];
  const mr = er * 0.68;
  if (en === 0) {
    // 6-point jeweller's star from two crossed equilateral triangles.
    for (let i = 0; i < 3; i++) {
      const a0 = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      const a1 = a0 + Math.PI;
      TRI_A[i * 2] = cx + Math.cos(a0) * mr; TRI_A[i * 2 + 1] = ey + Math.sin(a0) * mr;
      TRI_B[i * 2] = cx + Math.cos(a1) * mr; TRI_B[i * 2 + 1] = ey + Math.sin(a1) * mr;
    }
    r.poly(TRI_A, ink);
    r.poly(TRI_B, ink);
  } else if (en === 1) {
    r.circle(cx, ey, mr * 0.9, ink);
    r.circle(cx + mr * 0.38, ey - mr * 0.16, mr * 0.76, P.enamelBg[en]);
  } else {
    r.circle(cx, ey, mr * 0.46, ink);
    for (let i = 0; i < 8; i++) {
      const [dx, dy] = RAYS[i];
      r.line(cx + dx * mr * 0.62, ey + dy * mr * 0.62, cx + dx * mr * 1.0, ey + dy * mr * 1.0, Math.max(2, er * 0.14), ink);
    }
  }
  if (dark && mt === 2) {
    optS.stroke = 1;
    r.circle(cx, ey, er * 1.08, P.metalHis[mt], optS);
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
  // Walnut outer frame with bevel layers.
  optR.radius = 14;
  r.rect(tray.x, tray.y, tray.width, tray.height, P.frameDark, optR);
  optR.radius = 12;
  r.rect(tray.x + 2, tray.y + 1, tray.width - 4, tray.height - 5, P.frameMid, optR);
  optR.radius = 10;
  r.rect(tray.x + 5, tray.y + 3, tray.width - 10, tray.height - 9, P.frameHi, optR);
  // Deep velvet bed with recessed inner lip.
  optR.radius = 6;
  r.rect(velvet.x - 1, velvet.y - 1, velvet.width + 2, velvet.height + 2, dark ? P.velvetDeepNight : P.velvetDeepDay, optR);
  r.rect(velvet.x, velvet.y, velvet.width, velvet.height, dark ? P.velvetNight : P.velvetDay, optR);
  // Brass corner brackets with rivet pins.
  const cw = 20, ct = 5;
  for (const [sx, sy] of CORNER_SIGNS) {
    const px = sx < 0 ? tray.x + 1 : tray.x + tray.width - 1 - cw;
    const py = sy < 0 ? tray.y + 1 : tray.y + tray.height - 1 - ct;
    const vx = sx < 0 ? tray.x + 1 : tray.x + tray.width - 1 - ct;
    const vy = sy < 0 ? tray.y + 1 : tray.y + tray.height - 1 - cw;
    r.rect(px, py, cw, ct, P.cornerBrass);
    r.rect(vx, vy, ct, cw, P.cornerBrass);
    const rx = sx < 0 ? tray.x + 4 : tray.x + tray.width - 4;
    const ry = sy < 0 ? tray.y + 4 : tray.y + tray.height - 4;
    r.circle(rx, ry, 2.2, P.cornerHi);
  }
  // Empty recessed nests.
  for (let i = 0; i < 3; i++) {
    const n = nests[i];
    const ncx = n.x + n.width / 2, ncy = n.y + n.height / 2;
    const nr = Math.min(n.width, n.height) * 0.46;
    r.circle(ncx, ncy + 2, nr + 2.5, P.shadow);
    r.circle(ncx, ncy, nr + 2, P.cornerShade);
    optS.stroke = 2.6;
    r.circle(ncx, ncy, nr + 1, P.cornerBrass, optS);
    r.circle(ncx, ncy, nr - 1.5, dark ? P.velvetDeepNight : P.velvetDeepDay);
    if (s.phase === 'good') r.circle(ncx, ncy, nr * 1.18, P.goodHalo, optH);
    else if (s.phase === 'bad') {
      optS.stroke = 2.8;
      r.circle(ncx, ncy, nr + 2.5, P.badRing, optS);
    }
  }
  // Soft velvet impressions and stationary tray pendants.
  const flyingSlots = new Set<number>();
  for (let i = 0; i < s.flights.length; i++) flyingSlots.add(s.flights[i].slot);
  const pulse = r.reducedMotion ? 0 : Math.sin(s.time * 5) * 0.04;
  for (let i = 0; i < s.traySize; i++) {
    const sr = slotRect(layout, s.traySize, i);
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
    if (inSel || flyingSlots.has(i)) continue;
    if (isRefill) {
      const k = r.reducedMotion ? 1 : easeOut(s.phaseT);
      r.opacity(k);
      drawPendant2D(r, s.tray[i], cx, cy - (1 - k) * 14, rad * (0.85 + 0.15 * k), s.features, 0, dark);
      r.opacity(1);
    } else {
      drawPendant2D(r, s.tray[i], cx, cy, rad, s.features, 0, dark);
    }
  }
  // Stationary selected pendants inside nests.
  for (let ni = 0; ni < s.selected.length; ni++) {
    const slot = s.selected[ni];
    if (flyingSlots.has(slot)) continue;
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
  // Active flights between tray slots and nests.
  for (let i = 0; i < s.flights.length; i++) {
    const fl = s.flights[i];
    const sr = slotRect(layout, s.traySize, fl.slot);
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
      const sr = slotRect(layout, s.traySize, slot);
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
    const sr = slotRect(layout, s.traySize, cur);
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
