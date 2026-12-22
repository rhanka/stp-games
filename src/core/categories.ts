/** Categories of the catalogue, in display order. To add one, add a line here. */
export const CATEGORIES = [
  { id: 'reflexion', label: 'Réflexion' },
  { id: 'adresse', label: 'Adresse' },
  { id: 'memoire', label: 'Mémoire' },
  { id: 'calcul', label: 'Calcul' },
  { id: 'cartes', label: 'Cartes' },
] as const;

export type Category = (typeof CATEGORIES)[number]['id'];
