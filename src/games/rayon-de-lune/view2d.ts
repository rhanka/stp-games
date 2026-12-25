import type { Color, Renderer } from '../../gl/types';
import { BUTTON_IDS, type ButtonId, type Layout } from './layout';
import { type Board, BOARDS_PER_ROUND, DC, DR, type MirrorVal, type TraceResult } from './rules';
import { formatTime, texts } from './texts';

export type Ink = [number, number, number, number];
export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const P = {
  grassDay: hex(0x3a5248), grassNight: hex(0x162425),
  hedgeDay: hex(0x283e36), hedgeNight: hex(0x101d1d),
  groutDay: hex(0x2c3240), groutNight: hex(0x141b29),
  stoneADay: hex(0x495266), stoneBDay: hex(0x525c72),
  stoneANight: hex(0x263044), stoneBNight: hex(0x2c374d),
  moss: hex(0x3f6b47), blockDay: hex(0x7c8496), blockNight: hex(0x525b70), blockTop: hex(0x98a1b5),
  brass: hex(0xc89c46), brassDark: hex(0x6e4f1a), brassHi: hex(0xf2d384),
  mirrorEdge: hex(0xe8f7ff), glassBlue: hex(0x3ea8e6), prism: hex(0x9ce2f2),
  rayMoon: hex(0xfff6cc), rayBlue: hex(0x6ce4ff),
  rayMoonSoft: [1.0, 0.94, 0.72, 0.34] as Color, rayBlueSoft: [0.35, 0.85, 1.0, 0.36] as Color,
  flowerWhiteOpen: hex(0xfff1c4), flowerWhiteClosed: hex(0xd4dce8),
  flowerBlueOpen: hex(0x6ce4ff), flowerBlueClosed: hex(0x8ec5ff),
  dome: hex(0x525c72), domeRim: hex(0x8e99ad), core: hex(0xffe99c),
  panelDay: hex(0xf6efe2), panelEdgeDay: hex(0x7d6d58), panelInkDay: hex(0x1e1f26), panelSubDay: hex(0x434959),
  panelNight: hex(0x1e273a), panelEdgeNight: hex(0x6b7c9c), panelInkNight: hex(0xf2ecdc), panelSubNight: hex(0xb8c4db),
  gold: hex(0xf0be4a), ink: hex(0x181b24), hintRing: hex(0x4bd67d),
  haloWarm: [1.0, 0.92, 0.56, 0.38] as Color, haloBlue: [0.42, 0.88, 1.0, 0.4] as Color,
};

export interface DrawState {
  board: Board; mirrors: readonly MirrorVal[]; trace: TraceResult;
  mirrorsLeft: number; cursor: number; btnFocus: ButtonId | null; pressed: ButtonId | null;
  dragFrom: number; dragOver: number; dragX: number; dragY: number;
  hintCell: number; hintsUsed: number; elapsedMs: number;
  animT: number; openT: number; time: number; won: boolean;
}

const optR = { radius: 0 }, optRS = { radius: 0, stroke: 0 }, optS = { stroke: 0 };
const optHalo = { halo: true as const };
const optLbl = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'label' as const };
const starPoly = [0, 0, 0, 0, 0, 0, 0, 0];
const budPoly = [0, 0, 0, 0, 0, 0];

function drawFlower2D(r: Renderer, cx: number, cy: number, u: number, blue: boolean, open: boolean) {
  const rad = u * (open ? 0.3 : 0.19);
  if (open) {
    r.circle(cx, cy, u * 0.42, blue ? P.haloBlue : P.haloWarm, optHalo);
    const petals = blue ? 4 : 6;
    for (let k = 0; k < petals; k++) {
      const a = (k * Math.PI * 2) / petals + (blue ? Math.PI / 4 : 0);
      r.circle(cx + Math.cos(a) * rad * 0.62, cy + Math.sin(a) * rad * 0.62, rad * (blue ? 0.44 : 0.38), blue ? P.flowerBlueOpen : P.flowerWhiteOpen);
    }
    r.circle(cx, cy, rad * 0.34, blue ? P.rayMoon : P.gold);
  } else {
    r.circle(cx, cy + rad * 0.35, rad * 0.72, P.moss);
    budPoly[0] = cx; budPoly[1] = cy - rad * 1.1;
    budPoly[2] = cx + rad * (blue ? 0.92 : 0.66); budPoly[3] = cy + rad * 0.25;
    budPoly[4] = cx - rad * (blue ? 0.92 : 0.66); budPoly[5] = cy + rad * 0.25;
    r.poly(budPoly, blue ? P.flowerBlueClosed : P.flowerWhiteClosed);
    if (blue) { optS.stroke = 2; r.circle(cx, cy, rad * 0.35, P.ink, optS); }
  }
}

export function drawMirror2D(r: Renderer, cx: number, cy: number, u: number, mv: MirrorVal, fixed: boolean) {
  const d = u * 0.28, dx = d, dy = mv === 1 ? -d : d;
  r.line(cx - dx, cy - dy + 2, cx + dx, cy + dy + 2, u * 0.14, fixed ? P.ink : P.brassDark);
  r.line(cx - dx, cy - dy, cx + dx, cy + dy, u * 0.11, fixed ? P.blockTop : P.brass);
  r.line(cx - dx * 0.9, cy - dy * 0.9, cx + dx * 0.9, cy + dy * 0.9, u * 0.045, P.mirrorEdge);
  if (fixed) { optS.stroke = 2; r.circle(cx, cy, u * 0.1, P.brassDark, optS); }
}

export function drawGarden2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const { size, cells, entryRow, entryCol, entryDir, prismDir } = s.board;
  const u = b.width / size;
  r.clear(dark ? P.grassNight : P.grassDay);
  optR.radius = 12;
  r.rect(b.x - 11, b.y - 11, b.width + 22, b.height + 22, dark ? P.hedgeNight : P.hedgeDay, optR);
  optR.radius = 6;
  r.rect(b.x - 3, b.y - 3, b.width + 6, b.height + 6, dark ? P.groutNight : P.groutDay, optR);
  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size), col = i % size, x = b.x + col * u, y = b.y + row * u;
    const alt = (row + col) % 2 === 0;
    optR.radius = 3;
    r.rect(x + 1.5, y + 1.5, u - 3, u - 3, dark ? (alt ? P.stoneANight : P.stoneBNight) : (alt ? P.stoneADay : P.stoneBDay), optR);
    if ((i * 7 + 3) % 5 === 0) r.circle(x + 4, y + 4, u * 0.09, P.moss);
    const k = cells[i];
    const cx = x + u / 2, cy = y + u / 2;
    if (k === 1) {
      r.circle(cx, cy, u * 0.24, P.brassDark);
      optS.stroke = 2.5;
      r.circle(cx, cy, u * 0.2, P.brass, optS);
    } else if (k === 4) {
      optR.radius = 4;
      r.rect(x + u * 0.14, y + u * 0.18, u * 0.72, u * 0.68, dark ? P.blockNight : P.blockDay, optR);
      r.rect(x + u * 0.2, y + u * 0.12, u * 0.6, u * 0.58, P.blockTop, optR);
    } else if (k === 7) {
      starPoly[0] = cx; starPoly[1] = cy - u * 0.26; starPoly[2] = cx + u * 0.25; starPoly[3] = cy + u * 0.22;
      starPoly[4] = cx - u * 0.25; starPoly[5] = cy + u * 0.22; starPoly[6] = cx; starPoly[7] = cy - u * 0.26;
      r.poly(starPoly, P.prism);
      r.line(cx, cy, cx + DC[prismDir] * u * 0.34, cy + DR[prismDir] * u * 0.34, 3, P.brassHi);
    } else if (k === 8) {
      optR.radius = 3;
      r.rect(cx - u * 0.32, cy - u * 0.32, u * 0.64, u * 0.64, P.glassBlue, optR);
      optRS.radius = 3; optRS.stroke = 2.4;
      r.rect(cx - u * 0.32, cy - u * 0.32, u * 0.64, u * 0.64, P.brass, optRS);
    }
  }
  const ex = b.x + (entryCol + 0.5 - DC[entryDir] * 0.56) * u, ey = b.y + (entryRow + 0.5 - DR[entryDir] * 0.56) * u;
  r.circle(ex, ey, u * 0.14, P.rayMoon);
}

export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const { board: b } = layout;
  const { size, cells } = s.board;
  const u = b.width / size;
  const px = r.pixels ?? 1;
  const reached = r.reducedMotion ? s.trace.maxDist : s.animT * s.trace.maxDist;

  if (!is3D) {
    for (const seg of s.trace.segments) {
      if (seg.t0 >= reached) continue;
      const frac = Math.min(1, (reached - seg.t0) / seg.len);
      const ax = b.x + seg.x0 * u, ay = b.y + seg.y0 * u;
      const bx = b.x + (seg.x0 + (seg.x1 - seg.x0) * frac) * u, by = b.y + (seg.y0 + (seg.y1 - seg.y0) * frac) * u;
      r.line(ax, ay, bx, by, u * 0.22, seg.color ? P.rayBlueSoft : P.rayMoonSoft);
      r.line(ax, ay, bx, by, u * 0.08, seg.color ? P.rayBlue : P.rayMoon);
    }
    for (const st of s.trace.stars) {
      if (st.t0 > reached) continue;
      r.circle(b.x + st.x * u, b.y + st.y * u, u * 0.12, st.color ? P.rayBlue : P.rayMoon);
    }
    for (let i = 0; i < size * size; i++) {
      const k = cells[i], cx = b.x + ((i % size) + 0.5) * u, cy = b.y + (Math.floor(i / size) + 0.5) * u;
      if (k === 2 || k === 3) drawMirror2D(r, cx, cy, u, k === 2 ? 1 : 2, true);
      else if (k === 1 && s.mirrors[i] !== 0 && i !== s.dragFrom) drawMirror2D(r, cx, cy, u, s.mirrors[i], false);
      else if (k === 5 || k === 6) {
        const ft = s.trace.flowerTime[i];
        drawFlower2D(r, cx, cy, u, k === 6, ft >= 0 && ft <= reached);
      }
    }
  }

  if (s.dragFrom >= 0 && s.mirrors[s.dragFrom] !== 0) drawMirror2D(r, s.dragX, s.dragY, u, s.mirrors[s.dragFrom], false);
  for (let i = 0; i < size * size; i++) {
    const cx = b.x + ((i % size) + 0.5) * u, cy = b.y + (Math.floor(i / size) + 0.5) * u;
    if (i === s.hintCell || i === s.dragOver) { optS.stroke = 3; r.circle(cx, cy, u * 0.42, i === s.hintCell ? P.hintRing : P.gold, optS); }
    if (i === s.cursor && !s.btnFocus) {
      const e = u * 0.44, a = u * 0.15;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        r.line(cx + sx * e, cy + sy * e, cx + sx * (e - a), cy + sy * e, 3, P.gold);
        r.line(cx + sx * e, cy + sy * e, cx + sx * e, cy + sy * (e - a), 3, P.gold);
      }
    }
  }
  if (s.won && !r.reducedMotion) {
    for (let k = 0; k < 8; k++) {
      const fx = b.x + ((k * 0.13 + 0.08 + Math.sin(s.time * 1.8 + k) * 0.03) * b.width);
      const fy = b.y + b.height - ((s.time * 55 + k * 42) % (b.height * 0.9));
      r.circle(fx, fy, 4.5, P.gold);
    }
  }
  drawPanels(r, layout, s, px);
}

function drawPanels(r: Renderer, layout: Layout, s: DrawState, px: number) {
  const dark = r.theme.dark;
  const fill = dark ? P.panelNight : P.panelDay, edge = dark ? P.panelEdgeNight : P.panelEdgeDay;
  const ink = dark ? P.panelInkNight : P.panelInkDay, sub = dark ? P.panelSubNight : P.panelSubDay;
  const sz = fontSize(12.2, px);
  const tr = layout.tray;
  optR.radius = 8; r.rect(tr.x, tr.y, tr.width, tr.height, fill, optR);
  optRS.radius = 8; optRS.stroke = 1.8; r.rect(tr.x, tr.y, tr.width, tr.height, edge, optRS);
  if (!layout.wide) {
    const cy = tr.y + tr.height / 2;
    r.text(`${texts.trayLabel} ${s.mirrorsLeft}/${s.board.mirrorsTotal}`, tr.x + 12, cy, sz, ink, optLeft);
    r.text(`${texts.nightLabel} ${s.board.boardIndex + 1}/${BOARDS_PER_ROUND}`, tr.x + tr.width / 2 + 12, cy, sz, sub, optLbl);
    r.text(formatTime(s.elapsedMs), tr.x + tr.width - 34, cy, sz, ink, optLbl);
  } else {
    r.text(`${texts.trayLabel}`, tr.x + tr.width / 2, tr.y + 18, sz, sub, optLbl);
    r.text(`${s.mirrorsLeft}/${s.board.mirrorsTotal}`, tr.x + tr.width / 2, tr.y + 44, fontSize(16, px), ink, optLbl);
    const e = layout.edge;
    optR.radius = 8; r.rect(e.x, e.y, e.width, e.height, fill, optR);
    optRS.radius = 8; optRS.stroke = 1.8; r.rect(e.x, e.y, e.width, e.height, edge, optRS);
    const cx = e.x + e.width / 2;
    r.text(`${s.board.boardIndex + 1}/${BOARDS_PER_ROUND}`, cx, e.y + 26, sz, sub, optLbl);
    r.text(`${s.trace.woken}/${s.board.flowers.length}`, cx, e.y + 56, fontSize(16, px), ink, optLbl);
    r.text(formatTime(s.elapsedMs), cx, e.y + 90, fontSize(15, px), ink, optLbl);
  }
  for (const id of BUTTON_IDS) {
    const btn = layout.buttons[id], focused = s.btnFocus === id, held = s.pressed === id;
    optR.radius = 9;
    r.rect(btn.x, btn.y + (held ? 2 : 0), btn.width, btn.height - 2, held || focused ? P.gold : fill, optR);
    optRS.radius = 9; optRS.stroke = focused ? 3 : 1.8;
    r.rect(btn.x, btn.y + (held ? 2 : 0), btn.width, btn.height - 2, focused ? P.ink : edge, optRS);
    r.text(texts.buttons[id], btn.x + btn.width / 2, btn.y + btn.height / 2 + (held ? 1 : -1), fontSize(layout.wide ? 12.2 : 14, px), held || focused ? P.ink : ink, optLbl);
  }
}
