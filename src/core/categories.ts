/**
 * Categories of the catalogue, in display order. To add one, add a line here, and its name in src/shell/catalogue/texts.ts.
 * `alone`: has a shelf of its own, however few its games.
 * `of`: a part of a larger category. The search still has the larger one, with all its parts; the first page shows the parts, and the larger one only for the
 * games that would be on no other shelf.
 */
export const CATEGORIES = [
  { id: 'escape', alone: true },
  { id: 'reflexion' },
  { id: 'grilles', of: 'reflexion' },
  { id: 'plateaux', of: 'reflexion' },
  { id: 'pousser', of: 'reflexion' },
  { id: 'sport', alone: true },
  { id: 'adresse' },
  { id: 'memoire' },
  { id: 'calcul' },
  { id: 'cartes' },
] as const satisfies readonly { id: string; alone?: true; of?: string }[];

export type Category = (typeof CATEGORIES)[number]['id'];
