import type arc from '../parts/paris-etoile-arc';
import type facades from '../parts/paris-etoile-facades';
import type avenues from '../parts/paris-etoile-sol';
import type { Sites } from '../parts/streets/part';
import { finishes } from '../preview';
import type { Building } from '../parts/streets/layout';

type Drawing = [typeof arc, typeof facades, typeof avenues, unknown[], unknown[], number[][], number[][]];

/** These are normal checked city sections. Never combine a partial
 * drawing with the public map, even if only one file is missing. */
export async function star(base: Sites, read: (name: string) => Promise<unknown>) {
  const pieces = await Promise.all(finishes.map(name => read(name)));
  if (pieces.some(piece => !piece)) return;
  const [{ map, sculpt, fixtures }, relief, streets, a, b, c, d] = pieces as Drawing;
  // File completion may occur after the start. Only a live grid can
  // advance this iterator, including validation and the skyline index.
  return function* (houses: Building[], length: number) {
    const data = relief.survey(map, a, b, c, d);
    yield* relief.checkSurvey(data, houses, length);
    return relief.decorate(data, sculpt(base), streets, fixtures);
  };
}
