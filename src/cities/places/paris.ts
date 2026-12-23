/** Paris: from the opera to the rue de Rivoli and back by the avenue. Data of IGN, see `credit`. */
import { type Place, unpack } from '../place';
import { garnier, vendome } from './garnier';
import { PARIS_CREDIT, PARIS_KNOTS } from './parisLine';
import { PLOTS } from './parisPlots';

export const PARIS: Place = unpack(PLOTS, { credit: PARIS_CREDIT, knots: PARIS_KNOTS, monuments: { garnier, vendome } });
