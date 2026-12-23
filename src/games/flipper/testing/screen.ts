/** Where the table is drawn on a real screen: the numbers of `GameCanvas`, for the tests. */
import { placeForHands } from '../../../shell/placeBoard';
import type { Screen } from '../../../gl3d/testFill';
import { VIEW } from '../view2d';

/** round.css: the bar and the gap under it, then the sides of the page. */
const [BAR, SIDE] = [60, 12];
/** The button of the view: a column of 48 x 76. */
const SWITCH = { width: 48, height: 76 };

export function screenOf(width: number, height: number): Screen {
  const large = width / height >= 6 / 5 ? 'wide' : width >= 704 && width <= height ? 'tall' : null;
  const wide = large === 'wide';
  const bar = wide ? 0 : BAR;
  const stage = { width: width - 2 * SIDE, height: height - bar - 2 * SIDE };
  const { scale, left, top } = placeForHands(stage, VIEW, SWITCH, SIDE, large);
  const [x, y] = [SIDE + left, SIDE + bar + top];
  const above = wide ? SIDE : 0;
  return {
    width, height, left: x, top: y, scale,
    free: { x: -x / scale, y: -(top + above) / scale, width: width / scale, height: (stage.height + above) / scale, ...(large && { clear: true }) },
  };
}
