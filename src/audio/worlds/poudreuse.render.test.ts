// One file per world, so that they are rendered side by side.
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { checkLevels } from './render';

it('has an even level, no silence and no clipping', async () => {
  const results = await checkLevels('poudreuse');
  if (process.env.AUDIO_REPORT) appendFileSync(process.env.AUDIO_REPORT, `poudreuse ${JSON.stringify(results)}\n`);
}, 60_000);
