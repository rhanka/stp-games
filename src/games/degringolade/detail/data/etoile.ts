// Whole survey for the offline study tools only.
import map from './etoile/map.json' with { type: 'json' };
import rows0 from './etoile/rows0.json' with { type: 'json' };
import rows1 from './etoile/rows1.json' with { type: 'json' };
import horizon0 from './etoile/horizon0.json' with { type: 'json' };
import horizon1 from './etoile/horizon1.json' with { type: 'json' };
import { survey } from '../survey.ts';

export default survey(map, rows0, rows1, horizon0, horizon1);
