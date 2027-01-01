/** Isolated review entry. Absent from the catalogue, next-race sequence and normal options. */
const names: Record<string, string> = { etoile: 'Étoile' };
const key = new URLSearchParams(globalThis.location?.search).get('paris') ?? '';
export const preview = Object.hasOwn(names, key) ? { value: 'paris-' + key, label: names[key] } : undefined;
export const mapCredit = '© les contributeurs d’OpenStreetMap · ODbL 1.0';
