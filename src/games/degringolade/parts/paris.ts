/** The streets around the opera, at midnight. */
import { PARIS } from '../../../cities/places/paris';
import { CYBERPUNK } from '../../../cities/themes/cyberpunk';
import type { Part } from '../world';

/** The light of the theme, stronger on what moves: a machine must stand out from its road. */
const part: Part = {
  place: PARIS,
  theme: CYBERPUNK,
  mood: {
    ...CYBERPUNK.mood,
    key: { direction: [0.35, 0.75, 0.6], color: [0.5, 0.62, 1.05], soft: 0.25 },
    sky: [0.14, 0.16, 0.34],
    rim: { direction: [0.1, 0.45, -0.85], color: [0.95, 0.45, 1.05] },
  },
};
export default part;
