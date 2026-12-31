/** First world part (`atelier`): Lot 1 delivers course 1.1 (`billet`) alone, leaving classic levels on their existing loader. */
import { PILOT_ID } from '../manifest';
import type { WorldPart } from '../part';
import { drawAtelierFlat, drawAtelierSolid } from '../worlds/atelier/art';
import { createBillet } from '../worlds/atelier/courses';
import { texts } from '../worlds/atelier/texts';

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
