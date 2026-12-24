/** Where everything is, and what both views show now. Places count in cells: the clouds are on line 0, the things on 1 to 3, the shelter on 4. */
import type { GameShape } from '../../core/contract';
import type { Area } from '../../gl3d/types';
import { ROWS } from './rules';

export const VIEW = { width: 360, height: 460 };
export const WIDE_HEIGHT = 460;
export const SIZE = { columns: ROWS, rows: 5 };

/** The middle of the first cell, and the side of a cell. */
export interface Layout { readonly x: number; readonly y: number; readonly cell: number; /** From one row to the next: more than a cell where there is room. */ readonly across: number }
export interface Place { readonly width: number; readonly height: number; readonly layout: Layout; readonly seated: Area }

function layoutIn({ x, y, width, height }: Area): Layout {
  const cell = Math.min(width / SIZE.columns, height / SIZE.rows);
  const across = Math.min(width / SIZE.columns, cell * 1.3);
  return { cell, across, x: x + width / 2 - 1.5 * across, y: y + height / 2 - 2 * cell };
}

/** On a screen held flat, the name and the message have the left, and the buttons of the page the right. */
export function placeOf(shape?: GameShape): Place {
  if (!shape?.wide) return { ...VIEW, layout: layoutIn({ x: 4, y: 6, width: 352, height: 448 }), seated: { x: 2, y: 4, width: 356, height: 440 } };
  const { width, height } = shape;
  const low = shape.over.left > 0.35 * height;
  const left = low ? 214 : Math.min(200, Math.max(172, width * 0.24));
  const free = { x: left, y: 6, width: width - left - (low ? 92 : 70), height: height - 12 };
  // From a chair the far side is narrower: only that one is beside the name of the game and the buttons of the page.
  const near = left - (low ? 28 : 40);
  return { width, height, layout: layoutIn(free), seated: { x: near, y: 6, width: width - near - (low ? 62 : 26), height: height - 20 } };
}

export const LINE = (place: number) => 1 + Math.floor(place / ROWS);
export const centreOf = ({ x, y, cell, across }: Layout, column: number, line: number) => ({ x: x + column * across, y: y + line * cell });
/** Around a thing in the box of a phone: a target of the tutorial. */
export function areaOf(place: number): Area {
  const { layout } = placeOf();
  const { x, y } = centreOf(layout, place % ROWS, LINE(place));
  return { x: x - layout.cell / 2, y: y - layout.cell / 2, width: layout.cell, height: layout.cell };
}

export interface Helper {
  /** 0 rabbit, 1 bear, 2 cat, 3 duck. */
  readonly kind: number;
  readonly column: number;
  readonly line: number;
  /** Height of a hop, in cells. */
  readonly up: number;
  /** What it brings in, or ''. */
  readonly carries: string;
  readonly plays: boolean;
  /** It goes away from the player. */
  readonly leaves: boolean;
}

export interface Shown {
  readonly things: readonly string[];
  /** Drops in each cloud, with a part of one while it grows, and how many it holds. */
  readonly clouds: readonly number[];
  readonly full: number;
  /** The clouds that shake, and how far each cloud is aside, in cells. */
  readonly wind: readonly number[];
  readonly sway: readonly number[];
  /** How strong the rain is on each row, from 0 to 1. */
  readonly rain: readonly number[];
  readonly helpers: readonly Helper[];
  readonly home: readonly string[];
  readonly aimed: number | null;
  /** The row that shines, or -1. */
  readonly helped: number;
  readonly won: boolean;
  /** Seconds, for what moves by itself. */
  readonly time: number;
}
