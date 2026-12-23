/**
 * What can be touched or read over the scene: pieces of ivory, brass for the main one and for what is chosen, on a table of wood. The values
 * are those of docs/design/GAME_THEME.md, that the page reads in src/shell/theme/games.css and a canvas cannot.
 */
import type { Rect } from '../../core/contract';
import { mix } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';

const hex = (value: number, alpha = 1): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, alpha];

/** Steps of the light on a face, from top to bottom: enough for the eye to see none. */
const STEPS = 6;
/** How much darker a pressed piece gets. */
const PRESSED = 0.07;
const BLACK: Color = [0, 0, 0, 1];

interface Faces {
  /** From top to bottom, at rest then pressed. */
  readonly rest: readonly Color[];
  readonly down: readonly Color[];
}

const facesOf = (light: Color, dark: Color): Faces => {
  const rest = Array.from({ length: STEPS }, (_, i) => mix(light, dark, i / (STEPS - 1)));
  return { rest, down: rest.map((color) => mix(color, BLACK, PRESSED)) };
};

export interface Pieces {
  ivory: Faces;
  brass: Faces;
  /** One colour of ivory, for what is too small to have a light. */
  plain: Color;
  ring: Color;
  edge: Color;
  brassEdge: Color;
  text: Color;
  soft: Color;
  /** Ink of a piece that cannot be used yet. */
  pale: Color;
  gold: Color;
  /** Behind a bar that fills up. */
  groove: Color;
  success: Color;
  /** Where a piece can go, in a scene. */
  mark: Color;
  rim: Color;
  line: Color;
  halo: Color;
  drop: Color;
  wood: Color;
  seam: Color;
}

const createPieces = (light: number, dark: number, ring: number, edge: number, soft: number, brassLight: number, brassDark: number, brassEdge: number, drop: Color, wood: number, seam: number): Pieces => {
  const text = hex(0x2c1a0f);
  const plain = mix(hex(light), hex(dark), 0.25);
  return {
    ivory: facesOf(hex(light), hex(dark)), brass: facesOf(hex(brassLight), hex(brassDark)), plain, ring: hex(ring), edge: hex(edge), brassEdge: hex(brassEdge),
    text, soft: hex(soft), pale: mix(text, plain, 0.2), gold: hex(brassDark), groove: mix(text, plain, 0.15), success: hex(0x2c6b34), mark: hex(0x45b8f0), rim: hex(0x12303f),
    line: hex(0xfffdf8), halo: hex(0x12306b), drop, wood: hex(wood), seam: hex(seam),
  };
};
const DAY = createPieces(0xfffaf0, 0xf0dcb6, 0xa26f1f, 0xb48748, 0x63432a, 0xffe08c, 0xf1b043, 0xa4661a, hex(0x261406, 0.3), 0xa9713f, 0x8f5c31);
const EVENING = createPieces(0xf9ebce, 0xdfc493, 0x8d6220, 0x7a5628, 0x5a3c25, 0xffd781, 0xe8a23a, 0x865010, hex(0x000000, 0.4), 0x5c3418, 0x482711);

export const piecesOf = (theme: Theme): Pieces => (theme.dark ? EVENING : DAY);

// Written once: an object made in the frame loop is one more for each picture.
export const LABEL = { weight: 'label' } as const;
export const LABEL_LEFT = { weight: 'label', align: 'left' } as const;
export const LABEL_RIGHT = { weight: 'label', align: 'right' } as const;
export const TITLE = { weight: 'title' } as const;

/** Corner, and the same with the ring of 2. One object for each radius. */
const corners = new Map<number, { face: { radius: number }; ring: { radius: number; stroke: number } }>();
const cornerOf = (radius: number) => {
  let corner = corners.get(radius);
  if (!corner) corners.set(radius, (corner = { face: { radius }, ring: { radius, stroke: 2 } }));
  return corner;
};

/** The light goes down a face: two rounded ends, then bands between them. */
function drawFace(r: Renderer, x: number, y: number, width: number, height: number, colors: readonly Color[], radius: number): void {
  const { face } = cornerOf(radius);
  const last = colors.length - 1;
  r.rect(x, y, width, height, colors[last], face);
  r.rect(x, y, width, height - radius, colors[0], face);
  const band = (height - 2 * radius) / colors.length;
  if (band <= 0) return;
  for (let i = 0; i <= last; i++) r.rect(x, y + radius + i * band, width, height - radius * 2 - i * band, colors[i]);
}

/** `brass`: the main action, or what is chosen. `flat`: not available, without an edge. */
export type PieceKind = 'ivory' | 'brass' | 'flat';

/** A piece with its edge inside of `box`. Returns the middle of its face. */
export function drawPiece(r: Renderer, { x, y, width, height }: Rect, kind: PieceKind, down = false, edge = 4, radius = 14): number {
  const pieces = piecesOf(r.theme);
  const brass = kind === 'brass';
  const tall = height - edge;
  const corner = Math.min(radius, tall / 2 - STEPS);
  const { face, ring } = cornerOf(corner);
  const top = down || kind === 'flat' ? y + edge : y;
  if (kind !== 'flat') {
    r.rect(x + 1, y + edge + 3, width - 2, tall, pieces.drop, face);
    if (!down) r.rect(x, y + edge, width, tall, brass ? pieces.brassEdge : pieces.edge, face);
  }
  const { rest, down: pressed } = brass ? pieces.brass : pieces.ivory;
  drawFace(r, x, top, width, tall, down || kind === 'flat' ? pressed : rest, corner);
  if (!brass) r.rect(x, top, width, tall, pieces.ring, ring);
  return top + tall / 2;
}

const BAR = { radius: 4 };
const BAR_IN = { radius: 2.5 };

/** How far something is: brass in a dark groove, 8 high. */
export function drawBar(r: Renderer, x: number, y: number, width: number, share: number, done = false): void {
  const pieces = piecesOf(r.theme);
  r.rect(x, y, width, 8, done ? pieces.success : pieces.groove, BAR);
  if (share > 0 && !done) r.rect(x + 1.5, y + 1.5, Math.max(5, (width - 3) * Math.min(1, share)), 5, pieces.gold, BAR_IN);
}

/** The wooden table, from `y` to the foot of the screen. */
export function drawTable(r: Renderer, y: number, width: number, height: number): void {
  const { wood, seam } = piecesOf(r.theme);
  r.rect(0, y, width, height - y, wood);
  r.rect(0, y, width, 2, seam);
}

const HALO = { radius: 16, stroke: 5 };
const LINE = { radius: 13, stroke: 2.5 };

/** The focus of the page, around a slab: a white line in a blue halo. */
export function drawFocus(r: Renderer, { x, y, width, height }: Rect): void {
  const { line, halo } = piecesOf(r.theme);
  r.rect(x - 4, y - 4, width + 8, height + 8, halo, HALO);
  r.rect(x - 1.5, y - 1.5, width + 3, height + 3, line, LINE);
}
