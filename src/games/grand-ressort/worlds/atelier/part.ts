/** First world part (`atelier`): Lot 1 delivers course 1.1 (`billet`) alone, kept outside `parts/` while preview is off. */
import { PILOT_ID } from '../../manifest';
import type { WorldPart } from '../../worldPart';
import { drawAtelierFlat, drawAtelierSolid } from './art';
import { createBillet } from './courses';
import { texts } from './texts';

const part: WorldPart = {
  id: 'atelier',
  revision: 1,
  slots: [
    { slot: 1, id: PILOT_ID, revision: 1, level: createBillet },
  ],
  texts,
  flat: drawAtelierFlat,
  solid: drawAtelierSolid,
};

export default part;
