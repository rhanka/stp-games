/** Isolated review entry. Absent from the catalogue, next-race sequence and normal options. */
const names: Record<string, string> = {
  etoile: 'Étoile', opera: 'Opéra', iles: 'Les Îles', montmartre: 'Montmartre', invalides: 'Invalides',
};
export const reviewParts = Object.keys(names).flatMap(id => {
  const name = 'paris-' + id;
  return [name, name + '-0', name + '-1', ...(id === 'montmartre' ? [name + '-2'] : []), name + '-sites'];
});
const params = new URLSearchParams(globalThis.location?.search);
const key = params.get('paris') ?? '';
export const preview = Object.hasOwn(names, key) ? { value: 'paris-' + key, label: names[key] } : undefined;
export const typical = !!preview && params.get('facade') === 'B';
export const mapCredit = '© les contributeurs d’OpenStreetMap · ODbL 1.0' + (typical ? ' · B · Fenêtres types, non relevées' : '');

/** Imported from the game chunk so its files are kept with the game, including offline. */
export async function reviewSites(id: string, base: import('./parts/streets/part').Sites) {
  if (id !== preview?.value) return base;
  const { detail } = await import('./detail/load');
  return detail(id.slice(6), base);
}
