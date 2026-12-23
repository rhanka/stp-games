/** Shared geometry, in logical units. */
import type { Rect } from '../../core/contract';
import { COLUMNS, type Direction } from './rules';

export const VIEW = { width: 360, height: 540 };
export const CELL = VIEW.width / COLUMNS;
export const ROW_DEPTH = 44;
/** The scene fills the view down to this line; the direction buttons sit below it. */
export const FIELD_HEIGHT = 474;

/** Left to right. Each touch zone is 90 x 66 units, so it stays above 44 CSS px at 360 x 640. */
export const PAD: readonly Direction[] = ['left', 'down', 'up', 'right'];
const ZONE = VIEW.width / PAD.length;

const BUTTONS: readonly Rect[] = PAD.map((_, i) => ({ x: i * ZONE + 4, y: FIELD_HEIGHT + 6, width: ZONE - 8, height: VIEW.height - FIELD_HEIGHT - 12 }));

export const padButton = (direction: Direction): Rect => BUTTONS[PAD.indexOf(direction)];

export function padAt(x: number, y: number): Direction | null {
  if (y < FIELD_HEIGHT || y > VIEW.height || x < 0 || x >= VIEW.width) return null;
  return PAD[Math.floor(x / ZONE)];
}

/** Opens the choice of the hero, before the first hop only. */
export const CHOOSE: Rect = { x: VIEW.width - 134, y: 8, width: 126, height: 50 };
/** A tap closer than this to one side of the scene shows the hero that stands there. */
export const BESIDE = 96;
/** Pages of the camp, under the card. Each zone is 72 x 48 units. */
export const TABS: Rect = { x: 0, y: 94, width: VIEW.width, height: 48 };
export const tabAt = (x: number, y: number, count: number): number =>
  y < TABS.y || y >= TABS.y + TABS.height || x < 0 || x >= VIEW.width ? -1 : Math.floor((x / VIEW.width) * count);

/** Part of the view that shows the path, then the house. */
export const STRIP: Rect = { x: 0, y: 142, width: VIEW.width, height: 120 };
export const ROOM: Rect = { x: 0, y: 142, width: VIEW.width, height: 254 };

/** The three missions on the page of the path, and the button that changes each of them. */
const MISSION_TOP = 268;
/** 44.8 CSS px on the canvas of a phone 360 px wide. */
export const MISSION_HEIGHT = 48;
const row = (place: number): Rect => ({ x: 14, y: MISSION_TOP + place * MISSION_HEIGHT, width: VIEW.width - 28, height: MISSION_HEIGHT - 3 });
export const MISSION_ROWS: readonly Rect[] = [0, 1, 2].map(row);
/** 66 x 48 units to touch: the picture of the button is a little smaller. */
export const missionAt = (x: number, y: number): number =>
  x < VIEW.width - 66 || x > VIEW.width || y < MISSION_TOP || y >= MISSION_TOP + 3 * MISSION_HEIGHT ? -1 : Math.floor((y - MISSION_TOP) / MISSION_HEIGHT);

/** Takes the hero that is shown. */
export const TAKE: Rect = { x: 80, y: 412, width: 200, height: 52 };

export const inside = ({ x, y, width, height }: Rect, px: number, py: number): boolean =>
  px >= x && px <= x + width && py >= y && py <= y + height;
