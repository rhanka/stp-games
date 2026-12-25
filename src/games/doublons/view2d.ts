import { withAlpha } from '../../gl/color';
import { drawButton, inkOf as buttonInk } from '../../gl/ivory';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { drawFrame, drawInset, woodsOf } from '../../gl/wood';
import type { Layout } from './layout';
import type { Dir, RoundState, TileAnim } from './rules';
import { STONES } from './stones';
import { texts } from './texts';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
export const FELT_DAY = hex(0x132d26);
export const FELT_NIGHT = hex(0x0f2521);
export const WELL_DAY = hex(0x0d211c);
export const WELL_NIGHT = hex(0x091916);
const SHADOW = withAlpha(hex(0x0b0806), 0.34);
const FACET_LINE = withAlpha(hex(0xffffff), 0.28);
const HINT_DARK = hex(0x1f1812);
const HINT_GOLD = hex(0xffda75);
const BOLD = { weight: 'bold' } as const;
const BOLD_LEFT = { align: 'left', weight: 'bold' } as const;

const polyOuter: number[] = [];
const polyInner: number[] = [];
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

export const gridMetrics = (layout: Layout, size: number) => {
  const gap = size === 5 ? 6 : 8;
  const cell = (layout.board.width - gap * (size + 1)) / size;
  return { gap, cell, stride: cell + gap };
};

export function cellCentre2d(layout: Layout, size: number, row: number, col: number): [number, number] {
  const { gap, cell, stride } = gridMetrics(layout, size);
  return [layout.board.x + gap + col * stride + cell / 2, layout.board.y + gap + row * stride + cell / 2];
}

function fillPoly(out: number[], unit: readonly number[], cx: number, cy: number, radius: number): void {
  out.length = unit.length;
  for (let i = 0; i < unit.length; i += 2) {
    out[i] = cx + unit[i] * radius;
    out[i + 1] = cy + unit[i + 1] * radius;
  }
}

export function drawStone2d(r: Renderer, rank: number, cx: number, cy: number, cell: number, scale = 1): void {
  const stone = STONES[rank - 1];
  const radius = cell * stone.radius * scale;
  const inner = radius * 0.62;
  fillPoly(polyOuter, stone.unit, cx, cy + 2.5 * scale, radius);
  r.poly(polyOuter, SHADOW);
  fillPoly(polyOuter, stone.unit, cx, cy + 1.5 * scale, radius);
  r.poly(polyOuter, stone.rim);
  fillPoly(polyOuter, stone.unit, cx, cy, radius * 0.96);
  r.poly(polyOuter, stone.crown);
  fillPoly(polyInner, stone.unit, cx, cy, inner);
  r.poly(polyInner, stone.table);
  for (let i = 0; i < stone.unit.length; i += 2) {
    r.line(cx + stone.unit[i] * radius * 0.95, cy + stone.unit[i + 1] * radius * 0.95, cx + stone.unit[i] * inner, cy + stone.unit[i + 1] * inner, 1, FACET_LINE);
  }
  r.text(String(rank), cx, cy + 0.5, Math.max(12, cell * (rank >= 10 ? 0.34 : 0.4) * scale), stone.ink, BOLD);
}

export function drawBoard2d(r: Renderer, layout: Layout, state: RoundState, anims: readonly TileAnim[] | null, progress: number): void {
  const { board } = layout;
  const { theme } = r;
  r.clear(woodsOf(theme).planks[0]);
  drawFrame(r, board.x, board.y, board.width, board.height, woodsOf(theme).frame, 8, 12);
  r.rect(board.x, board.y, board.width, board.height, theme.dark ? FELT_NIGHT : FELT_DAY, roundOf(6));
  const well = theme.dark ? WELL_NIGHT : WELL_DAY;
  const { gap, cell, stride } = gridMetrics(layout, state.size);
  const originX = board.x + gap + cell / 2;
  const originY = board.y + gap + cell / 2;
  for (let row = 0; row < state.size; row++) {
    for (let col = 0; col < state.size; col++) {
      r.rect(board.x + gap + col * stride, board.y + gap + row * stride, cell, cell, well, roundOf(8));
    }
  }
  drawInset(r, board.x, board.y, board.width, board.height, 6, false);
  const t = r.reducedMotion || !anims ? 1 : progress;
  if (!anims || t >= 1) {
    for (let i = 0; i < state.cells.length; i++) {
      const rank = state.cells[i];
      if (!rank) continue;
      drawStone2d(r, rank, originX + (i % state.size) * stride, originY + Math.floor(i / state.size) * stride, cell);
    }
    return;
  }
  const slideT = Math.min(1, t / 0.65);
  const moveE = easeOut(slideT);
  const popScale = t < 0.65 ? 1 : 1 + 0.14 * Math.sin(((t - 0.65) / 0.35) * Math.PI);
  for (const a of anims) {
    if (a.kind === 'spawn' || ((a.kind === 'merge' || a.kind === 'absorbed') && t >= 0.65)) continue;
    const fx = originX + a.fromCol * stride;
    const fy = originY + a.fromRow * stride;
    const tx = originX + a.toCol * stride;
    const ty = originY + a.toRow * stride;
    drawStone2d(r, a.rank, fx + (tx - fx) * moveE, fy + (ty - fy) * moveE, cell);
  }
  for (const a of anims) {
    if (a.kind === 'merge' && t >= 0.65) {
      drawStone2d(r, a.rank + 1, originX + a.toCol * stride, originY + a.toRow * stride, cell, popScale);
    }
    if (a.kind === 'spawn' && t >= 0.4) {
      const spawnScale = 0.25 + 0.75 * easeOut((t - 0.4) / 0.6);
      drawStone2d(r, a.rank, originX + a.toCol * stride, originY + a.toRow * stride, cell, spawnScale);
    }
  }
}

export function drawHintArrow(r: Renderer, layout: Layout, dir: Dir): void {
  const { x, y, width, height } = layout.board;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const off = width * 0.34;
  const ax = dir === 'left' ? cx - off : dir === 'right' ? cx + off : cx;
  const ay = dir === 'up' ? cy - off : dir === 'down' ? cy + off : cy;
  const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  const dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
  const tx = ax + dx * 20;
  const ty = ay + dy * 20;
  const lx = ax - dy * 14;
  const ly = ay + dx * 14;
  const rx = ax + dy * 14;
  const ry = ay - dx * 14;
  r.line(ax - dx * 20, ay - dy * 20, tx, ty, 10, HINT_DARK);
  r.line(lx, ly, tx, ty, 10, HINT_DARK);
  r.line(rx, ry, tx, ty, 10, HINT_DARK);
  r.line(ax - dx * 20, ay - dy * 20, tx, ty, 5, HINT_GOLD);
  r.line(lx, ly, tx, ty, 5, HINT_GOLD);
  r.line(rx, ry, tx, ty, 5, HINT_GOLD);
}

export function drawOverlay(r: Renderer, layout: Layout, state: RoundState, hintDir: Dir | null, pressed: string | null, canUndo: boolean): void {
  const { goal, buttons, side, btnFont, goalFont } = layout;
  const { theme } = r;
  r.rect(goal.x, goal.y, goal.width, goal.height, theme.raised, roundOf(10));
  r.rect(goal.x, goal.y, goal.width, goal.height, theme.borderStrong, roundOf(10, 1.5));
  if (side) {
    drawStone2d(r, state.target, goal.x + goal.width / 2, goal.y + 34, 48);
    const label = goal.width < 140 ? texts.goalTiny(state.target) : texts.goalShort(state.target);
    r.text(label, goal.x + goal.width / 2, goal.y + 80, goalFont, theme.text, BOLD);
  } else {
    drawStone2d(r, state.target, goal.x + 28, goal.y + goal.height / 2, 38);
    r.text(texts.goalShort(state.target), goal.x + 56, goal.y + goal.height / 2, goalFont, theme.text, BOLD_LEFT);
  }
  const undoLook = canUndo ? 'ready' : 'flat';
  const uy = drawButton(r, buttons.undo, undoLook, pressed === 'undo', false, 12);
  const undoInk = buttonInk(theme, undoLook);
  const undoCx = buttons.undo.x + buttons.undo.width / 2;
  if (side && buttons.undo.width < 132) {
    r.text(texts.undo, undoCx, uy - btnFont * 0.58, btnFont, undoInk, BOLD);
    r.text(`(${state.undosLeft})`, undoCx, uy + btnFont * 0.58, btnFont, undoInk, BOLD);
  } else {
    r.text(`${texts.undo} (${state.undosLeft})`, undoCx, uy, btnFont, undoInk, BOLD);
  }
  const hy = drawButton(r, buttons.hint, 'strong', pressed === 'hint', false, 12);
  r.text(texts.hintBtn, buttons.hint.x + buttons.hint.width / 2, hy, btnFont, buttonInk(theme, 'strong'), BOLD);
  if (state.reached) {
    const fy = drawButton(r, buttons.finish, 'ready', pressed === 'finish', false, 12);
    r.text(texts.finish, buttons.finish.x + buttons.finish.width / 2, fy, btnFont, buttonInk(theme, 'ready'), BOLD);
  }
  if (hintDir) drawHintArrow(r, layout, hintDir);
}
