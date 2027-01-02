import type arc from '../parts/paris-etoile-arc';
import type decorate from '../parts/paris-etoile-facades';
import type avenues from '../parts/paris-etoile-sol';
import type { Sites } from '../parts/streets/part';
import { finishes } from '../preview';
import { survey } from './survey';

type Drawing = [typeof arc, typeof decorate, typeof avenues, unknown[], unknown[], number[][], number[][]];

/** These are normal checked city sections. Never combine a partial
 * drawing with the public map, even if only one file is missing. */
export async function star(base: Sites, read: (name: string) => Promise<unknown>): Promise<Sites | undefined> {
  const pieces = await Promise.all(finishes.map(name => read(name)));
  if (pieces.some(piece => !piece)) return;
  const [{ map, sculpt, fixtures }, relief, streets, a, b, c, d] = pieces as Drawing;
  return relief(survey(map, a, b, c, d), sculpt(base), streets, fixtures);
}
