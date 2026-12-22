/** Drawing of Cascade. Reads the state, never changes it. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { BUTTONS, CELL, PANEL, WELL, type Button, type ButtonId } from './layout';
import { COLUMNS, ROWS, landPiece, placedCells, type Kind, type Piece } from './rules';
import { CLEAR_TIME, OVER_TIME, settledRows, type CascadeState } from './state';
import type { Texts } from './texts';

/** Mixing with the text colour keeps symbols readable in both the light and the dark theme. */
function inkOf(theme: Theme, kind: Kind): Color {
  if (kind === 'stone') return theme.textMuted;
  const base = theme.pieces[kind === 'leaf' ? 4 : kind === 'drop' ? 0 : 1];
  return mix(base, theme.text, 0.25);
}

/** Outlines around the origin, for a symbol about 1 unit wide. */
const LEAF: readonly number[] = (() => {
  // Two arcs that meet at the tips, tilted by 45 degrees.
  const outline: number[] = [];
  const steps = 8;
  for (const side of [1, -1]) {
    for (let i = 0; i < steps; i++) {
      const along = side * (i / steps - 0.5);
      const across = side * 0.23 * Math.cos(along * Math.PI);
      outline.push((along - across) * Math.SQRT1_2 * 1.15, (-along - across) * Math.SQRT1_2 * 1.15);
    }
  }
  return outline;
})();

const DROP: readonly number[] = (() => {
  // A round bottom joined to the tip by its two tangents.
  const outline: number[] = [0, -0.46];
  const radius = 0.28;
  const centre = 0.14;
  const tangent = Math.asin(radius / (centre + 0.46));
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const angle = -tangent + ((Math.PI + 2 * tangent) * i) / steps;
    outline.push(radius * Math.cos(angle), centre + radius * Math.sin(angle));
  }
  return outline;
})();

const STONE: readonly number[] = [
  -0.44, 0.1, -0.36, -0.14, -0.14, -0.28, 0.14, -0.26, 0.36, -0.1, 0.44, 0.12, 0.34, 0.26, -0.32, 0.27,
];

function drawOutline(r: Renderer, outline: readonly number[], cx: number, cy: number, size: number, color: Color): void {
  r.poly(outline.map((value, i) => value * size + (i % 2 === 0 ? cx : cy)), color);
}

/** `detail` is the colour of the small inner lines. */
function drawSymbol(r: Renderer, kind: Kind, cx: number, cy: number, size: number, ink: Color, detail: Color): void {
  const thin = size * 0.07;
  if (kind === 'leaf') {
    drawOutline(r, LEAF, cx, cy, size, ink);
    r.line(cx - size * 0.24, cy + size * 0.24, cx + size * 0.2, cy - size * 0.2, thin, detail);
  } else if (kind === 'drop') {
    drawOutline(r, DROP, cx, cy, size, ink);
    r.circle(cx - size * 0.1, cy + size * 0.18, size * 0.07, detail);
  } else if (kind === 'sun') {
    r.circle(cx, cy, size * 0.24, ink);
    for (let i = 0; i < 8; i++) {
      const dx = Math.cos((i * Math.PI) / 4) * size;
      const dy = Math.sin((i * Math.PI) / 4) * size;
      r.line(cx + dx * 0.36, cy + dy * 0.36, cx + dx * 0.45, cy + dy * 0.45, size * 0.09, ink);
    }
  } else {
    drawOutline(r, STONE, cx, cy, size, ink);
    r.line(cx - size * 0.18, cy - size * 0.1, cx + size * 0.08, cy - size * 0.12, thin, detail);
  }
}

function drawTile(r: Renderer, kind: Kind, cx: number, cy: number, size: number, alpha = 1): void {
  const ink = inkOf(r.theme, kind);
  const fill = mix(r.theme.raised, ink, 0.16);
  const side = size * 0.94;
  const left = cx - side / 2;
  const top = cy - side / 2;
  const radius = size * 0.2;
  r.rect(left, top, side, side, withAlpha(fill, alpha), { radius });
  r.rect(left, top, side, side, withAlpha(ink, 0.6 * alpha), { radius, stroke: size * 0.05 });
  drawSymbol(r, kind, cx, cy, size * 0.68, withAlpha(ink, alpha), withAlpha(fill, alpha));
}

const columnCentre = (x: number): number => WELL.x + (x + 0.5) * CELL;
const rowCentre = (y: number): number => WELL.y + (y + 0.5) * CELL;

function drawWell(r: Renderer): void {
  const { theme } = r;
  r.rect(WELL.x - 3, WELL.y - 3, WELL.width + 6, WELL.height + 6, theme.borderStrong, { radius: 8 });
  r.rect(WELL.x - 1, WELL.y - 1, WELL.width + 2, WELL.height + 2, theme.surface, { radius: 6 });
  for (let x = 1; x < COLUMNS; x += 2) {
    r.rect(WELL.x + x * CELL, WELL.y, CELL, WELL.height, withAlpha(theme.borderStrong, 0.12));
  }
}

function drawGrid(r: Renderer, state: Readonly<CascadeState>): void {
  const clearing = new Set(state.phase === 'clear' ? state.clears?.cells : []);
  // The tiles rest for the first third of the time, so the player sees what is about to go, then shrink.
  const scale = Math.min(1, Math.max(0, 1.5 * (1 - state.time / CLEAR_TIME)));
  state.grid.forEach((kind, i) => {
    if (!kind) return;
    const cx = columnCentre(i % COLUMNS);
    const row = Math.floor(i / COLUMNS);
    const cy = rowCentre(row);
    if (clearing.has(i)) {
      // With reduced motion the tiles rest as well, then go at once.
      if (!r.reducedMotion || scale === 1) drawTile(r, kind, cx, cy, CELL * scale, scale);
      const side = CELL * 0.94;
      r.rect(cx - side / 2, cy - side / 2, side, side, r.theme.accent, { radius: CELL * 0.2, stroke: 2 });
      return;
    }
    const distance = state.phase === 'settle' && !r.reducedMotion ? state.falls[i] : 0;
    drawTile(r, kind, cx, cy - (distance - settledRows(distance, state.time)) * CELL, CELL);
  });
}

function drawPiece(r: Renderer, state: Readonly<CascadeState>, piece: Piece): void {
  // The landing shadow is an empty outline with small symbols in full ink: they matter for the groups.
  for (const { x, y, kind } of placedCells(landPiece(state.grid, piece))) {
    const ink = inkOf(r.theme, kind);
    const side = CELL * 0.88;
    r.rect(columnCentre(x) - side / 2, rowCentre(y) - side / 2, side, side, withAlpha(ink, 0.7), { radius: CELL * 0.2, stroke: 1.5 });
    drawSymbol(r, kind, columnCentre(x), rowCentre(y), CELL * 0.5, ink, r.theme.surface);
  }
  for (const { x, y, kind } of placedCells(piece)) drawTile(r, kind, columnCentre(x), rowCentre(y), CELL);
}

/** Points of the current clear, just above the cleared cells so that they stay visible. */
function drawGain(r: Renderer, state: Readonly<CascadeState>, t: Texts): void {
  if (!state.clears) return;
  const { cells } = state.clears;
  const label = state.chain > 1 ? `${t.chain(state.chain)}  +${state.gained}` : `+${state.gained}`;
  const width = r.measureText(label, 17, { weight: 'bold' }) + 24;
  const height = 30;
  const meanX = cells.reduce((sum, i) => sum + columnCentre(i % COLUMNS), 0) / cells.length;
  // `cells` is in increasing order: the first one is in the highest row.
  const above = rowCentre(Math.floor(cells[0] / COLUMNS)) - CELL * 1.1;
  const cx = Math.max(WELL.x + width / 2 + 4, Math.min(WELL.x + WELL.width - width / 2 - 4, meanX));
  const cy = Math.max(WELL.y + height, above);
  r.rect(cx - width / 2, cy - height / 2, width, height, r.theme.inverse, { radius: height / 2 });
  r.text(label, cx, cy, 17, r.theme.textInverse, { weight: 'bold' });
}

function drawOver(r: Renderer, state: Readonly<CascadeState>, t: Texts): void {
  const amount = r.reducedMotion ? 1 : Math.min(1, state.time / OVER_TIME);
  r.rect(WELL.x, WELL.y, WELL.width, WELL.height, withAlpha(r.theme.background, 0.7 * amount));
  const cy = WELL.y + (ROWS * CELL) / 2;
  const width = 170;
  r.rect(WELL.x + (WELL.width - width) / 2, cy - 24, width, 48, withAlpha(r.theme.inverse, amount), { radius: 12 });
  r.text(t.over, WELL.x + WELL.width / 2, cy, 21, withAlpha(r.theme.textInverse, amount), { weight: 'bold' });
}

function drawNext(r: Renderer, piece: Piece, top: number, height: number): void {
  r.rect(PANEL.x, top, PANEL.width, height, r.theme.surface, { radius: 8 });
  r.rect(PANEL.x, top, PANEL.width, height, r.theme.border, { radius: 8, stroke: 1.5 });
  const xs = piece.cells.map((cell) => cell.x);
  const ys = piece.cells.map((cell) => cell.y);
  const middleX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const middleY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const size = 26;
  for (const { x, y, kind } of piece.cells) {
    drawTile(r, kind, PANEL.x + PANEL.width / 2 + (x - middleX) * size, top + height / 2 + (y - middleY) * size, size);
  }
}

const GROUP_EXAMPLE = [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1]] as const;

function drawPanel(r: Renderer, state: Readonly<CascadeState>, t: Texts): void {
  const { theme } = r;
  const cx = PANEL.x + PANEL.width / 2;
  const caption = (value: string, y: number) => r.text(value, cx, y, 13, theme.textSecondary);
  const figure = (value: string, y: number) => r.text(value, cx, y, 22, theme.text, { weight: 'bold' });

  caption(t.next, 16);
  drawNext(r, state.next, 28, 84);
  caption(state.calm ? t.pace : t.level, 136);
  figure(state.calm ? t.calm : String(state.level), 158);
  caption(t.bestChain, 192);
  figure(state.bestChain > 0 ? `×${state.bestChain}` : '–', 214);

  // Reminder of the two ways to clear.
  r.line(PANEL.x + 8, 244, PANEL.x + PANEL.width - 8, 244, 1.5, theme.border);
  r.text(t.toClear, cx, 264, 13, theme.text, { weight: 'bold' });
  const mini = 11;
  for (let i = 0; i < COLUMNS; i++) {
    r.rect(cx + (i - COLUMNS / 2) * mini + 0.5, 286, mini - 1, mini - 1, theme.textMuted, { radius: 2 });
  }
  caption(t.fullRow, 312);
  const size = 21;
  for (const [x, y] of GROUP_EXAMPLE) drawTile(r, 'leaf', cx + (x - 1.5) * size, 350 + y * size, size);
  caption(t.sameKind, 396);
  caption(t.sideBySide, 412);
}

function drawIcon(r: Renderer, id: ButtonId, cx: number, cy: number, color: Color): void {
  const width = 3.5;
  if (id === 'left' || id === 'right') {
    const side = id === 'left' ? -1 : 1;
    r.line(cx - side * 11, cy, cx + side * 11, cy, width, color);
    r.line(cx + side * 11, cy, cx + side * 3, cy - 8, width, color);
    r.line(cx + side * 11, cy, cx + side * 3, cy + 8, width, color);
  } else if (id === 'rotate') {
    // Three quarters of a circle, clockwise, ending with an arrow head.
    const radius = 10;
    const steps = 12;
    const at = (i: number) => {
      const angle = -Math.PI / 4 + (i * 1.5 * Math.PI) / steps;
      return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)] as const;
    };
    for (let i = 0; i < steps; i++) r.line(...at(i), ...at(i + 1), width, color);
    const [x, y] = at(steps);
    r.poly([x + 7, y - 5, x + 4, y + 7, x - 6, y - 3], color);
  } else {
    const instant = id === 'drop';
    const tip = cy + (instant ? 5 : 10);
    r.line(cx, cy - 11, cx, tip, width, color);
    r.line(cx, tip, cx - 8, tip - 8, width, color);
    r.line(cx, tip, cx + 8, tip - 8, width, color);
    if (instant) r.line(cx - 10, cy + 11, cx + 10, cy + 11, width, color);
  }
}

function drawButton(r: Renderer, button: Button, label: string, held: boolean): void {
  const { theme } = r;
  const { x, y, width, height } = button;
  r.rect(x, y, width, height, held ? theme.accent : theme.raised, { radius: 12 });
  r.rect(x, y, width, height, held ? theme.accent : theme.borderStrong, { radius: 12, stroke: 1.5 });
  const color = held ? theme.accentText : theme.text;
  drawIcon(r, button.id, x + width / 2, y + 24, color);
  r.text(label, x + width / 2, y + 50, 13, color);
}

export function drawGame(r: Renderer, state: Readonly<CascadeState>, isHeld: (button: ButtonId) => boolean, t: Texts): void {
  r.clear();
  drawWell(r);
  drawGrid(r, state);
  if (state.piece) drawPiece(r, state, state.piece);
  drawGain(r, state, t);
  if (state.phase === 'over') drawOver(r, state, t);
  drawPanel(r, state, t);
  for (const button of BUTTONS) drawButton(r, button, t.buttons[button.id], isHeld(button.id));
}
