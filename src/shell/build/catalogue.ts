// Runs when the site is built, never in the page: what the catalogue shows of each game, taken from the games themselves.
import type { GameModule } from '../../core/contract';
import type { GameCard } from '../catalogue/card';
import type { Picture } from '../catalogue/picture';
import { toCard } from './card';
import { recordPicture } from './pictures';
import { themeFromCss } from './theme';

const modules = import.meta.glob<GameModule>('../../games/*/index.ts', { import: 'default', eager: true });

/** The games whose box is painted. */
const boxes = new Set(Object.keys(import.meta.glob('../theme/pictures/box-*.webp', { query: '?url' })).map((path) => /box-(.*)\.webp$/.exec(path)![1]));

export interface CatalogueData {
  cards: GameCard[];
  /** What a game draws itself; a draft has no box, so no picture. The page needs it at once only for those that are not in `boxes`. */
  pictures: Record<string, Picture>;
}

/** Those that a painted box replaces: the page asks for them only when a box cannot be loaded. */
export const behindBox = (pictures: CatalogueData['pictures'], painted: ReadonlySet<string> = boxes) =>
  Object.fromEntries(Object.entries(pictures).filter(([id]) => painted.has(id)));

/** Without those that a painted box replaces. */
export const withoutBox = (pictures: CatalogueData['pictures'], painted: ReadonlySet<string> = boxes) =>
  Object.fromEntries(Object.entries(pictures).filter(([id]) => !painted.has(id)));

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
    pictures: Object.fromEntries(games.filter(({ meta }) => !meta.draft).map((game) => [game.meta.id, recordPicture(game, light, dark)])),
  };
}
