import type { GameContext } from '../../core/contract';
import game from './index';
import { localReview } from './review/local';
import type { Course } from './parts/streets/course';
import star from './parts/paris-etoile';
import palace from './review/paris-opera';
import islands from './review/paris-iles';
import hill from './review/paris-montmartre';
import dome from './review/paris-invalides';

const files = import.meta.glob(['./parts/paris-*-*.ts', './review/paris-*-*.ts'], { import: 'default' });
export const section = (name: string) => (files['./parts/' + name + '.ts'] ?? files['./review/' + name + '.ts'])();
async function open(course: Course) {
  const part = await course.prepare(section);
  if (!part) throw new Error('Incomplete course');
  // These geometry and driving checks exercise the complete scenery.
  if (!part.refine) return part;
  const detailed = await part.refine();
  if (!detailed) throw new Error('Incomplete drawing');
  return detailed;
}
export const [etoile, opera, iles, montmartre, invalides] = await Promise.all([star, palace, islands, hill, dome].map(open));

/** Install just the selected local inventory while the synchronous game factory checks the part. */
export function createStreetRace(ctx: GameContext) {
  const local = localReview(new URLSearchParams({ paris: ctx.options.circuit.slice('paris-'.length) }).toString());
  if (!local.choice) return game.create(ctx);
  const parts = game.meta.parts!;
  const saved = parts.only;
  try {
    parts.only = [...saved!, ...local.parts];
    return game.create(ctx);
  } finally {
    parts.only = saved;
  }
}
