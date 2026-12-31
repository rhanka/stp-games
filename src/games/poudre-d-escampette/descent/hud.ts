import type { Renderer } from '../../../core/contract';
import { formatNumber } from '../../../core/i18n';
import { clamp } from '../maths';
import { speedOf, type Ride } from './rules';
import type { GrabKind, TrickAward } from './tricks';

export interface TrickLabels {
  readonly grabs: Readonly<Record<GrabKind, string>>;
  readonly frontflip: string;
  readonly backflip: string;
}

export type TrickFormatter = (award: TrickAward, labels: TrickLabels) => string;

export function formatTrickName(award: TrickAward, labels: TrickLabels): string {
  const parts: string[] = [];
  if (award.spinDeg >= 180) parts.push(`${award.spinDeg}°`);
  if (award.flips > 0) {
    const base = award.flipDir < 0 ? labels.frontflip : labels.backflip;
    parts.push(award.flips > 1 ? `${award.flips}× ${base}` : base);
  }
  if (award.grab) parts.push(labels.grabs[award.grab]);
  return parts.join(' + ');
}

/**
 * Draws the compact bottom-edge HUD: speed at bottom-left, brief trick badge at bottom-right
 * (never over the slope ahead), and progress bar at foot.
 */
export function drawAlpineHud(
  r: Renderer,
  ride: Readonly<Ride>,
  width: number,
  height: number,
  courseLength: number,
  labels: TrickLabels,
  formatTrick: TrickFormatter = formatTrickName,
  hudExtra?: (r: Renderer, ride: Readonly<Ride>, width: number, y: number) => void,
) {
  const x = 12;
  const y = height - 59;
  const bar = width - 2 * x;
  r.rect(x, y - 4, 104, 47, [.07, .16, .23, .94], { radius: 9 });
  r.text(String(Math.round(speedOf(ride) * 3.6)), x + 57, y + 25, 24, [1, 1, 1, 1], { align: 'right', weight: 'label' });
  r.text('km/h', x + 65, y + 25, 13, [.91, .95, .98, 1], { align: 'left' });

  if (ride.lastTrick && ride.trickAge < 2.0) {
    const alpha = clamp(1 - Math.max(0, ride.trickAge - 1.45) / 0.55, 0, 1);
    const title = formatTrick(ride.lastTrick, labels);
    const mult = ride.lastTrick.multiplier > 1 ? ` ×${ride.lastTrick.multiplier}` : '';
    const value = `+${formatNumber(ride.lastTrick.points)}${mult}`;
    const boxW = Math.min(width - 134, Math.max(120, Math.min(208, Math.max(title.length * 7.4, value.length * 8.4) + 22)));
    const bx = width - x - boxW;
    r.rect(bx, y - 4, boxW, 47, [.07, .16, .23, 0.92 * alpha], { radius: 9 });
    r.text(title, bx + boxW - 10, y + 14, 12, [.96, .98, 1, alpha], { align: 'right', weight: 'label' });
    r.text(value, bx + boxW - 10, y + 32, 15, [1, .84, .36, alpha], { align: 'right', weight: 'label' });
  } else if (ride.comboMult > 1) {
    const bx = width - x - 56;
    r.rect(bx, y + 4, 56, 32, [.08, .39, .38, .92], { radius: 9 });
    r.text(`×${ride.comboMult}`, bx + 28, y + 25, 17, [1, .92, .56, 1], { align: 'center', weight: 'label' });
  }

  hudExtra?.(r, ride, width, y);

  r.rect(x - 1, height - 12, bar + 2, 6, [.07, .16, .23, 1], { radius: 3 });
  for (const [fill, color] of [[bar, [.85, .92, .95, 1]], [bar * clamp(ride.s / courseLength, 0, 1), [.08, .39, .38, 1]]] as const) {
    r.rect(x, height - 11, fill, 4, color, { radius: 2 });
  }
}
