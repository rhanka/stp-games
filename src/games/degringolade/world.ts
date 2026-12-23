/** The place of a race: a city (src/cities), and what the race paints on its road. */
import { createCity, drawCity, type Sight } from '../../cities/city';
import type { Place } from '../../cities/place';
import type { Theme } from '../../cities/theme';
import { language } from '../../core/i18n';
import type { Mood } from '../../gl3d/moods';
import type { Renderer3D } from '../../gl3d/types';
import { drawMarks, INK, rampAt } from './road3d';
import { sideAt, type Track } from './track';

/** What each file of `parts/` gives: where, and in which light. */
export interface Part { readonly place: Place; readonly theme: Theme; readonly mood: Mood }

export interface World {
  readonly mood: Mood;
  /** All that the eye sees but the machines and what lies on the road. With `warm`, more is made ready in each frame. */
  draw(r3: Renderer3D, sight: Sight, s: number, warm: boolean): void;
}

export function createWorld({ place, theme, mood }: Part, track: Track): World {
  const city = createCity(place, theme, track, { edge: (s, side) => sideAt(track, s, side), bare: (s) => rampAt(track, s, 6), language });
  return {
    mood,
    draw(r3, sight, s, warm) {
      drawCity(r3, city, sight, s, warm);
      drawMarks(r3, track, INK);
    },
  };
}
