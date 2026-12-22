/** The 2D view of Le Verger: board, fruit silhouettes, crates, moss, HUD and buttons. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { BAR_Y, buttonRects, centreX, centreY, fracX, fracY, HUD_HEIGHT, VIEW } from './layout';
import type { BoardGeom } from './layout';
import type { RunState, SpecialKind } from './rules';
import { colOf, rowOf } from './rules';
import type { Texts } from './texts';

export interface Palette {
  readonly fruits: readonly Color[];
  readonly fruitsLight: readonly Color[];
  readonly dark: Color;
  readonly light: Color;
  readonly leaf: Color;
  readonly leafDark: Color;
  readonly wood: Color;
  readonly woodDark: Color;
  readonly moss: Color;
  readonly mossLight: Color;
  readonly gold: Color;
  readonly shadow: Color;
}

/** Fruit index -> theme piece colour. Colour only ever doubles the silhouette. */
const PIECE_OF_FRUIT = [2, 4, 6, 7, 1, 0] as const;

export function createPalette(theme: Theme): Palette {
  const dark = theme.dark ? theme.background : theme.inverse;
  const bright = theme.dark ? theme.inverse : theme.background;
  const shade = (color: Color, amount: number) => mix(color, dark, amount);
  const light = (color: Color, amount: number) => mix(color, bright, amount);
  const fruits = PIECE_OF_FRUIT.map((i) => theme.pieces[i]);
  return {
    fruits,
    fruitsLight: fruits.map((c) => light(c, 0.45)),
    dark,
    light: bright,
    leaf: shade(theme.pieces[4], 0.25),
    leafDark: shade(theme.pieces[4], 0.5),
    wood: shade(theme.pieces[1], 0.35),
    woodDark: shade(theme.pieces[1], 0.6),
    moss: shade(theme.pieces[4], 0.45),
    mossLight: light(theme.pieces[4], 0.25),
    gold: light(theme.pieces[5], 0.15),
    shadow: withAlpha(dark, 0.18),
  };
}

/** One fruit as drawn this frame: position in fractional cell coordinates. */
export interface DisplayFruit {
  readonly id: number;
  readonly type: number;
  readonly special: SpecialKind;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly alpha: number;
  readonly leaf: boolean;
}

export interface BoardViewOpts {
  readonly selected: ReadonlySet<number>;
  readonly cursor: number;
  readonly hint: ReadonlySet<number>;
  /** 0..1 pulsing of the hint circles. */
  readonly hintPulse: number;
  /** Cell under the finger right now, or -1. */
  readonly pressedCell: number;
  /** Crates and moss as shown to the player: they change when a harvest lands, not when a swap starts. Defaults to the live state. */
  readonly crates?: readonly number[];
  readonly moss?: readonly boolean[];
}

const poly = (
  r: Renderer,
  points: readonly (readonly [number, number])[],
  color: Color,
) => r.poly(points.flatMap(([x, y]) => [x, y]), color);

function leafShape(r: Renderer, p: Palette, cx: number, cy: number, s: number, flip = 1): void {
  poly(
    r,
    [
      [cx, cy],
      [cx + flip * 0.55 * s, cy - 0.34 * s],
      [cx + flip * 0.98 * s, cy - 0.22 * s],
      [cx + flip * 0.5 * s, cy + 0.1 * s],
    ],
    p.leaf,
  );
}

function specialMark(r: Renderer, p: Palette, cx: number, cy: number, s: number, kind: SpecialKind, alpha: number): void {
  const band = withAlpha(p.light, alpha * 0.9);
  const ink = withAlpha(p.dark, alpha);
  if (kind === 'row') {
    r.rect(cx - 1.0 * s, cy - 0.16 * s, 2.0 * s, 0.32 * s, band, { radius: 0.1 * s });
    poly(r, [[cx - 0.95 * s, cy - 0.4 * s], [cx - 0.95 * s, cy + 0.4 * s], [cx - 1.45 * s, cy]], ink);
    poly(r, [[cx + 0.95 * s, cy - 0.4 * s], [cx + 0.95 * s, cy + 0.4 * s], [cx + 1.45 * s, cy]], ink);
  } else if (kind === 'col') {
    r.rect(cx - 0.16 * s, cy - 1.0 * s, 0.32 * s, 2.0 * s, band, { radius: 0.1 * s });
    poly(r, [[cx - 0.4 * s, cy - 0.95 * s], [cx + 0.4 * s, cy - 0.95 * s], [cx, cy - 1.45 * s]], ink);
    poly(r, [[cx - 0.4 * s, cy + 0.95 * s], [cx + 0.4 * s, cy + 0.95 * s], [cx, cy + 1.45 * s]], ink);
  }
}

/** Draws one fruit centred at (cx, cy); `size` is the cell size in logical units. */
export function drawFruit2D(
  r: Renderer,
  p: Palette,
  type: number,
  special: SpecialKind,
  cx: number,
  cy: number,
  size: number,
  alpha: number,
  scale: number,
): void {
  const s = (size * 0.34 * scale);
  if (alpha <= 0.01 || s <= 0) return;
  const body = withAlpha(p.fruits[Math.max(0, type) % 6], alpha);
  const light = withAlpha(p.fruitsLight[Math.max(0, type) % 6], alpha);
  const ink = withAlpha(p.dark, alpha);
  const leaf = withAlpha(p.leaf, alpha);
  const at = (dx: number, dy: number): [number, number] => [cx + dx * s, cy + dy * s];
  if (special === 'basket') {
    // A woven basket with three fruits on top: it has no kind of its own.
    for (const [i, dx] of [-0.62, 0, 0.62].entries()) {
      const [x, y] = at(dx, -0.52);
      r.circle(x, y, 0.42 * s, withAlpha(p.fruits[[2, 4, 0][i]], alpha));
    }
    poly(r, [at(-1.0, -0.05), at(1.0, -0.05), at(0.74, 1.0), at(-0.74, 1.0)], withAlpha(p.wood, alpha));
    const [hx1, hy1] = at(-0.85, -0.15);
    const [hx2, hy2] = at(-0.3, -1.05);
    const [hx3, hy3] = at(0.3, -1.05);
    const [hx4, hy4] = at(0.85, -0.15);
    r.line(hx1, hy1, hx2, hy2, 0.13 * s, ink);
    r.line(hx2, hy2, hx3, hy3, 0.13 * s, ink);
    r.line(hx3, hy3, hx4, hy4, 0.13 * s, ink);
    r.rect(cx - 1.06 * s, cy - 0.22 * s, 2.12 * s, 0.26 * s, withAlpha(p.woodDark, alpha), { radius: 0.08 * s });
    const [sx1, sy1] = at(-0.8, 0.42);
    const [sx2, sy2] = at(0.8, 0.42);
    r.line(sx1, sy1, sx2, sy2, 0.1 * s, ink);
    return;
  }
  switch (type) {
    case 0: { // apple: round, a stem and one leaf
      r.circle(cx, cy + 0.1 * s, 0.95 * s, body);
      const [tx, ty] = at(0, -0.72);
      const [bx, by] = at(0.1, -1.2);
      r.line(tx, ty, bx, by, 0.14 * s, ink);
      leafShape(r, { ...p, leaf } as Palette, bx, by, s);
      const [lx, ly] = at(-0.36, -0.28);
      r.circle(lx, ly, 0.2 * s, light);
      break;
    }
    case 1: { // pear: a small top over a big bottom
      r.circle(cx, cy + 0.3 * s, 0.8 * s, body);
      r.circle(cx, cy - 0.42 * s, 0.54 * s, body);
      const [tx, ty] = at(0, -0.85);
      const [bx, by] = at(0.08, -1.28);
      r.line(tx, ty, bx, by, 0.13 * s, ink);
      leafShape(r, { ...p, leaf } as Palette, bx, by, 0.8 * s);
      break;
    }
    case 2: { // plum: a tall oval with a crease
      const points = Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return at(Math.cos(a) * 0.84, Math.sin(a) * 1.0);
      });
      poly(r, points, body);
      const crease = [at(0.12, -0.82), at(-0.1, -0.3), at(-0.1, 0.25), at(0.08, 0.85)];
      for (let i = 0; i + 1 < crease.length; i++) {
        r.line(crease[i][0], crease[i][1], crease[i + 1][0], crease[i + 1][1], 0.1 * s, ink);
      }
      const [dx, dy] = at(0, -1.02);
      r.circle(dx, dy, 0.09 * s, ink);
      break;
    }
    case 3: { // strawberry: a pointed teardrop under a convex calyx, with seeds
      poly(r, [at(-0.88, -0.5), at(0.88, -0.5), at(0.6, 0.4), at(0, 1.08), at(-0.6, 0.4)], body);
      poly(r, [at(-0.42, -0.04), at(-0.95, -0.28), at(-0.42, -0.68), at(0.42, -0.68), at(0.95, -0.28), at(0.42, -0.04)], leaf);
      const [stemX1, stemY1] = at(0, -0.66);
      const [stemX2, stemY2] = at(0.06, -1.0);
      r.line(stemX1, stemY1, stemX2, stemY2, 0.12 * s, leaf);
      for (const [dx, dy] of [[-0.4, -0.05], [0.4, -0.05], [0, 0.35], [-0.25, 0.55], [0.25, 0.55]] as const) {
        const [x, y] = at(dx, dy);
        r.circle(x, y, 0.09 * s, light);
      }
      break;
    }
    case 4: { // cherry: one round fruit on a long stalk
      const [sx, sy] = at(-0.2, -0.3);
      const [mx, my] = at(0.28, -0.95);
      const [ex, ey] = at(0.8, -0.78);
      r.line(sx, sy, mx, my, 0.11 * s, ink);
      r.line(mx, my, ex, ey, 0.11 * s, ink);
      leafShape(r, { ...p, leaf } as Palette, ex, ey, 0.85 * s);
      r.circle(cx - 0.16 * s, cy + 0.32 * s, 0.74 * s, body);
      const [lx, ly] = at(-0.42, 0.08);
      r.circle(lx, ly, 0.18 * s, light);
      break;
    }
    default: { // grapes: a cluster of round fruits
      for (const [dx, dy] of [[-0.45, 0.18], [0.45, 0.18], [0, -0.42], [0, 0.62]] as const) {
        const [x, y] = at(dx, dy);
        r.circle(x, y, 0.52 * s, body);
      }
      const [tx, ty] = at(0, -0.85);
      const [bx, by] = at(0.06, -1.3);
      r.line(tx, ty, bx, by, 0.13 * s, ink);
      leafShape(r, { ...p, leaf } as Palette, bx, by, 0.85 * s);
      const [lx, ly] = at(-0.45, -0.42);
      r.circle(lx, ly, 0.15 * s, light);
      break;
    }
  }
  if (special !== 'none') specialMark(r, p, cx, cy, s, special, alpha);
}

function drawCrate(r: Renderer, p: Palette, cx: number, cy: number, cell: number, layers: number): void {
  const half = cell * 0.46;
  const plank = cell * 0.14;
  const wood = layers >= 2 ? p.woodDark : p.wood;
  r.rect(cx - half, cy + half - plank, half * 2, plank, wood, { radius: 2 });
  r.rect(cx - half, cy - half, half * 2, plank, wood, { radius: 2 });
  r.rect(cx - half, cy - half, plank, half * 2, wood, { radius: 2 });
  r.rect(cx + half - plank, cy - half, plank, half * 2, wood, { radius: 2 });
  if (layers >= 2) {
    r.line(cx - half + plank, cy + half - plank, cx + half - plank, cy - half + plank, plank * 0.7, p.woodDark);
    r.line(cx - half + plank, cy - half + plank, cx + half - plank, cy + half - plank, plank * 0.7, p.woodDark);
  }
}

function drawMoss(r: Renderer, p: Palette, cx: number, cy: number, cell: number, seed: number): void {
  const spots: readonly (readonly [number, number, number])[] = [
    [-0.32, -0.3, 0.2],
    [0.3, -0.34, 0.16],
    [-0.3, 0.34, 0.15],
    [0.34, 0.3, 0.21],
  ];
  spots.forEach(([dx, dy, rad], i) => {
    if ((seed + i * 7) % 5 === 4) return;
    r.circle(cx + dx * cell, cy + dy * cell, rad * cell, i % 2 ? p.mossLight : p.moss);
  });
}

function drawLeafToken(r: Renderer, p: Palette, cx: number, cy: number, cell: number): void {
  // Wholly inside the carrier's cell, up in its top-right corner, so the
  // fruit carrying the leaf is never in doubt.
  const at = (dx: number, dy: number): [number, number] => [cx + dx * cell, cy + dy * cell];
  poly(r, [at(0.04, -0.06), at(0.1, -0.28), at(0.36, -0.36), at(0.32, -0.12)], p.gold);
  const [x1, y1] = at(0.04, -0.06);
  const [x2, y2] = at(0.3, -0.3);
  r.line(x1, y1, x2, y2, cell * 0.055, p.leafDark);
}

export function drawBoard(r: Renderer, p: Palette, state: RunState, display: readonly DisplayFruit[], geom: BoardGeom, opts: BoardViewOpts): void {
  const { theme } = r;
  for (let cell = 0; cell < state.cols * state.rows; cell++) {
    if (!state.playable[cell]) continue;
    const x = geom.originX + colOf(state, cell) * geom.cell + 2;
    const y = geom.originY + rowOf(state, cell) * geom.cell + 2;
    const even = (colOf(state, cell) + rowOf(state, cell)) % 2 === 0;
    r.rect(x, y, geom.cell - 4, geom.cell - 4, even ? theme.surface : withAlpha(theme.surface, 0.55), { radius: 9 });
    if ((opts.moss ?? state.moss)[cell]) drawMoss(r, p, centreX(geom, colOf(state, cell)), centreY(geom, rowOf(state, cell)), geom.cell, cell);
  }
  for (const f of display) {
    const cx = fracX(geom, f.x);
    const cy = fracY(geom, f.y);
    r.rect(cx - geom.cell * 0.3, cy + geom.cell * 0.3, geom.cell * 0.6, geom.cell * 0.14, p.shadow, { radius: geom.cell * 0.07 });
    drawFruit2D(r, p, f.type, f.special, cx, cy, geom.cell, f.alpha, f.scale);
    if (f.leaf) drawLeafToken(r, p, cx, cy, geom.cell);
  }
  for (let cell = 0; cell < state.cols * state.rows; cell++) {
    const crates = opts.crates ?? state.crate;
    if (!state.playable[cell] || crates[cell] === 0) continue;
    drawCrate(r, p, centreX(geom, colOf(state, cell)), centreY(geom, rowOf(state, cell)), geom.cell, crates[cell]);
  }
  const strokeCell = (cell: number, color: Color, width: number, inset: number) => {
    const x = geom.originX + colOf(state, cell) * geom.cell + inset;
    const y = geom.originY + rowOf(state, cell) * geom.cell + inset;
    const side = geom.cell - inset * 2;
    r.rect(x, y, side, side, color, { radius: 9, stroke: width });
  };
  if (opts.pressedCell >= 0 && state.playable[opts.pressedCell]) {
    const x = geom.originX + colOf(state, opts.pressedCell) * geom.cell + 2;
    const y = geom.originY + rowOf(state, opts.pressedCell) * geom.cell + 2;
    r.rect(x, y, geom.cell - 4, geom.cell - 4, withAlpha(theme.text, 0.12), { radius: 9 });
  }
  for (const cell of opts.selected) if (state.playable[cell]) strokeCell(cell, theme.accent, 3.5, 3);
  for (const cell of opts.hint) {
    if (!state.playable[cell]) continue;
    strokeCell(cell, withAlpha(theme.warning, 0.55 + 0.4 * opts.hintPulse), 3.5, 5);
  }
  if (opts.cursor >= 0 && state.playable[opts.cursor]) {
    const x = geom.originX + colOf(state, opts.cursor) * geom.cell + 1.5;
    const y = geom.originY + rowOf(state, opts.cursor) * geom.cell + 1.5;
    const side = geom.cell - 3;
    const len = geom.cell * 0.28;
    const w = 4;
    const ink = theme.text;
    r.line(x, y + len, x, y, w, ink);
    r.line(x, y, x + len, y, w, ink);
    r.line(x + side - len, y, x + side, y, w, ink);
    r.line(x + side, y, x + side, y + len, w, ink);
    r.line(x + side, y + side - len, x + side, y + side, w, ink);
    r.line(x + side - len, y + side, x + side, y + side, w, ink);
    r.line(x + len, y + side, x, y + side, w, ink);
    r.line(x, y + side - len, x, y + side, w, ink);
  }
}

export interface HudInfo {
  readonly levelText: string;
  readonly goalText: string;
  readonly movesText: string;
  /** Fruit type to draw beside the goal, or -1. */
  readonly goalFruit: number;
}

export function drawHud(r: Renderer, p: Palette, info: HudInfo): void {
  const { theme } = r;
  r.rect(0, 0, VIEW.width, HUD_HEIGHT, theme.surface);
  r.line(0, HUD_HEIGHT, VIEW.width, HUD_HEIGHT, 1.5, theme.border);
  r.text(info.levelText, 10, HUD_HEIGHT / 2, 14, theme.textSecondary, { align: 'left', weight: 'bold' });
  const goalWidth = r.measureText(info.goalText, 16, { weight: 'bold' });
  const icon = info.goalFruit >= 0 ? 34 : 0;
  const startX = VIEW.width / 2 - (goalWidth + icon) / 2;
  if (info.goalFruit >= 0) drawFruit2D(r, p, info.goalFruit, 'none', startX + 13, HUD_HEIGHT / 2 - 1, 30, 1, 1);
  r.text(info.goalText, startX + icon + goalWidth / 2, HUD_HEIGHT / 2, 16, theme.text, { weight: 'bold' });
  r.text(info.movesText, VIEW.width - 10, HUD_HEIGHT / 2, 16, theme.accent, { align: 'right', weight: 'bold' });
}

export function drawButtons(
  r: Renderer,
  texts: Texts,
  mode: 'aventure' | 'libre',
  pressed: 'prev' | 'next' | 'hint' | 'shuffle' | null,
  focused: 'prev' | 'next' | 'hint' | 'shuffle' | null = null,
): void {
  const { theme } = r;
  r.rect(0, BAR_Y, VIEW.width, VIEW.height - BAR_Y, theme.surface);
  r.line(0, BAR_Y, VIEW.width, BAR_Y, 1.5, theme.border);
  const rects = buttonRects(mode);
  const draw = (id: 'prev' | 'next' | 'hint' | 'shuffle', label: string | null) => {
    const rect = rects[id];
    if (rect.width <= 0) return;
    const active = pressed === id;
    r.rect(rect.x, rect.y, rect.width, rect.height, active ? theme.accent : theme.raised, { radius: 10 });
    r.rect(rect.x, rect.y, rect.width, rect.height, withAlpha(theme.background, 0), {
      radius: 10,
      stroke: 1.5,
    });
    if (focused === id) {
      const ink = theme.accent;
      const t = 3.5;
      r.rect(rect.x - 3, rect.y - 3, rect.width + 6, t, ink);
      r.rect(rect.x - 3, rect.y + rect.height - 0.5, rect.width + 6, t, ink);
      r.rect(rect.x - 3, rect.y - 3, t, rect.height + 6, ink);
      r.rect(rect.x + rect.width - 0.5, rect.y - 3, t, rect.height + 6, ink);
    }
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    if (label === null) {
      const dir = id === 'prev' ? -1 : 1;
      r.line(cx - dir * 8, cy - 11, cx + dir * 8, cy, 4, active ? theme.accentText : theme.text);
      r.line(cx + dir * 8, cy, cx - dir * 8, cy + 11, 4, active ? theme.accentText : theme.text);
    } else {
      r.text(label, cx, cy, 16, active ? theme.accentText : theme.text, { weight: 'bold' });
    }
  };
  draw('prev', null);
  draw('hint', texts.hintButton);
  draw('next', null);
  draw('shuffle', texts.shuffleButton);
}
