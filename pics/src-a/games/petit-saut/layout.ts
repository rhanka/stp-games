/** Shared geometry, in logical units. */
import type { GameShape, Rect } from '../../core/contract';
import type { Place } from '../../gl/framed';
import { COLUMNS, type Direction } from './rules';

export const VIEW = { width: 360, height: 540 };
export const CELL = VIEW.width / COLUMNS;
export const ROW_DEPTH = 44;
/** The scene fills the view down to this line; the direction buttons sit below it. */
export const FIELD_HEIGHT = 474;

/** Of the flat view: front edge of the row of the camera. */
export const ANCHOR = 360;

/** Left to right. Each touch zone is 90 x 66 units, so it stays above 44 CSS px at 360 x 640. */
export const PAD: readonly Direction[] = ['left', 'down', 'up', 'right'];
const ZONE = VIEW.width / PAD.length;

const BUTTONS: readonly Rect[] = PAD.map((_, i) => ({ x: i * ZONE + 4, y: FIELD_HEIGHT + 6, width: ZONE - 8, height: VIEW.height - FIELD_HEIGHT - 12 }));

/** Opens the choice of the hero, before the first hop only. */
export const CHOOSE: Rect = { x: VIEW.width - 134, y: 8, width: 126, height: 50 };

/** Where everything lies in the box. */
export interface Layout {
  readonly width: number;
  readonly height: number;
  /** On a screen held flat: the scene has the whole box, with two buttons under each thumb. */
  readonly wide: boolean;
  /** Those of `PAD`, in its order. */
  readonly buttons: readonly Rect[];
  readonly choose: Rect;
  /** Top of the counter of lanterns, at the right. */
  readonly counter: number;
  /** Where the drawing of the camp goes, then that of the flat view: both are laid out for the upright box. */
  readonly camp: Place;
  readonly flat: Place;
}

const ALL: Place = { ...VIEW, left: 0, top: 0, zoom: 1 };
export const UPRIGHT: Layout = { ...VIEW, wide: false, buttons: BUTTONS, choose: CHOOSE, counter: 8, camp: ALL, flat: ALL };

const [EDGE, WIDTH, HEIGHT, GAP] = [8, 88, 76, 8];
/** What the two columns of buttons take of each side of a wide box. */
export const SIDES = EDGE + WIDTH + 10;
/** Of the flat view, on a wide box: up to there, one row behind the hero is seen, and as many ahead as upright. */
const FLAT_HEIGHT = ANCHOR + 60;

export function layoutFor({ width, height, wide, over }: GameShape): Layout {
  if (!wide) return UPRIGHT;
  const place = (tall: number): Place => {
    const zoom = height / tall;
    return { width: VIEW.width, height: tall, left: (width - VIEW.width * zoom) / 2, top: 0, zoom };
  };
  const button = (right: boolean, high: boolean): Rect =>
    ({ x: right ? width - EDGE - WIDTH : EDGE, y: height - EDGE - HEIGHT - (high ? HEIGHT + GAP : 0), width: WIDTH, height: HEIGHT });
  return {
    width, height, wide,
    // Each side of the path has its button; the way ahead is under the right thumb.
    buttons: [button(false, false), button(false, true), button(true, true), button(true, false)],
    choose: { ...CHOOSE, x: width - 134, y: over.right + 8, height: 60 },
    counter: over.right + 8,
    camp: place(FIELD_HEIGHT),
    flat: place(FLAT_HEIGHT),
  };
}

export const padButton = (direction: Direction, layout = UPRIGHT): Rect => layout.buttons[PAD.indexOf(direction)];

export function padAt(x: number, y: number, layout = UPRIGHT): Direction | null {
  if (layout.wide) {
    // As far as the edge of the screen, and half of the gap between two of them.
    const right = x > layout.width / 2;
    if ((right ? layout.width - x : x) > EDGE + WIDTH + 4) return null;
    const { y: low, height } = layout.buttons[0];
    if (y < low - GAP - height - 4) return null;
    return y < low - GAP / 2 ? (right ? 'up' : 'down') : right ? 'right' : 'left';
  }
  if (y < FIELD_HEIGHT || y > VIEW.height || x < 0 || x >= VIEW.width) return null;
  return PAD[Math.floor(x / ZONE)];
}

/** The button of the camp. On a phone held flat its picture is under 44 px high: the finger has 8 units more above it and below, off the arrows. */
export const isOnChoose = ({ wide, choose }: Layout, x: number, y: number): boolean =>
  inside(wide ? { ...choose, y: choose.y - 8, height: choose.height + 16 } : choose, x, y);

/** What is at `x`, `y` of the box, in the units of a drawing that lies in it. */
export const within = ({ left, top, zoom }: Place, x: number, y: number) => ({ x: (x - left) / zoom, y: (y - top) / zoom });
/** The part of the box where a scene of the camp is drawn: as wide as the box, so that it goes on to both sides of a wide one. */
export const sceneIn = ({ width, wide, camp }: Layout, { x, y, height }: Rect): Rect =>
  (wide ? { x: 0, y: camp.top + y * camp.zoom, width, height: height * camp.zoom } : { x, y, width: VIEW.width, height });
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
