/** The streets around the opera, at midnight: the line, the houses and their look come from src/cities. */
import { createCity, drawCity } from '../../../cities/city';
import { PARIS } from '../../../cities/places/paris';
import { CYBERPUNK } from '../../../cities/themes/cyberpunk';
import { language } from '../../../core/i18n';
import type { Mood } from '../../../gl3d/moods';
import { drawMarks, INK, rampAt } from '../road3d';
import type { Part } from '../scenery';
import { sideAt } from '../track';

/** The light of the theme, stronger on what moves: a machine must stand out from its road. */
const MOOD: Mood = {
  ...CYBERPUNK.mood,
  key: { direction: [0.35, 0.75, 0.6], color: [0.5, 0.62, 1.05], soft: 0.25 },
  sky: [0.14, 0.16, 0.34],
  rim: { direction: [0.1, 0.45, -0.85], color: [0.95, 0.45, 1.05] },
};

const part: Part = (track) => {
  const city = createCity(PARIS, CYBERPUNK, track, { edge: (s, side) => sideAt(track, s, side), bare: (s) => rampAt(track, s, 6), language });
  return {
    mood: MOOD,
    credit: PARIS.credit,
    draw(r3, sight, s, warm) {
      drawCity(r3, city, sight, s, warm);
      drawMarks(r3, track, INK);
    },
  };
};
export default part;
