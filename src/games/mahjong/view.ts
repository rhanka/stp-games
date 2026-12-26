/** Colours shared by both views, the buttons, the keyboard cursor, and the 2D view. */
import { contrast, hex, mix, withAlpha } from '../../gl/color';
import { BRASS, drawButton, drawUndo, inkOf, IVORY } from '../../gl/ivory';
import type { Color, RectOptions, Renderer, Theme } from '../../gl/types';
import type { Material } from '../../gl3d/materials';
import type { Mood } from '../../gl3d/moods';
import { STUFFS } from '../../gl3d/stuffs';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import { type Ink, type Mark, marksOf, outline, type Point2 } from './art';
import {
  type Button, buttonRect, BUTTONS, type Cursor, faceAt, type Frame, type Look, paintingOrder, type Rect, sameTarget, type Target,
} from './board';
import type { Motion, Spot } from './motion';
import { type Board, isFree, type Round } from './rules';
import type { TableBounds } from './table3d';
import { texts } from './texts';
import { type Level, TILE_WIDTH, type TileShape } from './tileMesh';
import type { Kind } from './tiles';

export { contrast };

/** Everything a view shows. */
export interface Scene {
  readonly round: Round;
  readonly motion: Motion;
  readonly frame: Frame;
  /** What the finger plays if it leaves now. */
  readonly pressed: Target | null;
  /** Null as long as the keyboard is not used. */
  readonly cursor: Cursor | null;
  /** Lazy age-specific look, or undefined for the default adult salon look. */
  readonly skin?: TileSkin;
}

export interface PaletteSpec {
  readonly table: Color;
  readonly wood: Color;
  readonly woodPlank: Color;
  readonly trayRail: Color;
  readonly brassLine: Color;
  readonly shadow: Color;
  readonly face: Color;
  readonly faceBlocked: Color;
  readonly freeInkGround?: Color;
  readonly edge: Color;
  readonly edgeBlocked: Color;
  readonly joint: Color;
  readonly jointTrim?: Color;
  readonly back: Color;
  readonly backBlocked: Color;
  readonly end: Color;
  readonly pale: Color;
  readonly inks: Readonly<Record<'blue' | 'orange' | 'red' | 'teal' | 'green' | 'gold' | 'purple' | 'pink' | 'brown', Color>>;
  readonly frames: Readonly<{ free: Color; selected: Color; selectedLight?: Color; hinted: Color; marked: Color }>;
  readonly spark: Color;
}

/** Declarative specification for an age-specific look loaded lazily from parts/<id>.ts. */
export interface TileSkin {
  readonly id: string;
  readonly shape: TileShape;
  readonly day: PaletteSpec;
  readonly evening: PaletteSpec;
  readonly lit?: PaletteSpec;
  readonly faceMaterial: Material;
  readonly backMaterial: Material;
  readonly jointMaterial: Material;
  readonly matMaterial: Material;
  readonly railMaterial: Material;
  readonly plankMaterial: Material;
  readonly moodDay?: Mood;
  readonly moodEvening?: Mood;
  readonly lampColor?: Vec3;
  readonly plankTones: readonly Color[];
  readonly seamWood: Color;
  readonly railBevelLight: Color;
  readonly railInnerDark: Color;
  readonly trimColor: Color;
  readonly drawProps?: (sub: Renderer3D, bounds: TableBounds, dark: boolean, level: Level) => void;
  readonly propShadows?: (r3: Renderer3D, bounds: TableBounds, dark: boolean) => void;
}

/** The tiles of the 2D view are flat, with a crisp two-layer bevel edge. */
export const LOOK_2D: Look = { depth: 1.24, liftX: 0.08, liftY: 0.1 };

/** How a tile looks. Each state changes a shape, never only a colour: a frame, its width, or marks in the corners. */
export type Style = 'blocked' | 'free' | 'marked' | 'pressed' | 'hinted' | 'selected';

export interface Palette {
  table: Color;
  wood: Color;
  woodPlank: Color;
  trayRail: Color;
  brassLine: Color;
  shadow: Color;
  face: Color;
  faceBlocked: Color;
  edge: Color;
  edgeBlocked: Color;
  joint: Color;
  jointTrim?: Color;
  back: Color;
  backBlocked: Color;
  inks: Readonly<Record<Ink, Color>>;
  inksBlocked: Readonly<Record<Ink, Color>>;
  /** Frame of a tile. A blocked tile has none. */
  frames: Readonly<Record<Style, Color>>;
  /** Optional bright outer ring paired with `frames.selected` for a light-and-dark double frame. */
  selectedLight?: Color;
  spark: Color;
}

/** Design-system approved inks on ivory (#efe3c8). */
const DS_RED = hex(0xa3261f);
const DS_GREEN = hex(0x1d6a42);
const DS_BLUE = hex(0x1f4e86);
const DS_INK = hex(0x2a2320);
/** Physical mineral lacquer pigments used by lit 3D tiles in both day and evening. */
const LIT_PIECES = { orange: hex(0x7c4526), teal: hex(0x1c7577), gold: hex(0x9a6206), purple: hex(0x6d4a9e), pink: hex(0xb13468) };
const LIT_ACCENT = hex(0x8a4b0c);
const JOINT_DARK = hex(0x3a2414);

/** The colour, moved towards `end` until it stands out enough from the ground. */
function standOut(color: Color, ground: Color, end: Color, least: number): Color {
  let result = color;
  for (let step = 1; step <= 20 && contrast(result, ground) < least; step++) result = mix(color, end, step / 20);
  return result;
}

const FRAME_WIDTH: Readonly<Record<Style, number>> = { blocked: 0, free: 0.015, marked: 0.072, pressed: 0.068, hinted: 0.072, selected: 0.084 };
/** Width of the frame for a tile of width 1. */
export const frameWidth = (style: Style): number => FRAME_WIDTH[style];

/** Least contrast of a drawing on a blocked tile. */
export const BLOCKED_INK = 3.05;

let lastPalette: { theme: Theme; skinId: string; palette: Palette } | null = null;
let lastPalette3D: { theme: Theme; skinId: string; palette: Palette } | null = null;

/** Mixed once for each theme and look (2D and plain unlit 3D). */
export function paletteOf(theme: Theme, skin?: TileSkin): Palette {
  const skinId = skin?.id ?? 'salon';
  if (lastPalette?.theme !== theme || lastPalette.skinId !== skinId) {
    lastPalette = { theme, skinId, palette: skin ? createSkinPalette(theme, false, skin) : createPalette(theme, false) };
  }
  return lastPalette.palette;
}

/** Physical daytime albedo for lit 3D rendering so evening lamplight never makes brown or muddy tiles. */
export function palette3DOf(theme: Theme, skin?: TileSkin): Palette {
  const skinId = skin?.id ?? 'salon';
  if (lastPalette3D?.theme !== theme || lastPalette3D.skinId !== skinId) {
    lastPalette3D = { theme, skinId, palette: skin ? createSkinPalette(theme, true, skin) : createPalette(theme, true) };
  }
  return lastPalette3D.palette;
}

function createSkinPalette(theme: Theme, lit3d: boolean, skin: TileSkin): Palette {
  const spec = lit3d ? (skin.lit ?? skin.day) : theme.dark ? skin.evening : skin.day;
  const { face, faceBlocked, end, pale } = spec;
  const strong = (color: Color) => standOut(color, spec.freeInkGround ?? faceBlocked, end, lit3d ? 3.3 : 3.15);
  const inks: Record<Ink, Color> = {
    blue: strong(spec.inks.blue),
    orange: strong(spec.inks.orange),
    red: strong(spec.inks.red),
    teal: strong(spec.inks.teal),
    green: strong(spec.inks.green),
    gold: strong(spec.inks.gold),
    purple: strong(spec.inks.purple),
    pink: strong(spec.inks.pink),
    brown: strong(spec.inks.brown),
    ink: end,
    pale,
    dot: end,
    face,
  };
  const blockedMin = lit3d ? BLOCKED_INK + (spec.freeInkGround ? 0.45 : 0.3) : BLOCKED_INK;
  const faded = Object.fromEntries(Object.entries(inks).map(([ink, color]) =>
    [ink, standOut(mix(color, faceBlocked, 0.22), faceBlocked, end, blockedMin)])) as Record<Ink, Color>;
  const selected = standOut(spec.frames.selected, face, end, 3.5);
  return {
    table: spec.table,
    wood: spec.wood,
    woodPlank: spec.woodPlank,
    trayRail: spec.trayRail,
    brassLine: spec.brassLine,
    shadow: spec.shadow,
    face,
    faceBlocked,
    edge: spec.edge,
    edgeBlocked: spec.edgeBlocked,
    joint: spec.joint,
    jointTrim: spec.jointTrim,
    back: spec.back,
    backBlocked: spec.backBlocked,
    inks,
    inksBlocked: { ...faded, face: faceBlocked, dot: end, pale: mix(faceBlocked, pale, 0.35) },
    frames: {
      blocked: faceBlocked,
      free: standOut(spec.frames.free, faceBlocked, end, 3.25),
      marked: standOut(spec.frames.marked, faceBlocked, end, 3.3),
      pressed: selected,
      hinted: standOut(spec.frames.hinted, faceBlocked, end, 3.2),
      selected,
    },
    selectedLight: spec.frames.selectedLight,
    spark: spec.spark,
  };
}

function createPalette(theme: Theme, lit3d: boolean): Palette {
  const orange = lit3d ? LIT_PIECES.orange : theme.pieces[1];
  const teal = lit3d ? LIT_PIECES.teal : theme.pieces[3];
  const gold = lit3d ? LIT_PIECES.gold : theme.pieces[5];
  const purple = lit3d ? LIT_PIECES.purple : theme.pieces[6];
  const pink = lit3d ? LIT_PIECES.pink : theme.pieces[7];
  const dark = !lit3d && theme.dark;
  const ivory = dark ? IVORY.evening : IVORY.day;
  const brass = dark ? BRASS.evening : BRASS.day;
  const accent = lit3d ? LIT_ACCENT : theme.accent;
  const face = dark ? mix(IVORY.evening.light, theme.inverse, 0.2) : mix(IVORY.day.light, IVORY.day.dark, 0.22);
  const faceBlocked = dark ? mix(IVORY.evening.dark, IVORY.evening.edge, 0.16) : mix(IVORY.day.dark, IVORY.day.edge, 0.34);
  const end = dark ? mix(IVORY.evening.text, theme.textInverse, 0.5) : DS_INK;
  const strong = (color: Color) => standOut(color, faceBlocked, end, lit3d ? 3.3 : 3.15);
  const inks: Record<Ink, Color> = {
    blue: strong(DS_BLUE),
    orange: strong(orange),
    red: strong(DS_RED),
    teal: strong(teal),
    green: strong(DS_GREEN),
    gold: strong(gold),
    purple: strong(purple),
    pink: strong(pink),
    brown: strong(mix(orange, ivory.text, dark ? 0.52 : 0.45)),
    ink: DS_INK,
    pale: dark ? mix(IVORY.evening.light, IVORY.day.light, 0.5) : IVORY.day.light,
    dot: DS_INK,
    face,
  };
  // Slightly softer than on a free tile, while staying clearly legible (>= 3.05:1) to plan ahead.
  const faded = Object.fromEntries(Object.entries(inks).map(([ink, color]) =>
    [ink, standOut(mix(color, faceBlocked, 0.22), faceBlocked, end, BLOCKED_INK)])) as Record<Ink, Color>;
  // Lit 3D bamboo albedo is balanced so it renders as deep honey brown (~#a8732e) under key light.
  const back = lit3d ? mix(BRASS.day.edge, IVORY.day.dark, 0.42) : mix(brass.edge, ivory.edge, 0.45);
  return {
    table: theme.dark ? mix(STUFFS.felt.color, IVORY.evening.text, 0.28) : STUFFS.felt.color,
    wood: theme.dark ? mix(STUFFS.mahogany.color, IVORY.evening.text, 0.34) : mix(STUFFS.mahogany.color, IVORY.day.text, 0.12),
    woodPlank: theme.dark ? mix(STUFFS.mahogany.color, IVORY.evening.text, 0.22) : mix(STUFFS.mahogany.color, IVORY.day.text, 0.02),
    trayRail: theme.dark ? mix(STUFFS.walnut.color, IVORY.evening.text, 0.25) : STUFFS.walnut.color,
    brassLine: theme.dark ? hex(0xc79942) : hex(0xd4a448),
    shadow: withAlpha(theme.dark ? IVORY.evening.text : theme.inverse, theme.dark ? 0.4 : 0.18),
    face,
    faceBlocked,
    edge: mix(face, ivory.edge, 0.28),
    edgeBlocked: mix(faceBlocked, ivory.edge, 0.28),
    joint: lit3d ? JOINT_DARK : mix(ivory.text, ivory.edge, 0.22),
    back,
    backBlocked: mix(back, ivory.text, 0.22),
    inks,
    inksBlocked: { ...faded, face: faceBlocked, dot: DS_INK, pale: mix(faceBlocked, inks.pale, 0.35) },
    frames: {
      blocked: faceBlocked,
      free: standOut(ivory.ring, faceBlocked, end, 3.25),
      marked: standOut(DS_RED, faceBlocked, end, 3.3),
      pressed: standOut(accent, face, end, 3.5),
      hinted: standOut(teal, faceBlocked, end, 3.2),
      selected: standOut(accent, face, end, 3.5),
    },
    spark: !lit3d && theme.dark ? BRASS.evening.dark : mix(BRASS.day.dark, gold, 0.4),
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
const polyBuf: number[] = [];
const barOpts: { rotation: number; radius: number } = { rotation: 0, radius: 0 };
const faceRectOpts: { radius: number } = { radius: 0 };
const frameOpts: { radius: number; stroke: number } = { radius: 0, stroke: 0 };
const diamondOpts: RectOptions = { rotation: Math.PI / 4 };
const sparkOpts: { rotation: number } = { rotation: 0 };
const ringOpts: RectOptions = { stroke: 3 };
const cursorOuterOpts: RectOptions = { radius: 10, stroke: 6 };
const cursorInnerOpts: RectOptions = { radius: 9, stroke: 3.5 };
const cursorDoubleOuterOpts: { radius: number; stroke: number } = { radius: 10, stroke: 6 };
const cursorDoubleInnerOpts: { radius: number; stroke: number } = { radius: 9, stroke: 3.5 };
const labelTextOpts = { align: 'left', weight: 'bold' } as const;
const measureBoldOpts = { weight: 'bold' } as const;
const trayOuterOpts: RectOptions = { radius: 8 };
const trayLineOpts: RectOptions = { radius: 5, stroke: 1.5 };
const trayFeltOpts: RectOptions = { radius: 4 };

const sortedCache = new Map<Kind, readonly Mark[]>();
const outlineCache = new WeakMap<Mark, readonly (readonly Point2[])[]>();

/** Marks of a drawing, sorted stably by carving depth (0 -> 1 -> 2). */
export function sortedMarksOf(kind: Kind): readonly Mark[] {
  let sorted = sortedCache.get(kind);
  if (!sorted) {
    sorted = [...marksOf(kind)].sort((a, b) => a.d - b.d);
    sortedCache.set(kind, sorted);
  }
  return sorted;
}

function cachedOutline(mark: Mark): readonly (readonly Point2[])[] {
  let polys = outlineCache.get(mark);
  if (!polys) {
    polys = outline(mark, 10);
    outlineCache.set(mark, polys);
  }
  return polys;
}

function drawPoly(r: Renderer, poly: readonly Point2[], cx: number, cy: number, half: number, color: Color): void {
  polyBuf.length = 0;
  for (let i = 0; i < poly.length; i++) {
    polyBuf.push(cx + poly[i][0] * half, cy + poly[i][1] * half);
  }
  if (polyBuf.length >= 6) r.poly(polyBuf, color);
}

/** `half` is half the width of the tile. */
function drawMark(r: Renderer, mark: Mark, cx: number, cy: number, half: number, color: Color): void {
  if (mark.shape === 'disc') {
    r.circle(cx + mark.x * half, cy + mark.y * half, mark.r * half, color);
    return;
  }
  if (mark.shape === 'bar') {
    const w = mark.w * half;
    const h = mark.h * half;
    barOpts.rotation = mark.turn;
    barOpts.radius = (mark.radius ?? 0.22 * Math.min(mark.w, mark.h)) * half;
    r.rect(cx + mark.x * half - w / 2, cy + mark.y * half - h / 2, w, h, color, barOpts);
    return;
  }
  if (mark.shape === 'tip') {
    const x = cx + mark.x * half;
    const y = cy + mark.y * half;
    const cos = Math.cos(mark.turn) * half;
    const sin = Math.sin(mark.turn) * half;
    const hw = mark.w / 2;
    const hh = mark.h / 2;
    polyBuf.length = 0;
    polyBuf.push(
      x - (-hh) * sin, y + (-hh) * cos,
      x + hw * cos - hh * sin, y + hw * sin + hh * cos,
      x - hw * cos - hh * sin, y - hw * sin + hh * cos,
    );
    r.poly(polyBuf, color);
    return;
  }
  const polys = cachedOutline(mark);
  for (let i = 0; i < polys.length; i++) drawPoly(r, polys[i], cx, cy, half, color);
  if (mark.shape === 'arc' && mark.cap === 'round') {
    const capR = (mark.w * half) / 2;
    if (capR > 0) {
      r.circle(cx + (mark.x + mark.rx * Math.sin(mark.from)) * half, cy + (mark.y - mark.ry * Math.cos(mark.from)) * half, capR, color);
      r.circle(cx + (mark.x + mark.rx * Math.sin(mark.to)) * half, cy + (mark.y - mark.ry * Math.cos(mark.to)) * half, capR, color);
    }
  }
}

/** Share of the half width kept for the drawing, so that it sits inside the sunken carving bed. */
export const ART_SCALE = 0.84;

export function drawArt(r: Renderer, kind: Kind, cx: number, cy: number, half: number, inks: Readonly<Record<Ink, Color>>): void {
  const marks = sortedMarksOf(kind);
  const scaled = half * ART_SCALE;
  for (let i = 0; i < marks.length; i++) drawMark(r, marks[i], cx, cy, scaled, inks[marks[i].ink]);
}

function drawTile(r: Renderer, c: Palette, frame: Frame, kind: Kind, style: Style, free: boolean, at: Spot, size = 1, skin?: TileSkin): void {
  const zOffset = style === 'blocked' ? -0.026 : style === 'pressed' ? -0.06 : 0;
  const full = faceAt(frame, at.x, at.y, at.z + zOffset);
  const gap = frame.scale * 0.012;
  const width = (full.width - 2 * gap) * size;
  const height = (full.height - 2 * gap) * size;
  if (width < 1) return;
  const x = full.x + (full.width - width) / 2;
  const y = full.y + (full.height - height) / 2;
  faceRectOpts.radius = width * (skin ? skin.shape.planRadius / TILE_WIDTH : 0.098);
  const dx = frame.liftX * frame.scale * size;
  const dy = frame.liftY * frame.scale * size;

  // Two-layer body: back, recessed joint (with optional brass trim line), bevelled face.
  r.rect(x - dx, y + dy, width, height, free ? c.back : c.backBlocked, faceRectOpts);
  if (c.jointTrim) r.rect(x - dx * 0.72, y + dy * 0.72, width, height, c.jointTrim, faceRectOpts);
  r.rect(x - dx * 0.62, y + dy * 0.62, width, height, c.joint, faceRectOpts);
  r.rect(x - dx * 0.56, y + dy * 0.56, width, height, free ? c.edge : c.edgeBlocked, faceRectOpts);
  r.rect(x, y, width, height, free ? c.face : c.faceBlocked, faceRectOpts);
  drawArt(r, kind, x + width / 2, y + height / 2, width / 2, free ? c.inks : c.inksBlocked);

  const line = frameWidth(style) * width;
  if (line === 0) return;
  const color = c.frames[style];
  if (style === 'selected' && c.selectedLight) {
    const outer = width * 0.068;
    const inner = width * 0.072;
    frameOpts.radius = faceRectOpts.radius + outer * 0.35;
    frameOpts.stroke = outer;
    r.rect(x - outer * 0.5, y - outer * 0.5, width + outer, height + outer, c.selectedLight, frameOpts);
    frameOpts.radius = Math.max(0, faceRectOpts.radius - inner * 0.35);
    frameOpts.stroke = inner;
    r.rect(x + inner * 0.5, y + inner * 0.5, width - inner, height - inner, color, frameOpts);
    drawCornerBrackets(r, x, y, width, height, width * 0.17, width * 0.055, color);
    return;
  }
  const inset = style === 'free' ? width * 0.048 : 0;
  frameOpts.radius = Math.max(0, faceRectOpts.radius - inset * 0.6);
  frameOpts.stroke = line;
  r.rect(x + inset, y + inset, width - 2 * inset, height - 2 * inset, color, frameOpts);

  if (style === 'selected') drawCornerBrackets(r, x, y, width, height, width * 0.17, width * 0.055, color);
  else if (style === 'hinted' || style === 'marked') drawDiamonds(r, style, x, y, width, height, color);
}

const CORNERS: readonly (readonly [x: number, y: number])[] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

function drawCornerBrackets(r: Renderer, x: number, y: number, w: number, h: number, arm: number, thick: number, color: Color): void {
  for (const [i, j] of CORNERS) {
    const bx = i < 0 ? x : x + w - arm;
    const by = j < 0 ? y : y + h - thick;
    const vx = i < 0 ? x : x + w - thick;
    const vy = j < 0 ? y : y + h - arm;
    r.rect(bx, by, arm, thick, color);
    r.rect(vx, vy, thick, arm, color);
  }
}

/** In the corners of a hinted tile, in the middle of the sides of one that blocks another. In half sizes, from the middle. */
export const DIAMONDS: Readonly<Record<'hinted' | 'marked', readonly (readonly [x: number, y: number])[]>> = {
  hinted: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  marked: [[0, -1], [-1, 0], [1, 0], [0, 1]],
};

function drawDiamonds(r: Renderer, style: 'hinted' | 'marked', x: number, y: number, width: number, height: number, color: Color): void {
  const size = width * 0.18;
  for (const [i, j] of DIAMONDS[style]) {
    r.rect(x + ((i + 1) * width - size) / 2, y + ((j + 1) * height - size) / 2, size, size, color, diamondOpts);
  }
}

function drawShadow(r: Renderer, c: Palette, frame: Frame, at: Spot): void {
  const { x, y, width, height } = faceAt(frame, at.x, at.y, at.z);
  faceRectOpts.radius = width * 0.12;
  r.rect(x - 1, y + 2, width + 5, height + 5, c.shadow, faceRectOpts);
  r.rect(x, y + 1, width + 2, height + 3, c.shadow, faceRectOpts);
}

export function drawScene2D(r: Renderer, scene: Scene): void {
  const c = paletteOf(r.theme, scene.skin);
  const { round: { board, selected, hint }, motion, frame } = scene;
  const { slots } = board.layout;
  const still = r.reducedMotion;
  const pose = (tile: number) => motion.pose(tile, tile === selected, hint?.includes(tile) ?? false, still, spot);
  drawTable2D(r, c, frame);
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
      drawTile(r, c, frame, board.kinds[leaving.tile], 'free', true, spot, size, scene.skin);
    }
  }
  drawOver(r, scene);

  function drawOne(tile: number) {
    const free = isFree(board, tile);
    drawTile(r, c, frame, board.kinds[tile], styleOf(scene, tile, free), free, pose(tile), 1, scene.skin);
  }
}

// --- Over the tiles, in both views -----------------------------------------------------------------------------------------

/** Sparkles, the answer to a tap on the table, the cursor and the buttons. */
export function drawOver(r: Renderer, scene: Scene): void {
  const { round, motion, frame, cursor, pressed } = scene;
  const c = paletteOf(r.theme, scene.skin);
  if (!r.reducedMotion) {
    for (let i = 0; i < motion.leaving.length; i += 2) {
      const t = motion.sparkle(motion.leaving[i]);
      if (t <= 0 || t >= 1) continue;
      const { to } = motion.leaving[i];
      const other = motion.leaving[i + 1].to;
      const face = faceAt(frame, (to.x + other.x) / 2, to.y, to.z);
      const size = frame.scale * 0.11 * (1 - t);
      for (let spark = 0; spark < 6; spark++) {
        const angle = (spark * Math.PI) / 3 + 0.3;
        const reach = frame.scale * (0.45 + 0.65 * t);
        sparkOpts.rotation = angle;
        r.rect(
          face.x + face.width / 2 + Math.cos(angle) * reach - size / 2,
          face.y + face.height / 2 + Math.sin(angle) * reach - size / 2,
          size,
          size,
          c.spark,
          sparkOpts,
        );
      }
    }
  }
  if (motion.ring) {
    const t = r.reducedMotion ? 0.5 : Math.min(1, (motion.time - motion.ring.start) * 2);
    r.circle(motion.ring.x, motion.ring.y, 8 + 14 * t, withAlpha(r.theme.text, 0.6 * (1 - t) + 0.1), ringOpts);
  }
  if (cursor?.type === 'tile' && round.board.slotOf[cursor.tile] >= 0) {
    const at = motion.pose(cursor.tile, cursor.tile === round.selected, round.hint?.includes(cursor.tile) ?? false, r.reducedMotion, spot);
    drawCursor(r, faceAt(frame, at.x, at.y, at.z), cursor.tile === round.selected && c.selectedLight !== undefined);
  }
  const { plan } = frame;
  const size = plan.wide ? Math.max(14, 12.2 / (r.pixels ?? plan.pixels)) : 14;
  for (const button of BUTTONS) {
    const target: Target = { type: 'button', button };
    drawAction(r, button, round, sameTarget(pressed, target), sameTarget(cursor, target), buttonRect(button, plan), size);
  }
}

/** Full-bleed dark wood table with quiet planks, walnut tray, brass line and green felt. */
function drawTable2D(r: Renderer, c: Palette, frame: Frame): void {
  r.clear(c.wood);
  const plankW = r.width / 5;
  for (let i = 0; i < 5; i += 2) r.rect(i * plankW, 0, plankW - 1, r.height, c.woodPlank);
  const { plan } = frame;
  const { tray } = plan;
  const rail = plan.wide ? Math.max(2, 4 / plan.pixels) : 4;
  const x0 = Math.max(0, tray.x - rail);
  const y0 = Math.max(0, tray.y - rail);
  const x1 = Math.min(r.width, tray.x + tray.width + rail);
  const y1 = Math.min(plan.wide ? r.height : buttonRect('undo', plan).y - 2, tray.y + tray.height + rail);
  const inner = Math.max(1, rail * 0.75);
  r.rect(x0, y0, x1 - x0, y1 - y0, c.trayRail, trayOuterOpts);
  r.rect(x0 + inner, y0 + inner, x1 - x0 - 2 * inner, y1 - y0 - 2 * inner, c.table, trayFeltOpts);
  r.rect(x0 + inner, y0 + inner, x1 - x0 - 2 * inner, y1 - y0 - 2 * inner, c.brassLine, trayLineOpts);
}

/** Outside of the tile, so that it hides neither its drawing nor its frame. */
function drawCursor(r: Renderer, { x, y, width, height }: Rect, doubleFrame = false): void {
  if (!doubleFrame) {
    r.rect(x - 5, y - 5, width + 10, height + 10, r.theme.background, cursorOuterOpts);
    r.rect(x - 4, y - 4, width + 8, height + 8, r.theme.text, cursorInnerOpts);
    return;
  }
  const band = width * 0.034;
  const halo = band + 6;
  const line = halo - 1.25;
  cursorDoubleOuterOpts.radius = 10 + band;
  cursorDoubleInnerOpts.radius = 9 + band;
  r.rect(x - halo, y - halo, width + 2 * halo, height + 2 * halo, r.theme.background, cursorDoubleOuterOpts);
  r.rect(x - line, y - line, width + 2 * line, height + 2 * line, r.theme.text, cursorDoubleInnerOpts);
}

const isUseful = (button: Button, { history }: Board) => button !== 'undo' || history.length > 0;

function drawAction(r: Renderer, button: Button, round: Round, pressed: boolean, focused: boolean, box: Rect, size: number): void {
  const { theme } = r;
  const { x, width } = box;
  // When no pair is left, the two ways out stand out.
  const wayOut = round.stuck && button !== 'hint' && isUseful(button, round.board);
  const look = wayOut ? 'strong' : isUseful(button, round.board) ? 'ready' : 'flat';
  const label = texts.buttons[button];
  if (button === 'undo') {
    drawUndo(r, box, look, pressed, focused, size, undefined, label);
    return;
  }
  const color = inkOf(theme, look);
  const middle = drawButton(r, box, look, pressed, focused);
  const icon = 18;
  const text = r.measureText(label, size, measureBoldOpts);
  const left = x + (width - icon - 6 - text) / 2;
  drawIcon(r, button, left + icon / 2, middle, color);
  r.text(label, left + icon + 6, middle, size, color, labelTextOpts);
}

const HINT_ICON_OPTS: RectOptions = { stroke: 2 };
const SHUFFLE_PATHS: readonly (readonly (readonly [number, number])[])[] = [
  [[-8, -5], [-4, -5], [3, 5], [5, 5]],
  [[-8, 5], [-4, 5], [3, -5], [5, -5]],
];

function drawIcon(r: Renderer, button: Exclude<Button, 'undo'>, x: number, y: number, color: Color): void {
  if (button === 'hint') {
    r.circle(x, y - 2, 6.5, color, HINT_ICON_OPTS);
    r.rect(x - 3, y + 4, 6, 2, color);
    r.rect(x - 2, y + 7, 4, 2, color);
    return;
  }
  for (const points of SHUFFLE_PATHS) {
    for (let i = 1; i < points.length; i++) {
      r.line(x + points[i - 1][0], y + points[i - 1][1], x + points[i][0], y + points[i][1], 2, color);
    }
  }
  for (const side of [-5, 5]) {
    polyBuf.length = 0;
    polyBuf.push(x + 9, y + side, x + 4, y + side - 4, x + 4, y + side + 4);
    r.poly(polyBuf, color);
  }
}
