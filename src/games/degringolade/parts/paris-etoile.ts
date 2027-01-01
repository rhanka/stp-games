import data from './streets/etoile.json';
import type { Pack } from './streets/layout';
import { streets } from './streets/part';

export default streets('paris-etoile', data as Pack);
