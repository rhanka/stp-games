import type { GameShape } from '../../core/contract';

/** Shared geometry, in logical units. The view has the ratio of the space that the shell leaves on a 360 x 640 phone. */

export const VIEW = { width: 360, height: 528 };
/** Upright, the race fills the view down to this line; the buttons sit below it. */
export const FIELD_HEIGHT = 448;

/** Left to right: both hands steer on the sides, the two buttons are in the middle. */
export const PADS = ['left', 'drift', 'bonus', 'right'] as const;
export type Pad = (typeof PADS)[number];
const ZONE = VIEW.width / PADS.length;

export function padBox(pad: Pad): { x: number; y: number; width: number; height: number } {
  return { x: PADS.indexOf(pad) * ZONE + 3, y: FIELD_HEIGHT + 6, width: ZONE - 6, height: VIEW.height - FIELD_HEIGHT - 12 };
}

export const upright = {
  ...VIEW, wide: false, boxes: PADS.map(padBox), font: 13,
  map: { x: VIEW.width - 88, y: 8, size: 80 },
  place: { x: 8, y: 8, scale: 1 },
};
export type Layout = typeof upright;

export function layoutFor({ width, height, over }: GameShape): Layout {
  if (width <= VIEW.width) return upright;
  const phone = over.left > height * 0.35;
  const scale = phone ? 1.6 : 1;
  const size = 80 * scale;
  const map = { x: width - size - 8, y: over.right + 8, size };
  const place = phone ? { x: map.x - 98 * scale - 8, y: map.y, scale } : { x: 8, y: over.left + 8, scale };
  const h = phone ? 84 : 64;
  const arrow = phone ? 92 : 64;
  const bonus = phone ? 146 : 94;
  const boxes = PADS.map(pad => {
    const x = pad === 'left' ? 8 : pad === 'right' ? 16 + arrow : width - bonus - 8;
    if (pad === 'drift') return { x: x - 8 - arrow, y: height - h - 10, width: arrow, height: h };
    return { x, y: height - h - 10, width: pad === 'bonus' ? bonus : arrow, height: h };
  });
  return { width, height, wide: true, boxes, map, place, font: phone ? 20 : 13 };
}

/** The button under a position, or the half of the road that it touches. */
export function padAt(x: number, y: number, layout = upright): Pad {
  if (layout.wide) {
    const i = layout.boxes.findIndex(b => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height);
    return i < 0 ? (x < layout.width / 2 ? 'left' : 'right') : PADS[i];
  }
  if (y < FIELD_HEIGHT) return x < VIEW.width / 2 ? 'left' : 'right';
  return PADS[Math.min(PADS.length - 1, Math.max(0, Math.floor(x / ZONE)))];
}
