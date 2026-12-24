/**
 * Categories of the catalogue, in display order. To add one, add a line here, and its name in src/shell/catalogue/texts.ts.
 * `alone`: has a shelf of its own, however few its games.
 * `of`: a part of a larger category, which finds it too in the search. The larger one keeps only the games that say no part.
 */
export const CATEGORIES = [
  { id: 'escape', alone: true },
  { id: 'grilles', of: 'reflexion' },
  { id: 'plateaux', of: 'reflexion' },
  { id: 'deplacer', of: 'reflexion' },
  { id: 'reflexion' },
  { id: 'adresse' },
  { id: 'memoire' },
  { id: 'calcul' },
  { id: 'cartes' },
] as const satisfies readonly { id: string; alone?: true; of?: string }[];

export type Category = (typeof CATEGORIES)[number]['id'];
