/** Colours shared by both views, the buttons, the keyboard cursor, and the 2D view. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { type Ink, type Mark, marksOf } from './art';
import {
  type Button, buttonRect, BUTTONS, type Cursor, faceAt, type Frame, type Look, paintingOrder, type Rect, sameTarget, type Target,
} from './board';
import type { Motion, Spot } from './motion';
import { type Board, isFree, type Round } from './rules';
import { fr } from './texts';
import type { Kind } from './tiles';

/** Everything a view shows. */
export interface Scene {
  readonly round: Round;
  readonly motion: Motion;
  readonly frame: Frame;
  /** What the finger plays if it leaves now. */
  readonly pressed: Target | null;
  /** Null as long as the keyboard is not used. */
  readonly cursor: Cursor | null;
}

/** The tiles of the 2D view are flat, but each layer still shows its edge. */
export const LOOK_2D: Look = { depth: 1.24, liftX: 0.07, liftY: 0.09 };

/** How a tile looks. Each state changes a shape, never only a colour: a frame, its width, or marks in the corners. */
export type Style = 'blocked' | 'free' | 'marked' | 'pressed' | 'hinted' | 'selected';

export interface Palette {
  table: Color;
  shadow: Color;
  face: Color;
  faceBlocked: Color;
  edge: Color;
  edgeBlocked: Color;
  back: Color;
  backBlocked: Color;
  inks: Readonly<Record<Ink, Color>>;
  inksBlocked: Readonly<Record<Ink, Color>>;
  /** Frame of a tile. A blocked tile has none. */
  frames: Readonly<Record<Style, Color>>;
  spark: Color;
}

const luminance = ([r, g, b]: Color) => {
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

export function contrast(a: Color, b: Color): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** The colour, moved towards `end` until it stands out enough from the ground. */
function standOut(color: Color, ground: Color, end: Color, least: number): Color {
  let result = color;
  for (let amount = 0.05; amount < 1 && contrast(result, ground) < least; amount += 0.05) result = mix(color, end, amount);
  return result;
}

const FRAME_WIDTH: Readonly<Record<Style, number>> = { blocked: 0, free: 0.035, marked: 0.09, pressed: 0.09, hinted: 0.09, selected: 0.11 };
/** Width of the frame for a tile of width 1. */
export const frameWidth = (style: Style): number => FRAME_WIDTH[style];

/** Least contrast of a drawing on a blocked tile. */
export const BLOCKED_INK = 1.9;

let last: { theme: Theme; palette: Palette } | null = null;

/** Mixed once for each theme. */
export function paletteOf(theme: Theme): Palette {
  if (last?.theme !== theme) last = { theme, palette: createPalette(theme) };
  return last.palette;
}

function createPalette(theme: Theme): Palette {
  const [blue, orange, red, teal, green, gold, purple, pink] = theme.pieces;
  const table = mix(theme.background, teal, theme.dark ? 0.16 : 0.34);
  const face = theme.dark ? mix(mix(theme.raised, theme.text, 0.2), gold, 0.05) : mix(theme.raised, gold, 0.1);
  const faceBlocked = theme.dark ? mix(theme.raised, theme.text, 0.06) : mix(mix(theme.raised, theme.text, 0.26), teal, 0.1);
  const end = theme.text;
  const strong = (color: Color, least = 3) => standOut(color, face, end, least);
  const inks: Record<Ink, Color> = {
    blue: strong(blue, 3.4),
    orange: strong(orange, 2.4),
    red: strong(red),
    teal: strong(teal, 2.6),
    green: strong(green),
    gold: strong(gold, 1.9),
    purple: strong(purple),
    pink: strong(pink, 2.2),
    brown: strong(theme.dark ? mix(orange, theme.background, 0.25) : mix(orange, theme.text, 0.5)),
    ink: end,
    pale: theme.dark ? mix(face, theme.text, 0.8) : mix(face, gold, 0.12),
    dot: theme.dark ? theme.background : theme.text,
    face,
  };
  // Quieter than on a free tile, but still clear enough to plan ahead.
  const faded = Object.fromEntries(Object.entries(inks).map(([ink, color]) =>
    [ink, standOut(mix(color, faceBlocked, 0.3), faceBlocked, end, BLOCKED_INK)])) as Record<Ink, Color>;
  const accent = standOut(theme.accent, face, end, 3);
  return {
    table,
    shadow: withAlpha(theme.dark ? mix(theme.background, theme.textInverse, 0.5) : theme.inverse, theme.dark ? 0.34 : 0.15),
    face,
    faceBlocked,
    edge: mix(face, theme.dark ? theme.background : theme.text, 0.2),
    edgeBlocked: mix(faceBlocked, theme.dark ? theme.background : theme.text, 0.2),
    back: mix(green, theme.dark ? theme.background : theme.text, 0.3),
    backBlocked: mix(mix(green, theme.dark ? theme.background : theme.text, 0.3), faceBlocked, 0.4),
    inks,
    inksBlocked: { ...faded, face: faceBlocked, pale: mix(faceBlocked, inks.pale, 0.3) },
    frames: {
      blocked: faceBlocked,
      free: mix(face, theme.text, 0.42),
      marked: standOut(red, face, end, 3),
      pressed: accent,
      hinted: standOut(orange, face, end, 2.6),
      selected: accent,
    },
    spark: theme.dark ? gold : mix(orange, gold, 0.4),
  };
}

export function styleOf({ round, motion, pressed }: Scene, tile: number, free: boolean): Style {
  if (tile === round.selected) return 'selected';
  if (free && pressed?.type === 'tile' && pressed.tile === tile) return 'pressed';
  if (motion.isMarked(tile)) return 'marked';
  if (round.hint?.includes(tile)) return 'hinted';
  return free ? 'free' : 'blocked';
}

// --- 2D ------------------------------------------------------------------------------------------------------------------

const spot: Spot = { x: 0, y: 0, z: 0 };

/** `half` is half the width of the tile. */
function drawMark(r: Renderer, mark: Mark, cx: number, cy: number, half: number, color: Color): void {
  const x = cx + mark.x * half;
  const y = cy + mark.y * half;
  if (mark.shape === 'disc') r.circle(x, y, mark.r * half, color);
  else if (mark.shape === 'bar') {
    const w = mark.w * half;
    const h = mark.h * half;
    r.rect(x - w / 2, y - h / 2, w, h, color, { rotation: mark.turn, radius: Math.min(w, h) * 0.2 });
  } else {
    const cos = Math.cos(mark.turn) * half;
    const sin = Math.sin(mark.turn) * half;
    const at = (px: number, py: number) => [x + px * cos - py * sin, y + px * sin + py * cos];
    r.poly([...at(0, -mark.h / 2), ...at(mark.w / 2, mark.h / 2), ...at(-mark.w / 2, mark.h / 2)], color);
  }
}

/** Share of the half width kept for the drawing, so that it stays inside the frame. */
export const ART_SCALE = 0.86;

export function drawArt(r: Renderer, kind: Kind, cx: number, cy: number, half: number, inks: Readonly<Record<Ink, Color>>): void {
  for (const mark of marksOf(kind)) drawMark(r, mark, cx, cy, half * ART_SCALE, inks[mark.ink]);
}

function drawTile(r: Renderer, c: Palette, frame: Frame, kind: Kind, style: Style, free: boolean, at: Spot, size = 1): void {
  const full = faceAt(frame, at.x, at.y, at.z);
  const gap = frame.scale * 0.015;
  const width = (full.width - 2 * gap) * size;
  const height = (full.height - 2 * gap) * size;
  if (width < 1) return;
  const x = full.x + (full.width - width) / 2;
  const y = full.y + (full.height - height) / 2;
  const radius = width * 0.12;
  const dx = frame.liftX * frame.scale * size;
  const dy = frame.liftY * frame.scale * size;
  // The edge: the back of the tile in one colour, then the side of its face.
  r.rect(x - dx, y + dy, width, height, free ? c.back : c.backBlocked, { radius });
  r.rect(x - dx * 0.5, y + dy * 0.5, width, height, free ? c.edge : c.edgeBlocked, { radius });
  r.rect(x, y, width, height, free ? c.face : c.faceBlocked, { radius });
  drawArt(r, kind, x + width / 2, y + height / 2, width / 2, free ? c.inks : c.inksBlocked);
  const line = frameWidth(style) * width;
  if (line === 0) return;
  const color = c.frames[style];
  r.rect(x, y, width, height, color, { radius, stroke: line });
  if (style === 'hinted' || style === 'marked') drawDiamonds(r, style, x, y, width, height, color);
}

/** In the corners of a hinted tile, in the middle of the sides of one that blocks another. In half sizes, from the middle. */
export const DIAMONDS: Readonly<Record<'hinted' | 'marked', readonly (readonly [x: number, y: number])[]>> = {
  hinted: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  marked: [[0, -1], [-1, 0], [1, 0], [0, 1]],
};

function drawDiamonds(r: Renderer, style: 'hinted' | 'marked', x: number, y: number, width: number, height: number, color: Color): void {
  const size = width * 0.2;
  for (const [i, j] of DIAMONDS[style]) {
    r.rect(x + ((i + 1) * width - size) / 2, y + ((j + 1) * height - size) / 2, size, size, color, { rotation: Math.PI / 4 });
  }
}

function drawShadow(r: Renderer, c: Palette, frame: Frame, at: Spot): void {
  const { x, y, width, height } = faceAt(frame, at.x, at.y, at.z);
  const radius = width * 0.14;
  r.rect(x - 1, y + 2, width + 6, height + 6, c.shadow, { radius });
  r.rect(x, y + 1, width + 3, height + 4, c.shadow, { radius });
}

export function drawScene2D(r: Renderer, scene: Scene): void {
  const c = paletteOf(r.theme);
  const { round: { board, selected, hint }, motion, frame } = scene;
  const { slots } = board.layout;
  const still = r.reducedMotion;
  const pose = (tile: number) => motion.pose(tile, tile === selected, hint?.includes(tile) ?? false, still, spot);
  r.clear(c.table);
  const tiles = paintingOrder(board);
  // Layer by layer, the shadows before the tiles: a shadow falls on what is lower, never on a neighbour of the same height.
  const flying: number[] = [];
  for (let from = 0; from < tiles.length;) {
    const { z } = slots[board.slotOf[tiles[from]]];
    let to = from;
    while (to < tiles.length && slots[board.slotOf[tiles[to]]].z === z) to++;
    for (let i = from; i < to; i++) if (still || !motion.moves(tiles[i])) drawShadow(r, c, frame, pose(tiles[i]));
    for (let i = from; i < to; i++) {
      const tile = tiles[i];
      if (tile === selected || (!still && motion.moves(tile))) flying.push(tile);
      else drawOne(tile);
    }
    from = to;
  }
  for (const tile of flying) drawOne(tile);
  if (!still) {
    for (const leaving of motion.leaving) {
      const size = motion.flight(leaving, spot);
      drawTile(r, c, frame, board.kinds[leaving.tile], 'free', true, spot, size);
    }
  }
  drawOver(r, scene);

  function drawOne(tile: number) {
    const free = isFree(board, tile);
    drawTile(r, c, frame, board.kinds[tile], styleOf(scene, tile, free), free, pose(tile));
  }
}

// --- Over the tiles, in both views -----------------------------------------------------------------------------------------

/** Sparkles, the answer to a tap on the table, the cursor and the buttons. */
export function drawOver(r: Renderer, scene: Scene): void {
  const { round, motion, frame, cursor, pressed } = scene;
  const c = paletteOf(r.theme);
  if (!r.reducedMotion) {
    for (let i = 0; i < motion.leaving.length; i += 2) {
      const t = motion.sparkle(motion.leaving[i]);
      if (t <= 0 || t >= 1) continue;
      const { to } = motion.leaving[i];
      const other = motion.leaving[i + 1].to;
      const face = faceAt(frame, (to.x + other.x) / 2, to.y, to.z);
      const size = frame.scale * 0.16 * (1 - t);
      for (let spark = 0; spark < 8; spark++) {
        const angle = (spark * Math.PI) / 4 + 0.3;
        const reach = frame.scale * (0.5 + 0.7 * t);
        r.rect(face.x + face.width / 2 + Math.cos(angle) * reach - size / 2, face.y + face.height / 2 + Math.sin(angle) * reach - size / 2, size, size, c.spark, { rotation: angle });
      }
    }
  }
  if (motion.ring) {
    const t = r.reducedMotion ? 0.5 : Math.min(1, (motion.time - motion.ring.start) * 2);
    r.circle(motion.ring.x, motion.ring.y, 8 + 14 * t, withAlpha(r.theme.text, 0.6 * (1 - t) + 0.1), { stroke: 3 });
  }
  if (cursor?.type === 'tile' && round.board.slotOf[cursor.tile] >= 0) {
    const at = motion.pose(cursor.tile, cursor.tile === round.selected, round.hint?.includes(cursor.tile) ?? false, r.reducedMotion, spot);
    drawCursor(r, faceAt(frame, at.x, at.y, at.z));
  }
  for (const button of BUTTONS) {
    const target: Target = { type: 'button', button };
    drawButton(r, button, round, sameTarget(pressed, target), sameTarget(cursor, target));
  }
}

/** Outside of the tile, so that it hides neither its drawing nor its frame. */
function drawCursor(r: Renderer, { x, y, width, height }: Rect): void {
  r.rect(x - 5, y - 5, width + 10, height + 10, r.theme.background, { radius: 10, stroke: 6 });
  r.rect(x - 4, y - 4, width + 8, height + 8, r.theme.text, { radius: 9, stroke: 3.5 });
}

const isUseful = (button: Button, { history }: Board) => button !== 'undo' || history.length > 0;

function drawButton(r: Renderer, button: Button, round: Round, pressed: boolean, focused: boolean): void {
  const { theme } = r;
  const { x, y, width, height } = buttonRect(button);
  // When no pair is left, the two ways out stand out.
  const wayOut = round.stuck && button !== 'hint' && isUseful(button, round.board);
  const filled = pressed || wayOut;
  const color = filled ? theme.accentText : isUseful(button, round.board) ? theme.text : theme.textMuted;
  r.rect(x, y, width, height, filled ? theme.accent : theme.raised, { radius: 10 });
  r.rect(x, y, width, height, filled ? theme.accent : theme.borderStrong, { radius: 10, stroke: 1.5 });
  if (pressed) r.rect(x + 3, y + 3, width - 6, height - 6, theme.accentText, { radius: 7, stroke: 1.5 });
  if (focused) {
    r.rect(x - 1, y - 1, width + 2, height + 2, theme.background, { radius: 11, stroke: 5 });
    r.rect(x, y, width, height, theme.text, { radius: 10, stroke: 3 });
  }
  const label = fr.buttons[button];
  const size = 14;
  const icon = 18;
  const text = r.measureText(label, size, { weight: 'bold' });
  const left = x + (width - icon - 6 - text) / 2;
  drawIcon(r, button, left + icon / 2, y + height / 2, color);
  r.text(label, left + icon + 6, y + height / 2, size, color, { align: 'left', weight: 'bold' });
}

function drawIcon(r: Renderer, button: Button, x: number, y: number, color: Color): void {
  const path = (points: readonly (readonly [number, number])[], width = 2) => {
    for (let i = 1; i < points.length; i++) {
      r.line(x + points[i - 1][0], y + points[i - 1][1], x + points[i][0], y + points[i][1], width, color);
    }
  };
  if (button === 'undo') {
    path([[-5, -3], [2, -3], [5.5, -1], [6.5, 2], [5, 5], [2, 6], [-3, 6]]);
    r.poly([x - 9, y - 3, x - 3, y - 8, x - 3, y + 2], color);
  } else if (button === 'hint') {
    r.circle(x, y - 2, 6.5, color, { stroke: 2 });
    r.rect(x - 3, y + 4, 6, 2, color);
    r.rect(x - 2, y + 7, 4, 2, color);
  } else {
    path([[-8, -5], [-4, -5], [3, 5], [5, 5]]);
    path([[-8, 5], [-4, 5], [3, -5], [5, -5]]);
    for (const side of [-5, 5]) r.poly([x + 9, y + side, x + 4, y + side - 4, x + 4, y + side + 4], color);
  }
}
