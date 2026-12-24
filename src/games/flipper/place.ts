/** Where the table lies on the canvas, for both views and the hands. */

/** Logical units for one unit of the table, and the place of its origin. */
export const UNIT = 26;
export const ORIGIN = { x: 180, y: 18 } as const;
/** The table alone: what is far behind it is drawn over the box, up to the top of the screen, and a message can lie there. */
export const VIEW = { width: 360, height: 592 };
