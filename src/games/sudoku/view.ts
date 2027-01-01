import { tokensOf } from '../../core/canvasWords';
/**
 * Drawing only. Order: fills, grid lines, frames and marks, then symbols, so that nothing covers a text.
 * Every meaning has a shape: thick frame for the selection, plain and dashed frames for a hint, bar under
 * equal symbols, cross beside a repeated one, bold (or filled) for the starting symbols.
 */
import type { Renderer } from '../../core/contract';
import { tied } from '../../core/words';
import { mix } from '../../gl/color';
import { drawButton, drawUndo, inkOf } from '../../gl/ivory';
import type { Color } from '../../gl/types';
import { woodsOf } from '../../gl/wood';
import type { State } from './game';
import { BOARD, PANEL, PANEL_KEYS, PLAY_KEYS, cellBox, type Key } from './layout';
import { geometryOf, valuesOf, type Size } from './rules';
import type { SymbolMode, Texts } from './texts';

const FONT: Record<Size, { main: number; note: number; noteCols: number }> = {
  4: { main: 40, note: 22, noteCols: 2 },
  6: { main: 30, note: 15, noteCols: 3 },
  9: { main: 22, note: 12.5, noteCols: 3 },
};
/** Keys are close to each other and narrow: their corners are less round than those of the other buttons. */
const KEY_RADIUS = 14;
const UNDO_SIZE = 12;
const LABEL = { one: 14, two: 13, digit: 24, lineHeight: 15 };
export const PANEL_TEXT = { size: 14, lineHeight: 19, lines: 4, width: PANEL.width - 16 };

function luminance([r, g, b]: Color): number {
  const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast ratio of two opaque colours. */
export function contrast(a: Color, b: Color): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** `color`, moved towards the text colour until it reads at 4.5:1 on `fill`. */
function readable(color: Color, fill: Color, text: Color): Color {
  for (let amount = 0; amount < 1; amount += 0.1) {
    const candidate = mix(color, text, amount);
    if (contrast(candidate, fill) >= 4.6) return candidate;
  }
  return text;
}

/** Lines of a text. A lone punctuation mark stays with the word before it. */
export function wrap(r: Pick<Renderer, 'measureText'>, text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const [word, join] of tokensOf(tied(text))) {
    const longer = lines.length ? `${lines[lines.length - 1]}${join}${word}` : word;
    if (lines.length && r.measureText(longer, size) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Circle, square, triangle or diamond. */
function drawShape(r: Renderer, value: number, cx: number, cy: number, half: number, color: Color, filled: boolean) {
  const stroke = filled ? undefined : Math.max(2.5, half * 0.17);
  if (value === 1) return r.circle(cx, cy, half, color, { stroke });
  if (value === 2) return r.rect(cx - half * 0.9, cy - half * 0.9, half * 1.8, half * 1.8, color, { stroke });
  const points = value === 3
    ? [cx, cy - half, cx + half, cy + half * 0.8, cx - half, cy + half * 0.8]
    : [cx, cy - half, cx + half, cy, cx, cy + half, cx - half, cy];
  if (stroke === undefined) return r.poly(points, color);
  for (let i = 0; i < points.length; i += 2) {
    const next = (i + 2) % points.length;
    r.line(points[i], points[i + 1], points[next], points[next + 1], stroke, color);
  }
}

function drawSymbol(r: Renderer, mode: SymbolMode, value: number, x: number, y: number, size: number, color: Color, strong: boolean) {
  if (mode === 'shapes') drawShape(r, value, x, y, size * 0.45, color, strong);
  else r.text(String(value), x, y, size, color, { weight: strong ? 'bold' : 'normal' });
}

function drawDashedFrame(r: Renderer, x: number, y: number, side: number, color: Color) {
  const dashes = 4;
  const step = side / (dashes * 2 - 1);
  for (let i = 0; i < dashes; i++) {
    const from = i * 2 * step;
    const to = from + step;
    r.line(x + from, y, x + to, y, 1.8, color);
    r.line(x + from, y + side, x + to, y + side, 1.8, color);
    r.line(x, y + from, x, y + to, 1.8, color);
    r.line(x + side, y + from, x + side, y + to, 1.8, color);
  }
}

/** The value whose cells stand out: the one of the hint, else the picked one, else the one of the selected cell. */
function activeValue({ hint, tool, grid }: State, selected: number | null): number {
  if (hint?.hint.kind === 'eliminate') return hint.hint.values.length === 1 ? hint.hint.values[0] : 0;
  if (hint?.hint.kind === 'place') return hint.hint.value;
  if (typeof tool === 'number' && !hint) return tool;
  return selected === null ? 0 : grid[selected];
}

function drawBoard(r: Renderer, state: State) {
  const { theme } = r;
  const { size, mode, grid, notes, given, hint, conflicts, win } = state;
  const { cellCount, boxCols, boxRows, peers } = geometryOf(size);
  const pitch = BOARD.size / size;
  const font = FONT[size];
  const cells = Array.from({ length: cellCount }, (_, cell) => cell);

  // During a gesture on the board, everything shows the cell that a release would choose.
  const selected = state.hot && 'cell' in state.hot ? state.hot.cell : state.selected;
  const unitShown = hint && (hint.hint.kind === 'place' || hint.hint.kind === 'eliminate') ? hint.hint.unit : null;
  const washed = new Set(unitShown ? unitShown.cells : selected === null ? [] : [...peers[selected], selected]);
  const active = activeValue(state, selected);

  const fills = cells.map((cell) => {
    let fill = given[cell] ? mix(theme.raised, theme.text, 0.09) : theme.raised;
    if (win !== null) {
      const reached = r.reducedMotion || win >= (Math.floor(cell / size) + (cell % size)) * 0.04;
      return reached ? mix(fill, theme.success, 0.25) : fill;
    }
    if (washed.has(cell)) fill = mix(fill, theme.accent, 0.14);
    return active && grid[cell] === active ? mix(fill, theme.accent, 0.16) : fill;
  });
  for (const cell of cells) {
    const { x, y } = cellBox(size, cell);
    r.rect(x, y, pitch, pitch, fills[cell]);
  }

  for (const thick of [false, true]) {
    for (let i = 0; i <= size; i++) {
      const at = BOARD.x + i * pitch;
      const [width, color] = thick ? [2, theme.textSecondary] : [1, theme.borderStrong];
      if ((i % boxCols === 0) === thick) r.line(at, BOARD.y, at, BOARD.y + BOARD.size, width, color);
      if ((i % boxRows === 0) === thick) r.line(BOARD.x, at, BOARD.x + BOARD.size, at, width, color);
    }
  }

  if (hint && 'because' in hint.hint) {
    for (const cell of hint.hint.because) {
      const { x, y } = cellBox(size, cell);
      r.rect(x + 0.5, y + 0.5, pitch - 1, pitch - 1, theme.text, { stroke: 2 });
    }
    if (hint.hint.kind === 'eliminate') {
      for (const { cell } of hint.hint.removals) {
        const { x, y } = cellBox(size, cell);
        drawDashedFrame(r, x + 1.5, y + 1.5, pitch - 3, theme.text);
      }
    }
  }
  // An elimination is about several cells: the selection would be one mark too many.
  if (selected !== null && (state.hot || hint?.hint.kind !== 'eliminate')) {
    const { x, y } = cellBox(size, selected);
    r.rect(x - 1, y - 1, pitch + 2, pitch + 2, theme.accent, { stroke: 3.2, radius: 2 });
  }

  for (const cell of cells) {
    const { x, y } = cellBox(size, cell);
    const cx = x + pitch / 2;
    const cy = y + pitch / 2;
    const value = grid[cell];
    if (value) {
      if (value === active && win === null) r.rect(cx - pitch * 0.2, y + pitch - 6, pitch * 0.4, 2, theme.text);
      if (conflicts.has(cell)) {
        const half = pitch * 0.086;
        const [mx, my] = [x + pitch * 0.825, y + pitch * 0.175];
        const color = readable(theme.error, fills[cell], theme.text);
        r.line(mx - half, my - half, mx + half, my + half, 2, color);
        r.line(mx + half, my - half, mx - half, my + half, 2, color);
      }
      drawSymbol(r, mode, value, cx, cy, font.main, theme.text, given[cell]);
      continue;
    }
    const mask = hint?.candidates.get(cell) ?? notes[cell];
    const color = readable(theme.textSecondary, fills[cell], theme.text);
    const slot = (pitch - 4) / font.noteCols;
    const slotHeight = (pitch - 4) / Math.ceil(size / font.noteCols);
    for (const note of valuesOf(mask)) {
      const nx = x + 2 + ((note - 1) % font.noteCols + 0.5) * slot;
      const ny = y + 2 + (Math.floor((note - 1) / font.noteCols) + 0.5) * slotHeight;
      drawSymbol(r, mode, note, nx, ny, font.note, color, mode === 'shapes' || note === active);
    }
  }
}

function drawKey(r: Renderer, state: State, key: Key, lines: readonly string[] | null) {
  const { theme } = r;
  const { id, x, y, width, height } = key;
  const toggle = id === 'notes' || id === 'digitFirst';
  const on = id === 'notes' ? state.notesOn : id === 'digitFirst' ? state.digitFirst : state.tool !== null && id === state.tool;
  const pressed = state.hot !== null && 'key' in state.hot && state.hot.key === id;
  const strong = on || id === 'apply';
  if (pressed || state.focus === id) r.rect(x - 2.5, y - 2.5, width + 5, height + 5, theme.text, { stroke: 2.5, radius: KEY_RADIUS + 2.5 });
  if (id === 'undo') return drawUndo(r, key, state.canUndo ? 'ready' : 'flat', pressed, false, UNDO_SIZE, KEY_RADIUS, lines?.join(' '));
  const cy = drawButton(r, key, strong ? 'strong' : 'ready', pressed, false, KEY_RADIUS);

  const color = inkOf(theme, strong ? 'strong' : 'ready');
  // The two modes have a lamp, lit while they are on. A picked digit or eraser has a bar.
  if (toggle) r.rect(x + 7, cy - 11, 4, 22, color, { radius: 2, stroke: on ? undefined : 1 });
  else if (on) r.rect(x + width / 2 - 14, cy + 14.5, 28, 3, color, { radius: 1.5 });
  const cx = toggle ? x + (width + 9) / 2 : x + width / 2;
  if (typeof id === 'number') return drawSymbol(r, state.mode, id, cx, cy, LABEL.digit, color, true);
  const size = lines!.length > 1 ? LABEL.two : LABEL.one;
  lines!.forEach((line, i) => r.text(line, cx, cy + (i - (lines!.length - 1) / 2) * LABEL.lineHeight, size, color, { weight: 'bold' }));
}

export function drawGame(r: Renderer, state: State, texts: Texts): void {
  const { theme } = r;
  const { hint, mode, size } = state;
  const labels = texts.keys;
  // The table shows only between the keys: too little for its planks. The board is a slab on it: its edge below, and its shade.
  const { planks, shades } = woodsOf(theme);
  r.clear(planks[0]);
  r.rect(BOARD.x - 1, BOARD.y + BOARD.size, BOARD.size + 2, 4.5, shades[2], { radius: 2 });
  r.rect(BOARD.x - 1, BOARD.y + BOARD.size, BOARD.size + 2, 3, theme.borderStrong, { radius: 1 });
  drawBoard(r, state);
  if (!hint) {
    for (const key of PLAY_KEYS[size]) {
      const { id } = key;
      const label = typeof id === 'number' || id === 'close' || id === 'apply' ? null
        : id === 'digitFirst' ? labels.digitFirst[mode] : labels[id];
      drawKey(r, state, key, label);
    }
    return;
  }
  r.rect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, theme.raised, { radius: 9 });
  r.rect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, theme.borderStrong, { radius: 9, stroke: 1.5 });
  const lines = wrap(r, hint.text, PANEL_TEXT.size, PANEL_TEXT.width);
  lines.forEach((line, i) => {
    const y = PANEL.y + PANEL.height / 2 + (i - (lines.length - 1) / 2) * PANEL_TEXT.lineHeight;
    r.text(line, PANEL.x + PANEL.width / 2, y, PANEL_TEXT.size, theme.text);
  });
  for (const key of PANEL_KEYS) drawKey(r, state, key, key.id === 'close' ? labels.close : labels.apply[hint.hint.kind]);
}
