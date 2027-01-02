import type { Sites } from '../parts/streets/part';
import { avenues } from './avenues';
import { fixtures } from './fixtures';
import { decorate as relief, type Elevations } from './relief';

export { facade, type Elevations } from './relief';

// The local viewer and survey tools have the whole drawing in memory.
export function decorate(data: Elevations, sites: Sites): Sites {
  return relief(data, sites, avenues, fixtures);
}
