// What the catalogue knows of a game. Apart from catalogue.ts, which imports every game: the tests of one game read its card here.
import type { GameModule } from '../../core/contract';
import type { GameCard } from '../catalogue/card';
import { existingGames } from '../catalogue/existingGames';
import { isFeatured, lookOf } from './looks';

/** The categories, the tag and the energy of an older game come from the shared file; what a game declares wins. */
export function toCard({ meta }: GameModule): GameCard {
  const { id, title, boxLabel, summary, learning, players, endless, weight, parts, skins, draft } = meta;
  const known = existingGames[id];
  const energy = meta.energy ?? known?.energy;
  return {
    meta: {
      id, title, summary, learning, players,
      ...(boxLabel && { boxLabel }),
      categories: meta.categories ?? known?.categories ?? [],
      educational: meta.educational ?? known?.educational ?? false,
      ...(energy && { energy }),
      ...(endless && { endless }),
      ...(weight && { weight }),
      ...(parts && { parts }),
      ...(skins && { skins }),
      ...(meta.showcase && { showcase: meta.showcase }),
      ...(draft && { draft }),
      look: lookOf(id),
      ...(isFeatured(id) && { featured: true }),
    },
  };
}
