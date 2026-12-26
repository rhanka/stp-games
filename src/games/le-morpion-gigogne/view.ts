/** 2D carved slate board with brass grid lines, clear active frames, and large tokens over won grids. */
import type { Layout } from '../../boards/types';
import { drawPanel } from '../../boards/view';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { type Nested, SIZE, SUB_CELLS } from './rules';

export const SLATE: Color = [0.435, 0.471, 0.514, 1];
export const GROOVE: Color = [0.23, 0.255, 0.295, 1];
export const BRASS: Color = [0.788, 0.643, 0.361, 1];
export const ACTIVE_FRAME: Color = [0.96, 0.78, 0.34, 1];
export const DARK: Color = [0.075, 0.09, 0.115, 1];
export const LIGHT: Color = [0.945, 0.933, 0.898, 1];
const ACTIVE_WASH: Color = [0.95, 0.8, 0.4, 0.16];
const WIN_WASH: [Color, Color] = [[0.08, 0.1, 0.13, 0.34], [0.95, 0.94, 0.9, 0.28]];
const DRAW_WASH: Color = [0.12, 0.14, 0.18, 0.38];

const ROT_POS = { rotation: Math.PI / 4, radius: 1.5 };
const ROT_NEG = { rotation: -Math.PI / 4, radius: 1.5 };
const FRAME_BOLD = roundOf(2, 3.6);
const FRAME_EDGE = roundOf(2, 1.4);
const FRAME_OPEN = roundOf(2, 2.4);

/** Per-render snapshot read synchronously in `plate(position, 0)` just before `drawFlat`/`drawSolid`. */
export const boardState = {
  subs: new Int8Array(9),
  totals: new Int8Array(9),
  seen: new Int8Array(9),
  forced: -1,
  ended: false,
  inBoard: false,
  left: 0,
  top: 0,
  cell: 37,
};

export function readBoard(position: Nested): void {
  boardState.subs.set(position.subs);
  boardState.forced = position.forced;
  boardState.ended = position.end() !== null;
  // Reset per render so 3D plate icons cannot carry stale counters across calls or instances.
  boardState.inBoard = false;
  boardState.seen.fill(0);
  boardState.totals.fill(0);
  for (let s = 0; s < 9; s++) {
    if (position.subs[s] !== 1 && position.subs[s] !== 2) continue;
    let count = 0;
    for (const cell of SUB_CELLS[s]) if (position.board[cell] !== 0) count++;
    boardState.totals[s] = count;
  }
}

function drawCross(r: Renderer, x: number, y: number, radius: number): void {
  const len = radius * 1.84;
  const thick = radius * 0.44;
  r.rect(x - len / 2, y - thick / 2, len, thick, DARK, ROT_POS);
  r.rect(x - len / 2, y - thick / 2, len, thick, DARK, ROT_NEG);
}

function drawRing(r: Renderer, x: number, y: number, radius: number): void {
  r.circle(x, y, radius, DARK);
  r.circle(x, y, radius * 0.84, LIGHT);
  r.circle(x, y, radius * 0.42, DARK);
}

/** Draws a dark cross or light ring; on the last piece of a won subgrid, caps that grid with a large token. */
export function drawFlatPiece(r: Renderer, x: number, y: number, radius: number, piece: number): void {
  if (piece === 1) drawCross(r, x, y, radius);
  else drawRing(r, x, y, radius);
  const { left, top, cell, totals, seen, subs, inBoard } = boardState;
  const side = cell * 9;
  if (!inBoard || x < left || x > left + side || y < top || y > top + side) return;
  const sub = Math.min(2, Math.floor((y - top) / (3 * cell))) * 3 + Math.min(2, Math.floor((x - left) / (3 * cell)));
  if (totals[sub] === 0) return;
  seen[sub]++;
  if (seen[sub] !== totals[sub]) return;
  const cx = left + ((sub % 3) * 3 + 1.5) * cell;
  const cy = top + (Math.floor(sub / 3) * 3 + 1.5) * cell;
  if (subs[sub] === 1) drawCross(r, cx, cy, cell * 1.18);
  else drawRing(r, cx, cy, cell * 1.14);
}

export function drawFlat(r: Renderer, layout: Layout): void {
  const { cell } = layout;
  const left = layout.x - cell / 2;
  const top = layout.y - cell / 2;
  const span = cell * 9;
  const subSpan = cell * 3;
  boardState.left = left;
  boardState.top = top;
  boardState.cell = cell;
  boardState.seen.fill(0);
  boardState.inBoard = true;
  drawPanel(r, SIZE, layout, SLATE, 3);
  for (let s = 0; s < 9; s++) {
    const sx = left + (s % 3) * subSpan;
    const sy = top + Math.floor(s / 3) * subSpan;
    const owner = boardState.subs[s];
    if (owner === 1 || owner === 2) r.rect(sx, sy, subSpan, subSpan, WIN_WASH[owner - 1]);
    else if (owner === 3) r.rect(sx, sy, subSpan, subSpan, DRAW_WASH);
    else if (!boardState.ended && (boardState.forced === s || boardState.forced === -1)) r.rect(sx, sy, subSpan, subSpan, ACTIVE_WASH);
  }
  for (let i = 1; i < 9; i++) {
    const major = i % 3 === 0;
    const color = major ? BRASS : GROOVE;
    const width = major ? 3.2 : 1.2;
    r.line(left + i * cell, top, left + i * cell, top + span, width, color);
    r.line(left, top + i * cell, left + span, top + i * cell, width, color);
  }
  if (boardState.ended) return;
  for (let s = 0; s < 9; s++) {
    if (boardState.subs[s] !== 0) continue;
    const sx = left + (s % 3) * subSpan + 2;
    const sy = top + Math.floor(s / 3) * subSpan + 2;
    const box = subSpan - 4;
    if (boardState.forced === s) {
      r.rect(sx - 1, sy - 1, box + 2, box + 2, DARK, FRAME_EDGE);
      r.rect(sx, sy, box, box, ACTIVE_FRAME, FRAME_BOLD);
    } else if (boardState.forced === -1) {
      r.rect(sx, sy, box, box, ACTIVE_FRAME, FRAME_OPEN);
    }
  }
}
