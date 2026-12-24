/** The same streets of Paris, driven the other way: down the avenue, and the opera ahead at the end of the rue de la Paix. */
import { backwards } from '../back';
import { type Place, spread } from '../place';
import { PARIS } from './paris';
import { FROM, SEES, SIDES } from './parisBackViews';

let first = 0;
export const PARIS_BACK: Place = {
  ...PARIS,
  id: 'paris-back',
  knots: backwards(PARIS.knots),
  plots: PARIS.plots.map((plot) => ({ ...plot, sides: [...SIDES.slice(first, (first += plot.ring.length))].map(Number) })),
  landmarks: PARIS.landmarks.map((landmark, i) => ({ ...landmark, from: FROM[i] })),
  sees: spread(SEES),
};
