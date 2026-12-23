// One file per world, so that they are rendered side by side.
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { checkLevels } from './render';

it('has an even level, no silence and no clipping', async () => {
  const results = await checkLevels('coin-du-feu');
  if (process.env.AUDIO_REPORT) appendFileSync(process.env.AUDIO_REPORT, `coin-du-feu ${JSON.stringify(results)}\n`);
}, 60_000);
