// Runs when the site is built, never in the page: what the catalogue shows of each game, taken from the games themselves.
import type { GameModule } from '../../core/contract';
import type { GameCard } from '../catalogue/card';
import { existingGames } from '../catalogue/existingGames';
import type { Picture } from '../catalogue/picture';
import { recordPicture } from './pictures';
import { themeFromCss } from './theme';

const modules = import.meta.glob<GameModule>('../../games/*/index.ts', { import: 'default', eager: true });

export interface CatalogueData {
  cards: GameCard[];
  pictures: Record<string, Picture>;
}

/** The categories, the tag and the energy of an older game come from the shared file; what a game declares wins. */
export function toCard({ meta }: GameModule): GameCard {
  const { id, title, summary, learning, players, endless, weight } = meta;
  const known = existingGames[id];
  const energy = meta.energy ?? known?.energy;
  return {
    meta: {
      id, title, summary, learning, players,
      categories: meta.categories ?? known?.categories ?? [],
      educational: meta.educational ?? known?.educational ?? false,
      ...(energy && { energy }),
      ...(endless && { endless }),
      ...(weight && { weight }),
    },
  };
}

/** `themeCss` is the style sheet of the theme that the page uses. */
export function describeGames(themeCss: string): CatalogueData {
  const [light, dark] = [false, true].map((isDark) => themeFromCss(themeCss, isDark));
  const games = Object.entries(modules).map(([path, module]) => {
    const id = path.split('/').at(-2);
    if (module.meta.id !== id) throw new Error(`The game in ${path} calls itself ${module.meta.id}`);
    return module;
  });
  return {
    cards: games.map(toCard),
    pictures: Object.fromEntries(games.map((game) => [game.meta.id, recordPicture(game, light, dark)])),
  };
}
