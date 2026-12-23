/**
 * Measures the three levels with a robot that plays like a child: it reacts in 0.4 s, moves its finger slowly, points within 60 cm of
 * its aim, watches three comets, and changes its mind three times a second. Over 80 seeds, on the three trips in order:
 * facile 100, 100, 100 %; moyen 76, 60, 50 %; difficile 44, 15, 6 %.
 * Its finger moves with the tug. The one of `playByFinger`, which stays on its place of the screen as a real one does, wins more: in 3D,
 * facile 100, 100, 100 %; moyen 98, 94, 99 %; difficile 88, 76, 69 %.
 */
import { expect, it } from 'vitest';
import { percent, rate, ROUTES } from './robot';

it.each([['facile', 0.95, 1], ['moyen', 0.58, 0.75], ['difficile', 0.18, 0.34]] as const)('%s is won by a child between %d and %d', (level, least, most) => {
  const rates = ROUTES.map((trip) => rate({ level, trip, rounds: 80 }));
  const mean = rates.reduce((sum, value) => sum + value, 0) / rates.length;
  console.log(`${level}: ${rates.map(percent).join(', ')}, mean ${percent(mean)}`);
  expect(mean).toBeGreaterThanOrEqual(least);
  expect(mean).toBeLessThanOrEqual(most);
  // No trip is given away, and none is closed.
  expect(Math.min(...rates)).toBeGreaterThanOrEqual(least - 0.12);
}, 60_000);
