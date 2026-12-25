/** Drawing of Cascade. Reads the state, never changes it. */
import { mix, withAlpha } from '../../gl/color';
import { drawButton as drawIvory, inkOf as buttonInk } from '../../gl/ivory';
import type { Color, Renderer, Theme } from '../../gl/types';
import { drawFrame, drawInset, woodsOf } from '../../gl/wood';
import { BUTTONS, CELL, PANEL, WELL, type Button, type ButtonId } from './layout';
import { COLUMNS, ROWS, landPiece, placedCells, type Kind, type Piece } from './rules';
import { CLEAR_TIME, DROP_TIME, OVER_TIME, settledRows, type CascadeState, type Drop } from './state';
import { texts } from './texts';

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

/** A tile at rest: pale, with its symbol and border in ink. */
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

/** A tile of the falling piece, the strongest element of the well: full ink, a lit top, a shaded base and a light symbol. */
function drawFallingTile(r: Renderer, kind: Kind, cx: number, cy: number): void {
  const { theme } = r;
  const ink = inkOf(theme, kind);
  const side = CELL * 0.94;
  const left = cx - side / 2;
  const top = cy - side / 2;
  const base = CELL * 0.1;
  const radius = CELL * 0.2;
  r.rect(left, top, side, side, mix(ink, theme.dark ? theme.background : theme.text, theme.dark ? 0.5 : 0.75), { radius });
  r.rect(left, top, side, side - base, ink, { radius });
  r.rect(left + radius, top + 1.5, side - 2 * radius, 2, withAlpha(theme.dark ? theme.text : theme.raised, 0.6), { radius: 1 });
  drawSymbol(r, kind, cx, cy - base / 2, CELL * 0.68, theme.raised, ink);
}

const columnCentre = (x: number): number => WELL.x + (x + 0.5) * CELL;
const rowCentre = (y: number): number => WELL.y + (y + 0.5) * CELL;

function drawWell(r: Renderer): void {
  const { theme } = r;
  drawFrame(r, WELL.x, WELL.y, WELL.width, WELL.height, woodsOf(theme).frame, 7, 9);
  r.rect(WELL.x, WELL.y, WELL.width, WELL.height, theme.surface);
  for (let x = 1; x < COLUMNS; x += 2) {
    r.rect(WELL.x + x * CELL, WELL.y, CELL, WELL.height, withAlpha(theme.borderStrong, 0.07));
  }
  drawInset(r, WELL.x, WELL.y, WELL.width, WELL.height, 3, false);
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

interface Span { x: number; top: number; bottom: number }

/** Rows covered by the piece in each of its columns. No shape has a hole. */
function spansOf(piece: Piece): Span[] {
  const cells = placedCells(piece);
  return [...new Set(cells.map((cell) => cell.x))].map((x) => {
    const ys = cells.filter((cell) => cell.x === x).map((cell) => cell.y);
    return { x, top: Math.min(...ys), bottom: Math.max(...ys) };
  });
}

/** Lights the columns from just under the piece down to the bottom of the place `rows` lower. */
function drawBeam(r: Renderer, spans: readonly Span[], rows: number, alpha: number): void {
  for (const { x, bottom } of spans) {
    r.rect(WELL.x + x * CELL, WELL.y + (bottom + 1) * CELL, CELL, rows * CELL, withAlpha(r.theme.text, alpha));
  }
}

const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Dashes around the whole piece, not around each cell. */
function drawDashes(r: Renderer, piece: Piece, color: Color): void {
  const cells = placedCells(piece);
  const edge = CELL / 2 - 1.5;
  const half = 2.25;
  for (const { x, y } of cells) {
    for (const [dx, dy] of SIDES) {
      if (cells.some((cell) => cell.x === x + dx && cell.y === y + dy)) continue;
      const cx = columnCentre(x) + dx * edge;
      const cy = rowCentre(y) + dy * edge;
      const alongX = Math.abs(dy);
      const alongY = Math.abs(dx);
      // Three dashes a side, evenly spaced from one cell to the next.
      for (const at of [-CELL / 3, 0, CELL / 3]) {
        r.line(
          cx + alongX * (at - half), cy + alongY * (at - half), cx + alongX * (at + half), cy + alongY * (at + half), 1.5, color,
        );
      }
    }
  }
}

/**
 * Where the piece would land: lit columns that end in a dashed outline. Neutral, without fill colour, symbol or relief,
 * so that only one piece seems to fall. Gone as soon as the piece touches that place.
 */
function drawShadow(r: Renderer, state: Readonly<CascadeState>, piece: Piece): void {
  const landed = landPiece(state.grid, piece);
  const rows = landed.y - piece.y;
  const spans = spansOf(piece);
  if (spans.some(({ top, bottom }) => rows <= bottom - top + 1)) return;
  drawBeam(r, spans, rows, 0.08);
  // The same ink stands out more on a dark well.
  drawDashes(r, landed, withAlpha(r.theme.text, r.theme.dark ? 0.25 : 0.35));
}

/** Links the place where the piece was let go to the place where it landed. */
function drawTrail(r: Renderer, { from, rows, age }: Readonly<Drop>): void {
  // With reduced motion the trail does not fade: it rests, softer, then goes.
  drawBeam(r, spansOf(from), rows, 0.28 * (r.reducedMotion ? 0.5 : 1 - age / DROP_TIME));
}

/** Points of the current clear, just above the cleared cells so that they stay visible. */
function drawGain(r: Renderer, state: Readonly<CascadeState>): void {
  if (!state.clears) return;
  const { cells } = state.clears;
  const label = state.chain > 1 ? `${texts.chain(state.chain)}  +${state.gained}` : `+${state.gained}`;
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

function drawOver(r: Renderer, state: Readonly<CascadeState>): void {
  const amount = r.reducedMotion ? 1 : Math.min(1, state.time / OVER_TIME);
  r.rect(WELL.x, WELL.y, WELL.width, WELL.height, withAlpha(r.theme.background, 0.7 * amount));
  const cy = WELL.y + (ROWS * CELL) / 2;
  const width = 170;
  r.rect(WELL.x + (WELL.width - width) / 2, cy - 24, width, 48, withAlpha(r.theme.inverse, amount), { radius: 12 });
  r.text(texts.over, WELL.x + WELL.width / 2, cy, 21, withAlpha(r.theme.textInverse, amount), { weight: 'bold' });
}

function drawNext(r: Renderer, piece: Piece, top: number, height: number): void {
  r.rect(PANEL.x + 4, top, PANEL.width - 8, height, woodsOf(r.theme).shades[0], { radius: 8 });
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

function drawPanel(r: Renderer, state: Readonly<CascadeState>): void {
  const { theme } = r;
  const cx = PANEL.x + PANEL.width / 2;
  // A card of the paper of the theme: the small tiles on it are those of the well.
  r.rect(PANEL.x, 6, PANEL.width, WELL.height + 5, woodsOf(theme).shades[1], { radius: 10 });
  r.rect(PANEL.x, 3, PANEL.width, WELL.height + 5, theme.borderStrong, { radius: 10 });
  r.rect(PANEL.x, 1, PANEL.width, WELL.height + 5, theme.raised, { radius: 10 });
  const caption = (value: string, y: number) => r.text(value, cx, y, 13, theme.textSecondary);
  const figure = (value: string, y: number) => r.text(value, cx, y, 22, theme.text, { weight: 'bold' });

  caption(texts.next, 16);
  drawNext(r, state.next, 28, 84);
  caption(state.calm ? texts.pace.label : texts.level, 136);
  figure(state.calm ? texts.calm : String(state.level), 158);
  caption(texts.best, 192);
  figure(state.bestChain > 0 ? `×${state.bestChain}` : '–', 214);

  // Reminder of the two ways to clear.
  r.line(PANEL.x + 8, 244, PANEL.x + PANEL.width - 8, 244, 1.5, theme.border);
  r.text(texts.toClear, cx, 264, 13, theme.text, { weight: 'bold' });
  const mini = 11;
  for (let i = 0; i < COLUMNS; i++) {
    r.rect(cx + (i - COLUMNS / 2) * mini + 0.5, 286, mini - 1, mini - 1, theme.textMuted, { radius: 2 });
  }
  caption(texts.fullRow, 312);
  const size = 21;
  for (const [x, y] of GROUP_EXAMPLE) drawTile(r, 'leaf', cx + (x - 1.5) * size, 350 + y * size, size);
  caption(texts.same, 396);
  caption(texts.side, 412);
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

function drawButton(r: Renderer, button: Button, held: boolean): void {
  const { theme } = r;
  const { x, width } = button;
  const middle = drawIvory(r, button, 'ready', held, false, 14);
  const color = buttonInk(theme, 'ready');
  drawIcon(r, button.id, x + width / 2, middle - 7, color);
  r.text(button.label, x + width / 2, middle + 18, 13, color);
}

export function drawGame(r: Renderer, state: Readonly<CascadeState>, isHeld: (button: ButtonId) => boolean): void {
  // The table shows only between the well, the card and the buttons: too little for its planks.
  r.clear(woodsOf(r.theme).planks[0]);
  drawWell(r);
  if (state.piece) drawShadow(r, state, state.piece);
  if (state.drop) drawTrail(r, state.drop);
  drawGrid(r, state);
  if (state.piece) {
    for (const { x, y, kind } of placedCells(state.piece)) drawFallingTile(r, kind, columnCentre(x), rowCentre(y));
  }
  drawGain(r, state);
  if (state.phase === 'over') drawOver(r, state);
  drawPanel(r, state);
  for (const button of BUTTONS) drawButton(r, button, isHeld(button.id));
}
