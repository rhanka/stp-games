// Runs when the site is built, never in the page: what the catalogue shows of each game, taken from the games themselves.
import { gzipSync } from 'node:zlib';
import { type Language, LANGUAGES } from '../../core/i18n';
import type { GameCard } from '../catalogue/card';
import { firstPart, type FirstPart } from '../catalogue/firstPart';
import type { Picture } from '../catalogue/picture';
import { toCard } from './card';
import { unsaid } from './looks';
import { modules } from './modules';
import type { Solid } from '../catalogue/solid';
import { recordPicture } from './pictures';
import { recordSolid } from './solids';
import { themeFromCss } from './theme';

/** The games whose box is painted. */
const boxes = new Set(Object.keys(import.meta.glob('../theme/pictures/box-*.webp', { query: '?url' })).map((path) => /box-(.*)\.webp$/.exec(path)![1]));

export interface CatalogueData {
  cards: GameCard[];
  /** Those that the page comes with, in the language of these cards. */
  first: FirstPart;
  /** The 2D view of each game, behind a painted box that cannot be loaded; a draft has no box, so no picture. */
  pictures: Record<string, Picture>;
  /** The boxes that nobody has painted: each game has made its own. */
  solids: Record<string, Solid>;
}

/** The shelf where a box is kept: a page asks for the file of the shelves that it shows. */
export const shelfOf = ({ meta }: GameCard): string => meta.categories?.[0] ?? 'others';

/** Limits in bytes, compressed: one box, then what one file holds before the shelf goes on in a second one, below the limit of the build (src/pwa/packs.ts). */
export const BOX_LIMIT = 1000;
const FILE_LIMIT = 13_000;
const sizeOf = (value: unknown) => gzipSync(JSON.stringify(value)).length;

/** Those that say the same in both languages, by shelf, then those with words in them, by shelf and language. A long shelf has several files: `cartes`, `cartes-2`. */
export function byShelf(made: Readonly<Record<Language, Pick<CatalogueData, 'cards' | 'solids'>>>): Record<string, Record<string, Solid>> {
  const files: Record<string, Record<string, Solid>> = {};
  for (const language of LANGUAGES) for (const card of made[language].cards) {
    const { id } = card.meta;
    const solid = made[language].solids[id];
    if (!solid) continue;
    const same = LANGUAGES.every((one) => JSON.stringify(made[one].solids[id]) === JSON.stringify(solid));
    const size = sizeOf(solid);
    if (size > BOX_LIMIT) throw new Error(`The box of ${id} takes ${size} bytes, over the limit of ${BOX_LIMIT}: draw a lighter one with cover.box`);
    const end = same ? '' : `-${language}`;
    let name = `${shelfOf(card)}${end}`;
    for (let i = 2; files[name] && !files[name][id] && sizeOf(files[name]) + size > FILE_LIMIT; i++) name = `${shelfOf(card)}-${i}${end}`;
    (files[name] ??= {})[id] = solid;
  }
  return files;
}

/** What the games did not say of their look: the build prints it. */
export const unsaidLooks = () => unsaid(Object.keys(modules));

/** Those that a painted box replaces: the page asks for them only when a box cannot be loaded. */
export const behindBox = (pictures: CatalogueData['pictures'], painted: ReadonlySet<string> = boxes) =>
  Object.fromEntries(Object.entries(pictures).filter(([id]) => painted.has(id)));

/** `themeCss` has the values of the theme that the page uses. */
export function describeGames(themeCss: string, painted: ReadonlySet<string> = boxes): CatalogueData {
  const [light, dark] = [false, true].map((isDark) => themeFromCss(themeCss, isDark));
  const games = Object.entries(modules).map(([id, module]) => {
    if (module.meta.id !== id) throw new Error(`The game in src/games/${id} calls itself ${module.meta.id}`);
    return module;
  });
  const cards = games.map(toCard);
  return {
    cards,
    first: firstPart(cards),
    solids: Object.fromEntries(games.filter(({ meta }) => !meta.draft && !painted.has(meta.id)).map((game) => [game.meta.id, recordSolid(game, dark)])),
    pictures: Object.fromEntries(games.filter(({ meta }) => !meta.draft).map((game) => [game.meta.id, recordPicture(game, light, dark)])),
  };
}
