/** Places on the screen shared by both views. One logical unit is one CSS px on a phone of 360 x 640. */
export const VIEW = { width: 336, height: 494 } as const;

/** Sends the big firework. */
export const BUTTON = { x: 270, y: 428, width: 58, height: 58 } as const;
export const onButton = (x: number, y: number): boolean =>
  x >= BUTTON.x - 4 && x <= BUTTON.x + BUTTON.width + 4 && y >= BUTTON.y - 4 && y <= VIEW.height;

/** The flat view: the sea from above. */
export const FLAT = { quay: 398, scale: 13.6, across: 21.6 } as const;
export const flatX = (x: number): number => VIEW.width / 2 + x * FLAT.across;
export const flatY = (d: number): number => FLAT.quay - d * FLAT.scale;
