import { drawButton, drawUndo, faceOf, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { type Layout, TOOL_IDS, type ToolId } from './layout';
import { type Fault, type Hint, isPenSatisfied, OP_SYMBOL, type Puzzle } from './rules';
import { formatTime, texts } from './texts';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);
export const SLATE_PITCH = 1.04;

/**
 * Palette tuned for teenagers & adults: a blue-grey slate table in a dry-stone garden.
 * Dry-stone walls (>= 4.3:1 on day slate, >= 5.3:1 on evening slate, far above 3:1).
 * Engraved ivory digits (>= 9.8:1 day, >= 10.5:1 evening).
 * Brushed brass clue tags with dark engraved ink (>= 8.9:1 day, >= 7.5:1 evening).
 */
export const P = {
  // Garden terrace ground
  gardenDayA: hex(0x4c5646),
  gardenDayB: hex(0x555e4c),
  gardenFlagDay: hex(0x6d6a5e),
  gardenNightA: hex(0x16222c),
  gardenNightB: hex(0x1d2b36),
  gardenFlagNight: hex(0x283642),
  // Slate table rim & inlaid oak lip
  frameDay: hex(0x5a4632),
  frameNight: hex(0x362a20),
  slateEdgeDay: hex(0x1b2530),
  slateEdgeNight: hex(0x111822),
  // Slate cells (two subtle alternating tones)
  slateDayA: hex(0x26323e),
  slateDayB: hex(0x2d3a47),
  slateNightA: hex(0x1b2430),
  slateNightB: hex(0x222c3a),
  seamDay: hex(0x19232c),
  seamNight: hex(0x101720),
  // Dry-stone walls (3 tones + mortar base + moss)
  wallLight: hex(0xc8c0ae),
  wallMid: hex(0xa69e8c),
  wallDark: hex(0x6e685b),
  wallShadow: [0.05, 0.06, 0.08, 0.48] as Color,
  mossDay: hex(0x4e6c37),
  mossNight: hex(0x344f38),
  // Brass clue plaques (WCAG >= 7.5:1 with engraved dark ink)
  brassDay: hex(0xd8b264),
  brassEdgeDay: hex(0x8e6b2d),
  brassNight: hex(0xcba254),
  brassEdgeNight: hex(0x7c5c26),
  brassDone: hex(0xe8c878),
  brassInk: hex(0x1e160d),
  brassErrInk: hex(0x7a1914),
  // Engraved then painted ivory digits & chalk pencil notes
  digitDay: hex(0xf4ecd8),
  digitNight: hex(0xe6decb),
  digitShadow: [0.04, 0.05, 0.07, 0.55] as Color,
  noteDay: hex(0xcad2dc),
  noteNight: hex(0xbec8d6),
  // Highlights (never colour alone: paired with bracket/double-border/!)
  selectBrass: hex(0xf0c75e),
  selectHalo: hex(0x1b150e),
  faultInk: hex(0xff9080),
  faultRim: hex(0xd93e32),
  hintGood: hex(0x3bc27d),
  hintErr: hex(0xff786a),
  cursorGold: hex(0xf4cc68),
  // Warm parchment side info tray (WCAG >= 12:1)
  panelDay: hex(0xf3ead6),
  panelEdgeDay: hex(0x8a6d3e),
  panelInkDay: hex(0x1f1912),
  panelSubDay: hex(0x524532),
  panelNight: hex(0xe2d6bc),
  panelEdgeNight: hex(0x785d31),
  panelInkNight: hex(0x1f1912),
  panelSubNight: hex(0x4c3f2e),
  lanternGlow: hex(0xffcf6e),
  lanternHalo: [1.0, 0.78, 0.36, 0.34] as Color,
  starFull: hex(0xdc9b25),
  starEmpty: hex(0xc2b59a),
  starRim: hex(0x6d5220),
};

export interface DrawState {
  puzzle: Puzzle | null;
  size: number;
  values: readonly number[];
  notes: readonly number[];
  selected: number;
  pencil: boolean;
  activeDigit: number;
  fault: Fault | null;
  hint: Hint | null;
  cursorZone: 'board' | 'digit' | 'tool';
  cursorIdx: number;
  pressedKind: 'digit' | 'tool' | null;
  pressedIdx: number;
  canUndo: boolean;
  hintsLeft: number;
  puzzleIndex: number;
  puzzlesTotal: number;
  elapsedMs: number;
  penPulse: Float32Array;
  won: boolean;
  waveT: number;
  making: boolean;
}

const optR10 = { radius: 10 };
const optR8 = { radius: 8 };
const optR4 = { radius: 4 };
const optR3 = { radius: 3 };
const optR2 = { radius: 2 };
const optR8S = { radius: 8, stroke: 1.8 };
const optR4S2 = { radius: 4, stroke: 2.2 };
const optR4S3 = { radius: 4, stroke: 3.0 };
const optR6S3 = { radius: 6, stroke: 2.8 };
const optR6S4 = { radius: 6, stroke: 4.0 };
const optR6S2 = { radius: 6, stroke: 2.0 };
const optR3S = { radius: 3, stroke: 1.5 };
const optHalo = { halo: true as const };
const optDigit = { align: 'center' as const, baseline: 'middle' as const, weight: 'title' as const };
const optLabel = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'label' as const };
const DIGITS = ['0', '1', '2', '3', '4', '5', '6'] as const;
const starPoly = [0, 0, 0, 0, 0, 0, 0, 0];
const clueCache = new Map<string, string>();
let hudPuzzleText = '';
let hudPuzzleIdx = -1;
let hudPuzzleTotal = -1;
let hudPuzzleLbl = '';
let hudTimeSec = -1;
let hudTimeText = '';

function clueLabel(target: number, op: string): string {
  const key = `${target}:${op}`;
  let s = clueCache.get(key);
  if (!s) {
    s = `${target}${op}`;
    clueCache.set(key, s);
  }
  return s;
}

function puzzleHudText(s: DrawState): string {
  const lbl = texts.puzzleLabel;
  if (lbl !== hudPuzzleLbl || s.puzzleIndex !== hudPuzzleIdx || s.puzzlesTotal !== hudPuzzleTotal) {
    hudPuzzleLbl = lbl;
    hudPuzzleIdx = s.puzzleIndex;
    hudPuzzleTotal = s.puzzlesTotal;
    hudPuzzleText = `${lbl} ${s.puzzleIndex + 1}/${s.puzzlesTotal}`;
  }
  return hudPuzzleText;
}

function timeHudText(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec !== hudTimeSec) {
    hudTimeSec = sec;
    hudTimeText = formatTime(sec * 1000);
  }
  return hudTimeText;
}

function drawStar(r: Renderer, cx: number, cy: number, rad: number, filled: boolean) {
  const col = filled ? P.starFull : P.starEmpty;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 - Math.PI / 2;
    starPoly[i * 2] = cx + Math.cos(a) * rad;
    starPoly[i * 2 + 1] = cy + Math.sin(a) * rad;
  }
  r.poly(starPoly, col);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 - Math.PI / 4;
    starPoly[i * 2] = cx + Math.cos(a) * rad * 0.85;
    starPoly[i * 2 + 1] = cy + Math.sin(a) * rad * 0.85;
  }
  r.poly(starPoly, col);
  r.circle(cx, cy, rad * 0.28, P.starRim);
}

function drawCornerBrackets(r: Renderer, x: number, y: number, w: number, h: number, len: number, thick: number, color: Color) {
  r.line(x, y, x + len, y, thick, color);
  r.line(x, y, x, y + len, thick, color);
  r.line(x + w, y, x + w - len, y, thick, color);
  r.line(x + w, y, x + w, y + len, thick, color);
  r.line(x, y + h, x + len, y + h, thick, color);
  r.line(x, y + h, x, y + h - len, thick, color);
  r.line(x + w, y + h, x + w - len, y + h, thick, color);
  r.line(x + w, y + h, x + w, y + h - len, thick, color);
}

function drawStoneWallSeg2D(r: Renderer, x0: number, y0: number, x1: number, y1: number, horiz: boolean, thick: number, moss: Color, seed: number) {
  const stones = 3;
  // Shadow underneath
  r.line(x0 + 1.4, y0 + 2.0, x1 + 1.4, y1 + 2.0, thick + 2.6, P.wallShadow);
  // Dark mortar base
  r.line(x0, y0, x1, y1, thick + 0.8, P.wallDark);
  // Individual pale weathered limestone blocks
  const dx = x1 - x0;
  const dy = y1 - y0;
  for (let i = 0; i < stones; i++) {
    const t0 = i / stones + 0.03;
    const t1 = (i + 1) / stones - 0.03;
    const sx0 = x0 + dx * t0;
    const sy0 = y0 + dy * t0;
    const sx1 = x0 + dx * t1;
    const sy1 = y0 + dy * t1;
    const tone = (i + seed) % 2 === 0 ? P.wallLight : P.wallMid;
    r.line(sx0, sy0, sx1, sy1, thick - 0.6, tone);
  }
  // Tiny moss tuft at one joint
  if ((seed & 1) === 0) {
    const mx = x0 + dx * 0.34 + (horiz ? 0 : thick * 0.35);
    const my = y0 + dy * 0.34 + (horiz ? thick * 0.35 : 0);
    r.circle(mx, my, Math.max(1.8, thick * 0.36), moss);
  }
}

export function drawGarden2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const { board: b, width: W, height: H } = layout;
  const size = s.size;
  const u = b.width / size;
  // Garden terrace background edge to edge
  r.clear(dark ? P.gardenNightA : P.gardenDayA);
  r.circle(b.x + b.width * 0.12, b.y + b.height * 0.25, b.width * 0.85, dark ? P.gardenNightB : P.gardenDayB);
  r.circle(b.x + b.width * 0.9, b.y + b.height * 0.72, b.width * 0.8, dark ? P.gardenNightB : P.gardenDayB);
  // Subtle garden flagstones outside the table
  const flagCol = dark ? P.gardenFlagNight : P.gardenFlagDay;
  r.rect(b.x - 16, b.y - 16, b.width + 32, b.height + 32, flagCol, optR10);
  // Slate table frame
  r.rect(b.x - 9, b.y - 9, b.width + 18, b.height + 18, dark ? P.frameNight : P.frameDay, optR8);
  r.rect(b.x - 5, b.y - 5, b.width + 10, b.height + 10, dark ? P.slateEdgeNight : P.slateEdgeDay, optR4);
  // Evening corner lantern pool
  if (dark && layout.wide && W - (b.x + b.width) >= 24) {
    const lx = b.x + b.width + 20;
    const ly = b.y + 20;
    r.circle(lx, ly, 44, P.lanternHalo, optHalo);
    r.circle(lx, ly, 5, P.lanternGlow);
  }
  // Recessed slate tiles
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = b.x + col * u;
      const y = b.y + row * u;
      const alt = (row + col) % 2 === 0;
      const tile = dark ? (alt ? P.slateNightA : P.slateNightB) : (alt ? P.slateDayA : P.slateDayB);
      r.rect(x + 0.5, y + 0.5, u - 1, u - 1, tile, optR2);
    }
  }
  // Low dry-stone walls along pen boundaries & outer rim
  if (s.puzzle && !s.making) {
    const moss = dark ? P.mossNight : P.mossDay;
    const thick = Math.max(4.6, u * 0.088);
    // Horizontal boundaries
    for (let row = 0; row <= size; row++) {
      for (let col = 0; col < size; col++) {
        const outer = row === 0 || row === size;
        const diff = !outer && s.puzzle.penOf[(row - 1) * size + col] !== s.puzzle.penOf[row * size + col];
        if (!outer && !diff) continue;
        const x0 = b.x + col * u;
        const y0 = b.y + row * u;
        drawStoneWallSeg2D(r, x0, y0, x0 + u, y0, true, outer ? thick * 1.15 : thick, moss, row * 7 + col);
      }
    }
    // Vertical boundaries
    for (let row = 0; row < size; row++) {
      for (let col = 0; col <= size; col++) {
        const outer = col === 0 || col === size;
        const diff = !outer && s.puzzle.penOf[row * size + col - 1] !== s.puzzle.penOf[row * size + col];
        if (!outer && !diff) continue;
        const x0 = b.x + col * u;
        const y0 = b.y + row * u;
        drawStoneWallSeg2D(r, x0, y0, x0, y0 + u, false, outer ? thick * 1.15 : thick, moss, row * 11 + col + 3);
      }
    }
  }
  void H;
}

function drawToolButton(r: Renderer, id: ToolId, box: { x: number; y: number; width: number; height: number }, s: DrawState, px: number) {
  const focused = s.cursorZone === 'tool' && TOOL_IDS[s.cursorIdx] === id;
  const held = s.pressedKind === 'tool' && TOOL_IDS[s.pressedIdx] === id;
  const bsz = fontSize(box.width < 68 ? 12.2 : 12.8, px);
  if (id === 'undo') {
    drawUndo(r, box, s.canUndo ? 'ready' : 'flat', held, focused, bsz, 9, texts.tools.undo);
    return;
  }
  const active = id === 'notes' && s.pencil;
  const look = active || focused ? 'strong' : 'ready';
  const midY = drawButton(r, box, look, held, focused, 9);
  const ink = look === 'strong' ? inkOf(r.theme, 'strong') : faceOf(r.theme, 'ready').ink;
  const label = texts.tools[id];
  r.text(label, box.x + box.width / 2, midY, bsz, ink, optLabel);
}

export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const size = s.size;
  const u = b.width / size;
  const px = r.pixels ?? 1;

  // Clue plaques on their own brass plate at top-left of each pen's anchor cell (never under digit or notes).
  if (s.puzzle && !s.making) {
    const clueSz = Math.max(13, 12.2 / px);
    const plateH = Math.max(17.5, clueSz * 1.32);
    const padX = 5;
    for (let pid = 0; pid < s.puzzle.pens.length; pid++) {
      const pen = s.puzzle.pens[pid];
      const row = (pen.anchor / size) | 0;
      const col = pen.anchor % size;
      const x0 = b.x + col * u + 3.5;
      const y0 = b.y + row * u + 3.5;
      const label = clueLabel(pen.target, OP_SYMBOL[pen.op]);
      const tw = r.measureText(label, clueSz, optLabel);
      const pw = Math.min(u - 7, Math.max(tw + padX * 2, plateH * 1.2));
      const done = isPenSatisfied(s.puzzle, s.values, pid);
      const isFaultPen = s.fault !== null && s.fault.penId === pid;
      const pulse = !r.reducedMotion && s.penPulse[pid] > 0 ? s.penPulse[pid] : 0;
      const fill = done || pulse > 0.15 ? P.brassDone : dark ? P.brassNight : P.brassDay;
      const rim = isFaultPen ? P.faultRim : dark ? P.brassEdgeNight : P.brassEdgeDay;
      const ink = isFaultPen ? P.brassErrInk : P.brassInk;
      if (!is3D) {
        r.rect(x0 + 0.8, y0 + 1.2, pw, plateH, P.wallShadow, optR3);
        r.rect(x0, y0, pw, plateH, fill, optR3);
        r.rect(x0, y0, pw, plateH, rim, isFaultPen ? optR4S2 : optR3S);
      } else if (isFaultPen) {
        r.rect(x0, y0, pw, plateH, rim, optR4S2);
      }
      r.text(label, x0 + pw / 2, y0 + plateH / 2 + 0.3, clueSz, ink, optLabel);
    }

    // Engraved & painted digits and small pencil notes strictly BELOW the clue plate zone.
    const topReserve = plateH + 5;
    const digitZoneH = Math.max(20, u - topReserve - 2);
    const digitSz = Math.max(15 / px, Math.min(digitZoneH * 0.88, u * 0.56));
    const noteSz = Math.max(12.2 / px, Math.min(digitZoneH * 0.38, u * 0.2));
    const digitInk = dark ? P.digitNight : P.digitDay;
    const noteInk = dark ? P.noteNight : P.noteDay;

    for (let i = 0; i < size * size; i++) {
      const row = (i / size) | 0;
      const col = i % size;
      const cx = b.x + (col + 0.5) * u;
      const zoneTop = b.y + row * u + topReserve;
      const val = s.values[i];
      if (val > 0) {
        const faultHere = s.fault !== null && s.fault.cells.includes(i);
        const cy = zoneTop + digitZoneH * 0.52;
        const txt = DIGITS[val] ?? String(val);
        // Subtle recessed shadow under painted stroke
        r.text(txt, cx + 0.8, cy + 1.2, digitSz, P.digitShadow, optDigit);
        r.text(txt, cx, cy, digitSz, faultHere ? P.faultInk : digitInk, optDigit);
      } else if (s.notes[i] > 0) {
        const nm = s.notes[i];
        const colsN = 3;
        const rowsN = 2;
        const nw = (u - 8) / colsN;
        const nh = digitZoneH / rowsN;
        for (let d = 1; d <= size; d++) {
          if ((nm & (1 << (d - 1))) === 0) continue;
          const nc = (d - 1) % colsN;
          const nr = ((d - 1) / colsN) | 0;
          const nx = b.x + col * u + 4 + (nc + 0.5) * nw;
          const ny = zoneTop + (nr + 0.5) * nh;
          r.text(DIGITS[d] ?? String(d), nx, ny, noteSz, noteInk, optLabel);
        }
      }
    }

    // Fault outline (double border + corner badge so never colour alone)
    if (s.fault) {
      for (let k = 0; k < s.fault.cells.length; k++) {
        const cell = s.fault.cells[k];
        const r0 = (cell / size) | 0;
        const c0 = cell % size;
        r.rect(b.x + c0 * u + 2, b.y + r0 * u + 2, u - 4, u - 4, P.faultRim, optR4S3);
      }
    }

    // Hint highlight frame
    if (s.hint) {
      const hCol = s.hint.isError ? P.hintErr : P.hintGood;
      for (let k = 0; k < s.hint.whyCells.length; k++) {
        const wc = s.hint.whyCells[k];
        const r0 = (wc / size) | 0;
        const c0 = wc % size;
        drawCornerBrackets(r, b.x + c0 * u + 4, b.y + r0 * u + 4, u - 8, u - 8, u * 0.2, 2.2, hCol);
      }
      const hr = (s.hint.cell / size) | 0;
      const hc = s.hint.cell % size;
      r.rect(b.x + hc * u + 2, b.y + hr * u + 2, u - 4, u - 4, P.selectHalo, optR6S4);
      r.rect(b.x + hc * u + 2, b.y + hr * u + 2, u - 4, u - 4, hCol, optR6S2);
    }

    // Selected cell brass corner brackets
    if (s.selected >= 0 && !s.won) {
      const sr = (s.selected / size) | 0;
      const sc = s.selected % size;
      const sx = b.x + sc * u + 3;
      const sy = b.y + sr * u + 3;
      drawCornerBrackets(r, sx, sy, u - 6, u - 6, u * 0.24, 4.2, P.selectHalo);
      drawCornerBrackets(r, sx, sy, u - 6, u - 6, u * 0.24, 2.4, P.selectBrass);
    }

    // Keyboard cursor outline (only when navigating the board)
    if (s.cursorZone === 'board' && s.cursorIdx >= 0 && !s.won) {
      const cr = (s.cursorIdx / size) | 0;
      const cc = s.cursorIdx % size;
      r.rect(b.x + cc * u + 1.5, b.y + cr * u + 1.5, u - 3, u - 3, P.selectHalo, optR6S4);
      r.rect(b.x + cc * u + 1.5, b.y + cr * u + 1.5, u - 3, u - 3, P.cursorGold, optR6S2);
    }
  }

  // Optional wide info tray
  if (layout.tray) {
    const tr = layout.tray;
    r.rect(tr.x, tr.y, tr.width, tr.height, dark ? P.panelNight : P.panelDay, optR8);
    r.rect(tr.x, tr.y, tr.width, tr.height, dark ? P.panelEdgeNight : P.panelEdgeDay, optR8S);
    const sz = fontSize(12.2, px);
    const sub = dark ? P.panelSubNight : P.panelSubDay;
    const ink = dark ? P.panelInkNight : P.panelInkDay;
    const cx = tr.x + tr.width / 2;
    r.text(puzzleHudText(s), cx, tr.y + 18, sz, sub, optLabel);
    const stars = s.hintsLeft >= 3 ? 3 : s.hintsLeft >= 2 ? 2 : 1;
    for (let k = 0; k < 3; k++) drawStar(r, cx + (k - 1) * 18, tr.y + tr.height * 0.54, 5.5, k < stars);
    r.text(timeHudText(s.elapsedMs), cx, tr.y + tr.height - 14, sz, ink, optLeft.align === 'left' ? optLabel : optLabel);
  }

  // Digit key bar (1..N)
  const digitBoxes = layout.digits(size);
  const dSz = fontSize(17, px);
  for (let i = 0; i < digitBoxes.length; i++) {
    const d = i + 1;
    const box = digitBoxes[i];
    const focused = s.cursorZone === 'digit' && s.cursorIdx === i;
    const held = s.pressedKind === 'digit' && s.pressedIdx === i;
    const active = d === s.activeDigit;
    const look = focused || active ? 'strong' : 'ready';
    const midY = drawButton(r, box, look, held, focused, 9);
    const ink = look === 'strong' ? inkOf(r.theme, 'strong') : faceOf(r.theme, 'ready').ink;
    r.text(DIGITS[d] ?? String(d), box.x + box.width / 2, midY, dSz, ink, optDigit);
  }

  // Tool keys: Notes, Effacer, Annuler (drawUndo), Indice, Vider
  for (let i = 0; i < TOOL_IDS.length; i++) {
    const id = TOOL_IDS[i];
    drawToolButton(r, id, layout.tools[id], s, px);
  }
}
