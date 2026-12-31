import type { Renderer } from '../../../core/contract';
import { clamp } from '../maths';
import { speedOf, type Ride } from './rules';
import type { TrickFormatter, TrickLabels } from './tricks';

export type { TrickFormatter, TrickLabels };

export type DrawTrickBadge = (
  r: Renderer, ride: Readonly<Ride>, width: number, y: number,
  labels: TrickLabels, formatTrick?: TrickFormatter,
) => void;

/** Draws the compact bottom-edge HUD: speed at bottom-left, optional trick badge at bottom-right, and progress bar at foot. */
export function drawAlpineHud(
  r: Renderer, ride: Readonly<Ride>, width: number, height: number, courseLength: number,
  labels: TrickLabels, formatTrick?: TrickFormatter,
  hudExtra?: (r: Renderer, ride: Readonly<Ride>, width: number, y: number) => void,
  drawBadge?: DrawTrickBadge,
) {
  const x = 12, y = height - 59, bar = width - 24;
  r.rect(x, y - 4, 104, 47, [.07, .16, .23, .94], { radius: 9 });
  r.text(String(Math.round(speedOf(ride) * 3.6)), x + 57, y + 25, 24, [1, 1, 1, 1], { align: 'right', weight: 'label' });
  r.text('km/h', x + 65, y + 25, 13, [.91, .95, .98, 1], { align: 'left' });
  drawBadge?.(r, ride, width, y, labels, formatTrick);
  hudExtra?.(r, ride, width, y);
  r.rect(x - 1, height - 12, bar + 2, 6, [.07, .16, .23, 1], { radius: 3 });
  for (const [fill, color] of [[bar, [.85, .92, .95, 1]], [bar * clamp(ride.s / courseLength, 0, 1), [.08, .39, .38, 1]]] as const) {
    r.rect(x, height - 11, fill, 4, color, { radius: 2 });
  }
}
