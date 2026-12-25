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
  ...VIEW, wide: false, pixel: 1, boxes: PADS.map(padBox), font: 13,
  map: { x: VIEW.width - 88, y: 8, size: 80 },
  place: { x: 8, y: 8, scale: 1 },
};
export type Layout = typeof upright;

export function layoutFor({ width, height, over }: GameShape): Layout {
  if (width <= VIEW.width) return upright;
  // The race has no view controls. Only the 48 CSS px help button and its 8 px gap occupy the right corner.
  const pixel = over.right / 56 || 1;
  const font = Math.max(13, 12.1 * pixel);
  const scale = font / 13;
  const size = 80 * scale;
  const map = { x: width - size - 8, y: over.right + 8, size };
  const place = over.left + 62 * scale > height / 2
    ? { x: map.x - 112 * scale - 8, y: map.y, scale }
    : { x: 8, y: over.left + 8, scale };
  const h = Math.max(72, 48 * pixel);
  const arrow = Math.max(64, 46 * pixel);
  const drift = 5 * font;
  const bonus = 7.5 * font;
  const boxes = PADS.map(pad => {
    const x = pad === 'left' ? 8 : pad === 'right' ? 16 + arrow : width - bonus - 8;
    if (pad === 'drift') return { x: x - 8 - drift, y: height - h - 10, width: drift, height: h };
    return { x, y: height - h - 10, width: pad === 'bonus' ? bonus : arrow, height: h };
  });
  return { width, height, wide: true, boxes, map, place, font, pixel };
}

/** The button under a position, or the half of the road that it touches. */
export function padAt(x: number, y: number, layout = upright): Pad {
  if (layout.wide) {
    let nearest: Pad = x < layout.width / 2 ? 'left' : 'right';
    let distance = 8 * layout.pixel;
    layout.boxes.forEach((b, i) => {
      const gap = Math.hypot(Math.max(b.x - x, x - b.x - b.width, 0), Math.max(b.y - y, y - b.y - b.height, 0));
      if (gap < distance) {
        distance = gap;
        nearest = PADS[i];
      }
    });
    return nearest;
  }
  if (y < FIELD_HEIGHT) return x < VIEW.width / 2 ? 'left' : 'right';
  return PADS[Math.min(PADS.length - 1, Math.max(0, Math.floor(x / ZONE)))];
}
