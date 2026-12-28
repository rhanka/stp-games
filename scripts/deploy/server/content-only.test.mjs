import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadAll as loadYaml } from '../vendor/js-yaml.mjs';

// Without a cluster account for a tier, the workflow must run the steps,
// scripts and inputs of main 38f16ce0 for that tier word for word, and no
// script of scripts/deploy/server may start. The server steps sit behind
// the one condition on env.GAMES_KUBE_CONFIG_DATA in deploy.yml.
const mainWorkflow = () => loadYaml(execFileSync('git',
  ['show', '38f16ce0:.github/workflows/deploy.yml'], { encoding: 'utf8' }))[0];
const currentWorkflow = () => loadYaml(readFileSync('.github/workflows/deploy.yml', 'utf8'))[0];

function scriptsOf(run = '') {
  const scripts = [];
  for (const line of run.split('\n')) {
    for (const match of line.matchAll(/(?:node|bash)\s+((?:--test\s+)?(?:--test-concurrency=\S+\s+)?scripts\/[^\s|;&\\]+(?:\s+[^\s|;&\\]+)*)/g)) {
      scripts.push(match[1].trim().replace(/\s+/g, ' '));
    }
  }
  return scripts;
}
const stepView = step => ({
  id: step.name ?? step.uses,
  uses: step.uses ?? null,
  with: step.with ?? null,
  env: step.env ?? null,
  scripts: scriptsOf(step.run),
});
function included(step, account) {
  if (step.if === undefined || String(step.if).includes('always()') ||
    String(step.if).includes('workflow_dispatch')) return true;
  if (String(step.if).includes("GAMES_KUBE_CONFIG_DATA != ''")) return account;
  if (String(step.if).includes("GAMES_KUBE_CONFIG_DATA == ''")) return !account;
  assert.fail('Unexpected step condition in deploy.yml: ' + step.if);
}
function jobsFor(workflow, direction, account) {
  const names = direction === 'update'
    ? ['prepare', 'check', 'preprod', 'preprod-browser', 'production']
    : ['prepare', 'check', 'production'];
  return Object.fromEntries(names.map(name => [name,
    workflow.jobs[name].steps.filter(step => included(step, account)).map(stepView)]));
}

test('without a cluster account the steps, scripts and inputs equal main 38f16ce0', () => {
  const main = mainWorkflow();
  const current = currentWorkflow();
  for (const direction of ['update', 'same', 'return']) {
    assert.deepEqual(jobsFor(current, direction, false), jobsFor(main, direction, false),
      direction + ' content-only path differs from main 38f16ce0');
  }
  // No server script starts on the content-only path, in any job.
  const contentScripts = Object.values(jobsFor(current, 'update', false))
    .flat().flatMap(step => step.scripts);
  assert.ok(contentScripts.every(script => !script.includes('scripts/deploy/server/')));
  // With an account the same condition admits the server scripts.
  const serverScripts = Object.values(jobsFor(current, 'update', true))
    .flat().flatMap(step => step.scripts);
  for (const expected of ['scripts/deploy/server/approval.mjs', 'scripts/deploy/server/render.mjs',
    'scripts/deploy/server/run.sh']) {
    assert.ok(serverScripts.some(script => script.startsWith(expected)), expected + ' behind the condition');
  }
});

test('run.sh refuses without a cluster account and decodes the kubeconfig with one', () => {
  mkdirSync('tmp', { recursive: true });
  const root = mkdtempSync(join('tmp', 'games-content-only-'));
  try {
    const fakeBin = join(root, 'bin');
    mkdirSync(fakeBin);
    const log = join(root, 'node.log');
    writeFileSync(join(fakeBin, 'node'), [
      '#!/bin/sh',
      'exec >> "$FAKE_NODE_LOG" 2>&1',
      "printf 'args:'",
      'for a in "$@"; do printf \' %s\' "$a"; done',
      "printf '\\nKUBECONFIG=%s\\n' \"${KUBECONFIG:-<unset>}\"",
      'if [ -n "${KUBECONFIG:-}" ] && [ -f "$KUBECONFIG" ]; then printf \'config-content:\'; cat "$KUBECONFIG"; printf \'\\n\'; fi',
      '',
    ].join('\n'));
    chmodSync(join(fakeBin, 'node'), 0o755);
    const run = secret => spawnSync('bash',
      ['scripts/deploy/server/run.sh', 'preproduction', 'deploy-inputs'], {
        encoding: 'utf8',
        env: { ...process.env, PATH: fakeBin + ':' + process.env.PATH,
          DEPLOY_TOOLS: '', GAMES_KUBE_CONFIG_DATA: secret,
          RUNNER_TEMP: join(process.cwd(), root), FAKE_NODE_LOG: join(process.cwd(), log) },
      });

    const empty = run('');
    assert.equal(empty.status, 1);
    assert.ok(empty.stderr.includes('needs a cluster account'), empty.stderr);

    const configured = run(Buffer.from('fake-kubeconfig').toString('base64'));
    assert.equal(configured.status, 0, configured.stderr);
    const seen = readFileSync(log, 'utf8');
    assert.ok(seen.includes('scripts/deploy/server/release.mjs preproduction deploy-inputs'));
    assert.ok(seen.includes('config-content:fake-kubeconfig'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
