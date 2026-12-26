/** 2D travertine and slate courtyard board with brass corner clamps and carved relief stones. */
import type { Layout } from '../../boards/types';
import { drawPanel } from '../../boards/view';
import type { CircleOptions, Color, RectOptions, Renderer } from '../../gl/types';
import { type Sandwich, SIZE } from './rules';

/** Both stone sides keep >= 3.1:1 luminance contrast against all four square tones in 2D, day 3D and evening 3D. */
export const TRAVERTINE: Color = [0.44, 0.40, 0.34, 1];
export const TRAVERTINE_ALT: Color = [0.42, 0.38, 0.32, 1];
export const SLATE: Color = [0.34, 0.38, 0.43, 1];
export const SLATE_ALT: Color = [0.36, 0.40, 0.45, 1];
export const JOINT_DARK: Color = [0.22, 0.21, 0.19, 1];
export const OBSIDIAN: Color = [0.035, 0.040, 0.046, 1];
export const OBSIDIAN_RIM: Color = [0.10, 0.105, 0.115, 1];
export const ALABASTER: Color = [0.97, 0.96, 0.93, 1];
export const ALABASTER_RIM: Color = [0.85, 0.83, 0.78, 1];
export const BRASS: Color = [0.78, 0.62, 0.32, 1];
export const BRASS_DARK: Color = [0.56, 0.42, 0.18, 1];
export const STONE_FRAME: Color = [0.22, 0.19, 0.16, 1];
export const STONE_TABLE_DAY: Color = [0.60, 0.56, 0.49, 1];
export const STONE_TABLE_EVE: Color = [0.26, 0.23, 0.21, 1];

const LAST_WASH: Color = [0.88, 0.72, 0.38, 0.24];
const SHADOW: Color = [0.06, 0.05, 0.04, 0.34];
const YARD_DAY: Color = [0.68, 0.64, 0.57, 1];
const YARD_DAY_LINE: Color = [0.56, 0.52, 0.45, 1];
const YARD_EVE: Color = [0.18, 0.16, 0.15, 1];
const YARD_EVE_LINE: Color = [0.12, 0.11, 0.10, 1];

const FRAME_LAST: RectOptions = { radius: 2, stroke: 2.4 };
const DIAMOND_OPT: RectOptions = { rotation: Math.PI / 4 };
const RING_OPT: CircleOptions = { stroke: 2.2 };
const RING_SMALL: CircleOptions = { stroke: 1.5 };

/** Per-render snapshot updated in `plate(position, 0)` just before `drawFlat`/`drawSolid`. */
export const boardState = { lastFrom: -1, lastTo: -1 };

export function readBoard(position: Sandwich): void {
  const last = position.lastMove;
  boardState.lastFrom = last < 0 ? -1 : last >> 6;
  boardState.lastTo = last < 0 ? -1 : last & 63;
}

/** Deterministic two-tone stone variation for a cell. */
export function isAltTone(row: number, col: number): boolean {
  return ((row * 7 + col * 13) & 3) === 0;
}

/** Obsidian stones show a raised brass centre boss; alabaster stones show a dark ring and carved diamond inlay. */
export function drawFlatPiece(r: Renderer, x: number, y: number, radius: number, piece: number): void {
  const topY = y - radius * 0.03;
  r.circle(x, y + radius * 0.08, radius * 1.02, SHADOW);
  if (piece === 1) {
    r.circle(x, y, radius, OBSIDIAN_RIM);
    r.circle(x, topY, radius * 0.86, OBSIDIAN);
    r.circle(x, topY, radius * 0.58, OBSIDIAN_RIM, RING_SMALL);
    r.circle(x, topY, radius * 0.28, BRASS_DARK);
    r.circle(x, topY - radius * 0.02, radius * 0.20, BRASS);
    return;
  }
  r.circle(x, y, radius, ALABASTER_RIM);
  r.circle(x, topY, radius * 0.86, ALABASTER);
  r.circle(x, topY, radius * 0.62, SLATE, radius < 13 ? RING_SMALL : RING_OPT);
  const outer = radius * 0.44;
  const inner = radius * 0.21;
  r.rect(x - outer / 2, topY - outer / 2, outer, outer, OBSIDIAN, DIAMOND_OPT);
  r.rect(x - inner / 2, topY - inner / 2, inner, inner, ALABASTER, DIAMOND_OPT);
}

/** Draws a calm stone courtyard behind the 2D board, matching day and evening moods. */
export function drawFlatYard(r: Renderer, layout: Layout): void {
  const bg = r.theme.dark ? YARD_EVE : YARD_DAY;
  const seam = r.theme.dark ? YARD_EVE_LINE : YARD_DAY_LINE;
  r.rect(-480, -480, r.width + 960, r.height + 960, bg);
  const step = layout.cell * 2.5;
  const cx = layout.x + layout.cell * 3.5;
  const cy = layout.y + layout.cell * 3.5;
  for (let i = -3; i <= 3; i++) {
    const gx = cx + i * step;
    const gy = cy + i * step;
    r.line(gx, -480, gx, r.height + 480, 1.5, seam);
    r.line(-480, gy, r.width + 480, gy, 1.5, seam);
  }
}

export function drawFlat(r: Renderer, layout: Layout): void {
  const { cell } = layout;
  const left = layout.x - cell / 2;
  const top = layout.y - cell / 2;
  const span = cell * 8;
  const inset = Math.max(0.8, cell * 0.025);
  drawPanel(r, SIZE, layout, JOINT_DARK, 2);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const dark = (row + col) % 2 === 1;
      const alt = isAltTone(row, col);
      const color = dark ? (alt ? SLATE_ALT : SLATE) : (alt ? TRAVERTINE_ALT : TRAVERTINE);
      r.rect(left + col * cell + inset, top + row * cell + inset, cell - inset * 2, cell - inset * 2, color);
    }
  }
  // Brass corner clamps visibly mark the four corner-capture squares.
  const arm = cell * 0.56;
  const thick = Math.max(3, cell * 0.09);
  const dot = Math.max(1.6, cell * 0.036);
  for (let sy = 0; sy < 2; sy++) {
    for (let sx = 0; sx < 2; sx++) {
      const cx = sx === 0 ? left - thick * 0.3 : left + span - arm + thick * 0.3;
      const cy = sy === 0 ? top - thick * 0.3 : top + span - thick * 0.7;
      const vx = sx === 0 ? left - thick * 0.3 : left + span - thick * 0.7;
      const vy = sy === 0 ? top - thick * 0.3 : top + span - arm + thick * 0.3;
      r.rect(cx, cy, arm, thick, BRASS);
      r.rect(vx, vy, thick, arm, BRASS);
      r.circle(vx + thick / 2, cy + thick / 2, dot, BRASS_DARK);
    }
  }
  for (let i = 0; i < 2; i++) {
    const square = i === 0 ? boardState.lastFrom : boardState.lastTo;
    if (square < 0) continue;
    const sx = left + (square & 7) * cell + 2;
    const sy = top + (square >> 3) * cell + 2;
    r.rect(sx, sy, cell - 4, cell - 4, LAST_WASH);
    r.rect(sx, sy, cell - 4, cell - 4, BRASS, FRAME_LAST);
  }
}
