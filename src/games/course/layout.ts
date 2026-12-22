/** Shared geometry, in logical units. The view has the ratio of the space that the shell leaves on a 360 x 640 phone. */

export const VIEW = { width: 360, height: 528 };
/** The race fills the view down to this line; the buttons sit below it. */
export const FIELD_HEIGHT = 448;

/** Left to right: both hands steer on the sides, the two buttons are in the middle. */
export const PADS = ['left', 'drift', 'bonus', 'right'] as const;
export type Pad = (typeof PADS)[number];
const ZONE = VIEW.width / PADS.length;

export function padBox(pad: Pad): { x: number; y: number; width: number; height: number } {
  return { x: PADS.indexOf(pad) * ZONE + 3, y: FIELD_HEIGHT + 6, width: ZONE - 6, height: VIEW.height - FIELD_HEIGHT - 12 };
}

/** The button under a position, or the half of the road that it touches. */
export function padAt(x: number, y: number): Pad {
  if (y < FIELD_HEIGHT) return x < VIEW.width / 2 ? 'left' : 'right';
  return PADS[Math.min(PADS.length - 1, Math.max(0, Math.floor(x / ZONE)))];
}
