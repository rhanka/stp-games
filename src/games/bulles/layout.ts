/** Shared geometry, in logical units. The view has the ratio of the space that the shell leaves on a 360 x 640 phone. */
import type { Rect } from '../../core/contract';
import { LAUNCH, WIDTH } from './rules';

export const VIEW = { width: 360, height: 528 };

/** The flat view: one metre is `UNIT`, the same along both sides, so that an angle is the one of the rules. */
export const UNIT = 36;
export const LEFT = (VIEW.width - WIDTH * UNIT) / 2;
/** The reef at low tide. */
export const TOP = 50;
export const flatX = (x: number): number => LEFT + x * UNIT;
export const flatY = (y: number): number => TOP + y * UNIT;

/** Where the bubble waits in the flat view; the camera of the other one puts it a few units away. */
export const SLING = { x: flatX(LAUNCH.x), y: flatY(LAUNCH.y) };

/** Basket of the next bubble: a tap there exchanges it, in both views. */
export const BASKET: Rect = { x: 6, y: 424, width: 100, height: 98 };
export const inside = ({ x, y, width, height }: Rect, px: number, py: number): boolean =>
  px >= x && px < x + width && py >= y && py < y + height;
