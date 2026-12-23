/** Categories of the catalogue, in display order. To add one, add a line here. */
export const CATEGORIES = [
  { id: 'reflexion' },
  { id: 'adresse' },
  { id: 'memoire' },
  { id: 'calcul' },
  { id: 'cartes' },
] as const;

export type Category = (typeof CATEGORIES)[number]['id'];
