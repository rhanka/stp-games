import { drawButton, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { BUTTON_IDS, type ButtonId, type Layout } from './layout';
import { areAdjacent, type Board } from './rules';
import { formatTime, texts } from './texts';

export type Ink = [number, number, number, number];
export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
export function writeMix(out: Ink, a: Color, b: Color, t: number): Ink {
  out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t; out[3] = a[3] + (b[3] - a[3]) * t;
  return out;
}
export const P = {
  waterDay: hex(0x2d7f8c), waterDeepDay: hex(0x1e5c6b), bankDay: hex(0x628f4e), rippleDay: hex(0x7cc7d0),
  waterNight: hex(0x173a4c), waterDeepNight: hex(0x0f2533), bankNight: hex(0x284735), rippleNight: hex(0x3a6d85),
  givenDay: hex(0xc7b9a1), givenRimDay: hex(0x4b4236), stoneDay: hex(0xf6eedf), stoneRimDay: hex(0x6c6050),
  givenNight: hex(0x686258), givenRimNight: hex(0xcfc4b0), stoneNight: hex(0xdcd3c3), stoneRimNight: hex(0x887f70),
  rope: hex(0xc4823b), ropeDark: hex(0x6b4118), frog: hex(0x48a857), frogDark: hex(0x286634), frogBelly: hex(0xe7efd1),
  lily: hex(0x3d8247), ink: hex(0x201a16), white: hex(0xffffff), gold: hex(0xf2be42), warn: hex(0xc63b2a),
  btnDay: hex(0xf7efdf), btnNight: hex(0x2f3b42), btnActive: hex(0x1f5f63), btnEdgeDay: hex(0x705e48), btnEdgeNight: hex(0x8fa1ad),
};

export interface DrawState {
  board: Board;
  cells: readonly number[];
  wrong: ReadonlySet<number>;
  anchor: number;
  dir: 1 | -1;
  nextVal: number | null;
  cursor: number;
  hintCell: number;
  eraseMode: boolean;
  pressed: ButtonId | null;
  btnFocus?: ButtonId | null;
  checksLeft: number;
  elapsedMs: number;
  frogX: number;
  frogY: number;
  frogZ: number;
  walking: boolean;
  time: number;
  canUndo: boolean;
}

const optR = { radius: 0 }, optRS = { radius: 0, stroke: 0 }, optS = { stroke: 0 };
const optText = { align: 'center' as const, baseline: 'middle' as const, weight: 'bold' as 'bold' | 'title' | 'label' };
const optLabel = { align: 'center' as const, baseline: 'middle' as const, weight: 'normal' as const };
const optRight = { align: 'right' as const, baseline: 'middle' as const, weight: 'label' as const };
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
const arrowPoly = [0, 0, 0, 0, 0, 0];
const NUMS = Array.from({ length: 64 }, (_, i) => String(i));
const stonePos = new Int16Array(64);

export function drawArrow(r: Renderer, cx: number, cy: number, size: number, dir: 1 | -1, color: Color) {
  const s = dir * size;
  r.line(cx - s * 0.65, cy, cx + s * 0.25, cy, size * 0.24, color);
  arrowPoly[0] = cx + s * 0.72; arrowPoly[1] = cy;
  arrowPoly[2] = cx + s * 0.08; arrowPoly[3] = cy - size * 0.42;
  arrowPoly[4] = cx + s * 0.08; arrowPoly[5] = cy + size * 0.42;
  r.poly(arrowPoly, color);
}

export function drawPond2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const { size } = s.board;
  const u = b.width / size;
  r.clear(dark ? P.bankNight : P.bankDay);
  optR.radius = 16;
  r.rect(b.x - 10, b.y - 10, b.width + 20, b.height + 20, dark ? P.waterDeepNight : P.waterDeepDay, optR);
  optR.radius = 12;
  r.rect(b.x - 5, b.y - 5, b.width + 10, b.height + 10, dark ? P.waterNight : P.waterDay, optR);
  const wave = r.reducedMotion ? 0 : Math.sin(s.time * 1.6) * 0.04;
  for (let i = 0; i < size * size; i++) {
    const cx = b.x + (i % size + 0.5) * u;
    const cy = b.y + (Math.floor(i / size) + 0.5) * u;
    if (s.board.holes[i]) {
      optS.stroke = 1.8;
      r.circle(cx, cy, u * (0.28 + wave), dark ? P.rippleNight : P.rippleDay, optS);
      if (i % 3 === 0) {
        r.circle(cx + u * 0.05, cy - u * 0.04, u * 0.2, P.lily);
        r.line(cx + u * 0.05, cy - u * 0.04, cx + u * 0.24, cy - u * 0.1, 3, dark ? P.waterNight : P.waterDay);
      }
      continue;
    }
    const given = s.board.givens[i] > 0;
    const fill = given ? (dark ? P.givenNight : P.givenDay) : (dark ? P.stoneNight : P.stoneDay);
    const rim = given ? (dark ? P.givenRimNight : P.givenRimDay) : (dark ? P.stoneRimNight : P.stoneRimDay);
    r.circle(cx + 1.5, cy + 3, u * 0.43, dark ? P.waterDeepNight : P.waterDeepDay);
    if (given) {
      optR.radius = u * 0.2;
      r.rect(cx - u * 0.43, cy - u * 0.43, u * 0.86, u * 0.86, fill, optR);
      optRS.radius = u * 0.2; optRS.stroke = 3;
      r.rect(cx - u * 0.43, cy - u * 0.43, u * 0.86, u * 0.86, rim, optRS);
      optRS.radius = u * 0.13; optRS.stroke = 1.5;
      r.rect(cx - u * 0.34, cy - u * 0.34, u * 0.68, u * 0.68, rim, optRS);
    } else {
      r.circle(cx, cy, u * 0.42, fill);
      optS.stroke = 2.2;
      r.circle(cx, cy, u * 0.42, rim, optS);
    }
  }
}

export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const { size, stones: n } = s.board;
  const u = b.width / size;
  const minFont = 12.2 / (r.pixels ?? 1);
  stonePos.fill(-1, 0, n + 1);
  for (let i = 0; i < size * size; i++) if (s.cells[i] > 0) stonePos[s.cells[i]] = i;
  for (let v = 1; v < n; v++) {
    const a = stonePos[v], c = stonePos[v + 1];
    if (a < 0 || c < 0 || !areAdjacent(size, a, c)) continue;
    const ax = b.x + (a % size + 0.5) * u, ay = b.y + (Math.floor(a / size) + 0.5) * u;
    const cx = b.x + (c % size + 0.5) * u, cy = b.y + (Math.floor(c / size) + 0.5) * u;
    r.line(ax, ay, cx, cy, u * 0.13, P.ropeDark);
    r.line(ax, ay, cx, cy, u * 0.08, P.rope);
  }
  const numSize = Math.max(15, minFont, u * 0.42);
  for (let i = 0; i < size * size; i++) {
    if (s.board.holes[i]) continue;
    const cx = b.x + (i % size + 0.5) * u;
    const cy = b.y + (Math.floor(i / size) + 0.5) * u;
    const given = s.board.givens[i] > 0;
    const v = s.cells[i];
    if (is3D && given) {
      optRS.radius = u * 0.17; optRS.stroke = 2.4;
      r.rect(cx - u * 0.39, cy - u * 0.39, u * 0.78, u * 0.78, dark ? P.givenRimNight : P.givenRimDay, optRS);
    }
    if (i === s.anchor && !s.walking) {
      optS.stroke = 3.5;
      r.circle(cx, cy, u * 0.45, P.gold, optS);
    }
    if (i === s.hintCell) {
      optS.stroke = 3;
      r.circle(cx, cy, u * 0.47, P.frog, optS);
    }
    if (s.wrong.has(i)) {
      const d = u * 0.3;
      optS.stroke = 3.2;
      r.circle(cx, cy, u * 0.42, P.warn, optS);
      r.line(cx - d, cy - d, cx + d, cy + d, 2.2, P.warn);
      r.line(cx + d, cy - d, cx - d, cy + d, 2.2, P.warn);
    }
    if (i === s.cursor && !s.btnFocus) {
      const e = u * 0.47, a = u * 0.18;
      const col = dark ? P.gold : P.ink;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        r.line(cx + sx * e, cy + sy * e, cx + sx * (e - a), cy + sy * e, 3, col);
        r.line(cx + sx * e, cy + sy * e, cx + sx * e, cy + sy * (e - a), 3, col);
      }
    }
    if (v > 0) {
      optText.weight = given ? 'title' : 'label';
      if (is3D) r.circle(cx, cy, u * (given ? 0.28 : 0.27), given ? (dark ? P.givenNight : P.givenDay) : (dark ? P.stoneNight : P.stoneDay));
      r.text(NUMS[v] ?? String(v), cx, cy, given ? numSize * 1.06 : numSize, dark && given ? P.white : P.ink, optText);
    }
  }
  if (!is3D) {
    const fx = b.x + (s.frogX + 0.5) * u;
    const fy = b.y + (s.frogY + 0.5) * u - s.frogZ * u * 0.9 - (s.walking ? 0 : u * 0.27);
    const fr = s.walking ? u * 0.22 : u * 0.15;
    r.circle(fx, fy + fr * 0.3, fr * 1.05, P.frogDark);
    r.circle(fx, fy, fr, P.frog);
    r.circle(fx, fy + fr * 0.25, fr * 0.55, P.frogBelly);
    for (const side of [-1, 1]) {
      r.circle(fx + side * fr * 0.5, fy - fr * 0.65, fr * 0.38, P.frog);
      r.circle(fx + side * fr * 0.5, fy - fr * 0.65, fr * 0.18, P.ink);
    }
  }
  drawEdge(r, layout, s, minFont);
  drawButtons(r, layout, s, minFont);
}

function drawEdge(r: Renderer, layout: Layout, s: DrawState, minFont: number) {
  const dark = r.theme.dark;
  const { edge: e } = layout;
  optR.radius = 12;
  r.rect(e.x, e.y, e.width, e.height, dark ? P.btnNight : P.btnDay, optR);
  optRS.radius = 12; optRS.stroke = 2;
  r.rect(e.x, e.y, e.width, e.height, dark ? P.btnEdgeNight : P.btnEdgeDay, optRS);
  const ink = dark ? P.white : P.ink;
  const subInk = dark ? P.givenRimNight : P.stoneRimDay;
  const next = s.nextVal !== null ? (NUMS[s.nextVal] ?? String(s.nextVal)) : '—';
  const timeTxt = formatTime(s.elapsedMs);
  const chkTxt = Number.isFinite(s.checksLeft) ? `${texts.buttons.check} ${s.checksLeft}` : '∞';
  const fs = Math.max(15, minFont);
  optText.weight = 'label';
  if (!layout.wide) {
    drawArrow(r, e.x + 36, e.y + 27, 22, s.dir, P.rope);
    r.text(next, e.x + 90, e.y + 27, Math.max(30, minFont * 1.4), ink, optText);
    r.text(texts.nextLabel, e.x + 150, e.y + 27, fs, subInk, optLabel);
    r.text(timeTxt, e.x + e.width - 14, e.y + 18, Math.max(15, minFont), ink, optRight);
    r.text(chkTxt, e.x + e.width - 46, e.y + 40, Math.max(14, minFont), ink, optLabel);
  } else if (e.height < 150) {
    const cx = e.x + e.width / 2;
    r.text(texts.nextLabel, cx, e.y + 18, fs, subInk, optLabel);
    drawArrow(r, cx - 22, e.y + 52, 18, s.dir, P.rope);
    r.text(next, cx + 22, e.y + 52, Math.max(28, minFont * 1.4), ink, optText);
    r.text(timeTxt, cx, e.y + 84, Math.max(16, minFont), ink, optText);
    r.text(chkTxt, cx, e.y + 108, fs, ink, optLabel);
  } else {
    const cx = e.x + e.width / 2;
    r.text(texts.nextLabel, cx, e.y + 22, fs, subInk, optLabel);
    drawArrow(r, cx - 22, e.y + 62, 22, s.dir, P.rope);
    r.text(next, cx + 22, e.y + 62, Math.max(32, minFont * 1.4), ink, optText);
    r.text(timeTxt, cx, e.y + Math.min(115, e.height - 46), Math.max(18, minFont), ink, optText);
    r.text(chkTxt, cx, e.y + Math.min(145, e.height - 22), fs, ink, optLabel);
  }
}

function drawButtons(r: Renderer, layout: Layout, s: DrawState, minFont: number) {
  const dark = r.theme.dark;
  const fs = Math.max(15, minFont);
  optText.weight = 'label';
  for (const id of BUTTON_IDS) {
    const btn = layout.buttons[id];
    const active = id === 'erase' && s.eraseMode;
    const held = s.pressed === id;
    const focused = s.btnFocus === id;
    if (id === 'undo') {
      const look = s.canUndo ? 'ready' : 'flat';
      const mid = drawButton(r, btn, look, held, focused, 10);
      const undoFs = Math.max(btn.width < 96 ? 12.2 : 15, minFont);
      drawUndoLabel(r, texts.buttons.undo, btn.x + btn.width / 2, mid, undoFs, inkOf(r.theme, look));
      continue;
    }
    const fill = active ? P.btnActive : held || focused ? P.gold : (dark ? P.btnNight : P.btnDay);
    const ink = active ? P.white : held || focused ? P.ink : (dark ? P.white : P.ink);
    optR.radius = 10;
    r.rect(btn.x, btn.y + (held ? 2 : 0), btn.width, btn.height - 2, fill, optR);
    optRS.radius = 10; optRS.stroke = focused ? 3 : 2;
    r.rect(btn.x, btn.y + (held ? 2 : 0), btn.width, btn.height - 2, focused ? P.ink : (dark ? P.btnEdgeNight : P.btnEdgeDay), optRS);
    const label = id === 'check' && Number.isFinite(s.checksLeft) && btn.width >= 112
      ? `${texts.buttons.check} (${s.checksLeft})` : texts.buttons[id];
    r.text(label, btn.x + btn.width / 2, btn.y + btn.height / 2 + (held ? 1 : -1), fs, ink, optText);
  }
}
