import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { GAMES_FILE, readGames } from './android-games.mjs';
import { billingProofs } from './android-play-billing.mjs';
import { loadAll } from './deploy/vendor/js-yaml.mjs';

const setting = 'VITE_PLAY_BILLING';
const manual = "github.event_name == 'workflow_dispatch' && inputs.play_billing";
const optIn = `\${{ ${manual} && '1' || '0' }}`;
type Step = { name?: string; run?: string; if?: string; env?: Record<string, string> };
type Workflow = {
  on: { workflow_dispatch: { inputs: Record<string, unknown> } };
  jobs: { build: { env?: Record<string, string>; steps: Step[] } };
};

for (const name of ['release', 'android']) {
  it(`${name} enables Play billing only on explicit manual dispatch`, () => {
    const source = readFileSync(`.github/workflows/${name}.yml`, 'utf8');
    const [workflow] = loadAll(source) as Workflow[];
    expect(source).not.toMatch(/\b(?:vars|env)\.VITE_(?:FLIPPER_)?PLAY_BILLING/);
    expect(workflow.on.workflow_dispatch.inputs.play_billing).toMatchObject({ type: 'boolean', default: false });
    const build = workflow.jobs.build;
    if (name === 'android') expect(build.env?.[setting]).toBe(optIn);
    else {
      expect(build.steps.find(step => step.run === 'npm run build')?.env?.[setting]).toBe(optIn);
      expect(build.steps.find(step => step.name === 'Check the hosted Play billing mode')).toMatchObject({
        run: 'node scripts/android-play-billing.mjs assets "$PLAY_BILLING_MODE"',
        env: { PLAY_BILLING_MODE: `\${{ ${manual} && 'on' || 'off' }}` },
      });
      expect(build.steps.find(step => step.name === 'Verify explicit hosted billing release in Chromium')).toMatchObject({
        if: manual, run: expect.stringContaining('node scripts/android-play-billing.mjs browser on'),
      });
    }
  });
}

it('discovers both proofs from the Android app list and refuses missing coverage', () => {
  const { games } = readGames(readFileSync(GAMES_FILE, 'utf8'));
  expect(billingProofs(games)).toContainEqual({
    assets: 'scripts/android-flipper-assets.mjs', browser: 'scripts/android-flipper-browser.mjs',
  });
  expect(billingProofs([{ id: 'plain' }, { id: 'example' }], file => file.startsWith('scripts/android-example-')))
    .toEqual([{ assets: 'scripts/android-example-assets.mjs', browser: 'scripts/android-example-browser.mjs' }]);
  expect(() => billingProofs([{ id: 'example' }], file => file.endsWith('-browser.mjs'))).toThrow('needs both');
  expect(() => billingProofs([{ id: 'example' }], () => false)).toThrow('No Play billing proofs');
});
