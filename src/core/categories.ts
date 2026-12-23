/** Categories of the catalogue, in display order. To add one, add a line here. `alone`: has a shelf of its own, however few its games. */
export const CATEGORIES = [
  { id: 'escape', alone: true },
  { id: 'reflexion' },
  { id: 'adresse' },
  { id: 'memoire' },
  { id: 'calcul' },
  { id: 'cartes' },
] as const satisfies readonly { id: string; alone?: true }[];

export type Category = (typeof CATEGORIES)[number]['id'];
