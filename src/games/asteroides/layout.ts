/** Shared geometry, in logical units. The view has the ratio of the space that the shell leaves on a 360 x 640 phone. */
import type { Rect } from '../../core/contract';

export const VIEW = { width: 360, height: 528 };
/** The field of the 2D view: margins on every side, where one sees what goes through an edge. */
export const FLAT = { x: 47.5, y: 42, unit: 26.5 };
/** Everything to touch besides the field: the button of the line. */
export const BUTTON: Rect = { x: 196, y: 470, width: 156, height: 52 };
/** Shield and hull. */
export const GAUGE: Rect = { x: 8, y: 470, width: 180, height: 52 };

export const inside = ({ x, y, width, height }: Rect, px: number, py: number): boolean => px >= x && px <= x + width && py >= y && py <= y + height;
