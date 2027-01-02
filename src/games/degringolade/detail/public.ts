import type { Sites } from '../parts/streets/part';
import data from './data/etoile.json';
import sculpt from './etoile';
import { decorate, type Elevations } from './stone';

/** A closed list for the public game pack. The study registry and its
 * other surveys are reachable only from the local review build. */
export function star(base: Sites): Sites {
  if (data.id !== 'etoile' || data.version !== 1) throw Error('Invalid street drawing');
  return decorate(data as unknown as Elevations, sculpt(base));
}
