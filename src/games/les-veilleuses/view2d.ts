import { drawButton, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { BUTTON_IDS, type ButtonId, type Layout } from './layout';
import { type Board, type CellMark, wallStatus } from './rules';
import { formatTime, texts } from './texts';

export type Ink = [number, number, number, number];
export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};
export function writeMix(out: Ink, a: Color, b: Color, t: number): Ink {
  out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t; out[3] = a[3] + (b[3] - a[3]) * t;
  return out;
}
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const P = {
  roomDay: hex(0xe8decb), roomNight: hex(0x191e2b),
  frameDay: hex(0x7c6549), frameNight: hex(0x3a3f4f),
  floorDay: hex(0xb9b09f), floorShadeDay: hex(0x9f9583), floorNight: hex(0x2b3246), floorShadeNight: hex(0x1f2536),
  groutDay: hex(0x8e8473), groutLit: hex(0xb89660), groutNight: hex(0x191e2b),
  wallDay: hex(0xc6b89f), wallCapDay: hex(0xdfd3be), wallSideDay: hex(0x8d806b),
  wallNight: hex(0x303649), wallCapNight: hex(0x444d63), wallSideNight: hex(0x1d212e),
  inkWallDay: hex(0x1e1b18), inkWallNight: hex(0xf7eedc),
  okDay: hex(0x1d6b34), okNight: hex(0x7be393), badDay: hex(0xb31e18), badNight: hex(0xff8f80),
  lanternBrass: hex(0xc9963e), lanternDark: hex(0x52391a), lanternGlow: hex(0xffd97a), lanternCore: hex(0xfff4c9),
  conflict: hex(0xd93829), conflictHi: hex(0xff7d6b), hintRing: hex(0x2e8f52),
  panelDay: hex(0xfaf4e8), panelEdgeDay: hex(0x8c775c), panelInkDay: hex(0x1e1b18), panelSubDay: hex(0x4a4238),
  panelNight: hex(0x262e42), panelEdgeNight: hex(0x72809e), panelInkNight: hex(0xf7eedc), panelSubNight: hex(0xcfd6e4),
  gold: hex(0xf0be4a), ink: hex(0x1e1b18), white: hex(0xffffff),
  haloWarm: [1.0, 0.84, 0.42, 0.34] as Color, haloRed: [1.0, 0.3, 0.2, 0.38] as Color,
};

export const MOSAIC: readonly Color[] = [
  hex(0x28546e), hex(0x4b8ca3), hex(0x79b8c9), hex(0x3d5a80), hex(0x5d7ea6), hex(0x1b2029), hex(0xeae0cb),
  hex(0x2f3b61), hex(0xf2c65a), hex(0xfff2c2), hex(0x8f554b), hex(0xd98c44),
  hex(0x735238), hex(0x578044), hex(0x7a3869), hex(0x86ad5c),
];

export interface DrawState {
  board: Board;
  marks: readonly CellMark[];
  litNow: Uint8Array;
  bright: Float32Array;
  mosaic2d: Uint8Array;
  mosaic3d: Uint8Array;
  conflicts: Set<number>;
  conflictPairs: [number, number][];
  cursor: number;
  btnFocus: ButtonId | null;
  pressed: ButtonId | null;
  hintCell: number;
  hintsUsed: number;
  elapsedMs: number;
  litCount: number;
  freeTotal: number;
  time: number;
  won: boolean;
  canUndo: boolean;
}

const optR = { radius: 0 }, optRS = { radius: 0, stroke: 0 }, optS = { stroke: 0 };
const optHalo = { halo: true as const };
const optNum = { align: 'center' as const, baseline: 'middle' as const, weight: 'title' as const };
const optLbl = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optBold = { align: 'center' as const, baseline: 'middle' as const, weight: 'bold' as const };

function drawUndoLabel(r: Renderer, label: string, cx: number, cy: number, fs: number, color: Color): void {
  const half = r.measureText(label, fs, optBold) / 2;
  const x = cx + fs * (19 / 28);
  const tip = x - half - fs * (19 / 14);
  const wing = Math.round(fs * (4 / 14));
  const lw = Math.max(1.4, fs * (1.8 / 14));
  r.line(tip, cy, tip + fs * (11 / 14), cy, lw, color);
  r.line(tip, cy, tip + wing, cy - wing, lw, color);
  r.line(tip, cy, tip + wing, cy + wing, lw, color);
  r.text(label, x, cy, fs, color, optBold);
}
const NUMS = ['0', '1', '2', '3', '4'];
const tileInk: Ink = [0, 0, 0, 1];
const rimInk: Ink = [0, 0, 0, 1];

export function drawMuseum2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const { size, walls } = s.board;
  const u = b.width / size;
  r.clear(dark ? P.roomNight : P.roomDay);
  optR.radius = 12;
  r.rect(b.x - 10, b.y - 10, b.width + 20, b.height + 20, dark ? P.frameNight : P.frameDay, optR);
  optR.radius = 6;
  r.rect(b.x - 3, b.y - 3, b.width + 6, b.height + 6, dark ? P.groutNight : P.groutDay, optR);

  const sub = 3, ts = u / sub, floorDark = dark ? P.floorNight : P.floorDay;
  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size), col = i % size;
    const x = b.x + col * u, y = b.y + row * u;
    if (walls[i]) {
      optR.radius = 4;
      r.rect(x + 1, y + 1, u - 2, u - 2, dark ? P.wallSideNight : P.wallSideDay, optR);
      r.rect(x + 2, y + 2, u - 4, u - 7, dark ? P.wallNight : P.wallDay, optR);
      optR.radius = 3;
      r.rect(x + 4, y + 3, u - 8, u - 11, dark ? P.wallCapNight : P.wallCapDay, optR);
      continue;
    }
    const lv = r.reducedMotion ? (s.litNow[i] ? 1 : 0) : s.bright[i];
    if (lv <= 0.01) {
      optR.radius = 2;
      r.rect(x + 1, y + 1, u - 2, u - 2, floorDark, optR);
      r.rect(x + 3, y + 3, u - 6, u - 6, dark ? P.floorShadeNight : P.floorShadeDay, optR);
      continue;
    }
    r.rect(x + 0.5, y + 0.5, u - 1, u - 1, writeMix(rimInk, floorDark, P.groutLit, lv));
    optR.radius = 1.5;
    for (let sy = 0; sy < sub; sy++) for (let sx = 0; sx < sub; sx++) {
      const mCol = MOSAIC[s.mosaic2d[(row * sub + sy) * (size * sub) + (col * sub + sx)]];
      writeMix(tileInk, floorDark, mCol, lv);
      r.rect(x + sx * ts + 1, y + sy * ts + 1, ts - 2, ts - 2, tileInk, optR);
    }
  }
}

export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const { size, walls, clues } = s.board;
  const u = b.width / size;
  const px = r.pixels ?? 1;

  // Conflict beams between mutually lit lamps
  for (const [a, c] of s.conflictPairs) {
    const ax = b.x + ((a % size) + 0.5) * u, ay = b.y + (Math.floor(a / size) + 0.5) * u;
    const cx = b.x + ((c % size) + 0.5) * u, cy = b.y + (Math.floor(c / size) + 0.5) * u;
    r.line(ax, ay, cx, cy, Math.max(4, u * 0.14), P.ink);
    r.line(ax, ay, cx, cy, Math.max(2.5, u * 0.08), P.conflictHi);
  }

  for (let i = 0; i < size * size; i++) {
    const cx = b.x + ((i % size) + 0.5) * u;
    const cy = b.y + (Math.floor(i / size) + 0.5) * u;
    if (walls[i]) {
      const k = clues[i];
      if (k < 0) continue;
      const st = wallStatus(s.board, s.marks, i);
      const col = st < 0 ? (dark ? P.badNight : P.badDay) : (dark ? P.inkWallNight : P.inkWallDay);
      const sz = fontSize(u * 0.52, px);
      r.text(NUMS[k], cx, cy - (is3D ? 0 : 2), sz, col, optNum);
      if (st < 0) {
        r.line(cx - u * 0.25, cy - u * 0.18, cx + u * 0.25, cy + u * 0.18, 3.2, col);
      } else if (st > 0) {
        const tc = dark ? P.okNight : P.okDay;
        const tx = cx + u * 0.27, ty = cy + u * 0.22;
        r.line(tx - 5, ty, tx - 1, ty + 4.5, 2.6, tc);
        r.line(tx - 1, ty + 4.5, tx + 6, ty - 4.5, 2.6, tc);
      }
      continue;
    }
    const mark = s.marks[i];
    if (mark === 1) {
      const bad = s.conflicts.has(i);
      if (!is3D) {
        r.circle(cx, cy, u * 0.48, bad ? P.haloRed : P.haloWarm, optHalo);
        r.circle(cx, cy, u * 0.34, P.lanternDark);
        r.circle(cx, cy, u * 0.28, bad ? P.conflict : P.lanternBrass);
        r.circle(cx, cy, u * 0.19, bad ? P.conflictHi : P.lanternGlow);
        r.circle(cx - u * 0.04, cy - u * 0.04, u * 0.09, P.lanternCore);
      }
      if (bad) {
        optS.stroke = 2.5;
        r.circle(cx, cy, u * 0.36, P.conflict, optS);
        r.text('!', cx, cy - (is3D ? u * 0.14 : 0), fontSize(u * 0.44, px), P.white, optNum);
      }
    } else if (mark === 2) {
      const d = u * 0.19;
      const lit = s.litNow[i] === 1;
      const outer = dark && !lit ? P.ink : P.panelDay;
      const inner = dark && !lit ? P.panelInkNight : P.ink;
      r.line(cx - d, cy - d, cx + d, cy + d, 5.2, outer);
      r.line(cx + d, cy - d, cx - d, cy + d, 5.2, outer);
      r.line(cx - d, cy - d, cx + d, cy + d, 2.6, inner);
      r.line(cx + d, cy - d, cx - d, cy + d, 2.6, inner);
    }
    if (i === s.hintCell) {
      optS.stroke = 3.2;
      r.circle(cx, cy, u * 0.43, P.hintRing, optS);
    }
    if (i === s.cursor && !s.btnFocus) {
      const e = u * 0.46, a = u * 0.16;
      const col = dark ? P.gold : P.ink;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        r.line(cx + sx * e, cy + sy * e, cx + sx * (e - a), cy + sy * e, 3, col);
        r.line(cx + sx * e, cy + sy * e, cx + sx * e, cy + sy * (e - a), 3, col);
      }
    }
  }
  drawEdge(r, layout, s, px);
  drawButtons(r, layout, s, px);
}

function drawEdge(r: Renderer, layout: Layout, s: DrawState, px: number) {
  const dark = r.theme.dark;
  const { edge: e } = layout;
  optR.radius = 8;
  r.rect(e.x, e.y, e.width, e.height, dark ? P.panelNight : P.panelDay, optR);
  optRS.radius = 8; optRS.stroke = 1.8;
  r.rect(e.x, e.y, e.width, e.height, dark ? P.panelEdgeNight : P.panelEdgeDay, optRS);
  const ink = dark ? P.panelInkNight : P.panelInkDay;
  const sub = dark ? P.panelSubNight : P.panelSubDay;
  const sz = fontSize(12.2, px);
  const pct = `${s.litCount}/${s.freeTotal}`;
  const tStr = formatTime(s.elapsedMs);
  const hStr = String(s.hintsUsed);
  if (!layout.wide) {
    const cy = e.y + e.height / 2;
    r.text(`${texts.litLabel} ${pct}`, e.x + 62, cy, sz, sub, optLbl);
    r.text(tStr, e.x + e.width / 2, cy, fontSize(13.5, px), ink, optLbl);
    r.text(`${texts.hintsLabel} ${hStr}`, e.x + e.width - 58, cy, sz, sub, optLbl);
  } else {
    const cx = e.x + e.width / 2;
    const compact = e.width < 110;
    r.text(compact ? pct : `${texts.litLabel} ${pct}`, cx, e.y + 24, sz, sub, optLbl);
    r.text(tStr, cx, e.y + 56, fontSize(17, px), ink, optLbl);
    r.text(compact ? `${hStr}` : `${texts.hintsLabel} ${hStr}`, cx, e.y + 88, sz, sub, optLbl);
  }
}

function drawButtons(r: Renderer, layout: Layout, s: DrawState, px: number) {
  const dark = r.theme.dark;
  const sz = fontSize(layout.wide ? 12.2 : 14, px);
  for (const id of BUTTON_IDS) {
    const btn = layout.buttons[id];
    const focused = s.btnFocus === id;
    const held = s.pressed === id;
    if (id === 'undo') {
      const look = s.canUndo ? 'ready' : 'flat';
      const mid = drawButton(r, btn, look, held, focused, 9);
      const undoFs = fontSize(btn.width < 96 ? 12.2 : 14, px);
      drawUndoLabel(r, texts.buttons.undo, btn.x + btn.width / 2, mid, undoFs, inkOf(r.theme, look));
      continue;
    }
    const fill = held || focused ? P.gold : (dark ? P.panelNight : P.panelDay);
    const ink = held || focused ? P.ink : (dark ? P.panelInkNight : P.panelInkDay);
    optR.radius = 9;
    r.rect(btn.x, btn.y + (held ? 2 : 0), btn.width, btn.height - 2, fill, optR);
    optRS.radius = 9; optRS.stroke = focused ? 3 : 1.8;
    r.rect(btn.x, btn.y + (held ? 2 : 0), btn.width, btn.height - 2, focused ? P.ink : (dark ? P.panelEdgeNight : P.panelEdgeDay), optRS);
    r.text(texts.buttons[id], btn.x + btn.width / 2, btn.y + btn.height / 2 + (held ? 1 : -1), sz, ink, optLbl);
  }
}
