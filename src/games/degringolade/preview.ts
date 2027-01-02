import { texts } from './texts';

// Only this constant changes when the owner approves public access.
export const OPEN_ETOILE = false;
const TYPICAL_ETOILE = true;
export const ETOILE = 'paris-etoile';
const params = new URLSearchParams(globalThis.location?.search);
const key = params.get('paris') ?? '';
export const etoile = OPEN_ETOILE || key === 'etoile';
export const circuits = (Object.keys(texts.circuits) as (keyof typeof texts.circuits)[]).filter(id => etoile || id !== ETOILE);

// Other surveys keep their private entry, outside the race rotation.
const names: Record<string, string> = texts.streets.review;
export const reviewParts = ['etoile', ...Object.keys(names)].flatMap(id => {
  const name = 'paris-' + id;
  return [name, name + '-0', name + '-1', ...(id === 'montmartre' ? [name + '-2'] : []), name + '-sites'];
}).filter(name => !etoile || name !== ETOILE);
export const preview = Object.hasOwn(names, key) ? { value: 'paris-' + key, label: names[key] } : undefined;
const facade = params.get('facade');
const typical = !!preview && facade === 'B';
export const typicalWindows = (id: string) => id === ETOILE
  ? key === 'etoile' && facade ? facade === 'B' : TYPICAL_ETOILE
  : typical;
export const mapCredit = texts.streets.credit + (typical ? ' · B · ' + texts.streets.typical : '');
