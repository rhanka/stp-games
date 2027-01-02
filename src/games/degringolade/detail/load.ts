/// <reference types="vite/client" />
import type { Sites } from '../parts/streets/part';
import { decorate, type Elevations } from './stone';

// Owned by the game download. No extra part, external URL or second cache.
// Only the selected private course imports its numerical elevations and sculptures.
const drawings = import.meta.glob<Elevations>('./data/*.{json,ts}', { import: 'default' });
const models = import.meta.glob<(base: Sites) => Sites>('./{etoile,opera,iles,montmartre,invalides}.ts', { import: 'default' });

export async function detail(id: string, base: Sites): Promise<Sites> {
  const [data, sculpt] = await Promise.all([drawings['./data/' + id + (id === 'etoile' ? '.ts' : '.json')]?.(), models['./' + id + '.ts']?.()]);
  const sites = sculpt ? sculpt(base) : base;
  if (!data) return sites;
  if (data.id !== id || data.version !== 1) throw Error('Invalid street drawing');
  return decorate(data, sites);
}
