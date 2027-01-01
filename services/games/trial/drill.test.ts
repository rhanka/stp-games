import { join } from 'node:path';
import { expect, it } from 'vitest';
import { drill } from './drill';
import { buildRules } from './rules';

it('plays and restores with a folder bucket, including disk, bucket, crash and proof failures', async () => {
  const { source } = await buildRules(join(import.meta.dirname, '../../..'));
  const steps: string[] = [];
  await drill(source, (step) => steps.push(step));
  expect(steps).toHaveLength(7);
});
