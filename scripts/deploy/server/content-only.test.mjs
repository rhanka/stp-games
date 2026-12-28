import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkApproval } from './approval.mjs';
import { release } from './release.mjs';

// The merged-today case: no cluster account is configured for either
// tier, GitHub still allows administrator bypass, and releases must go
// out exactly as with main 38f16ce0 — preproduction, then production
// after the owner's approval, and a return straight to production.
const one = '1'.repeat(64);
const two = '2'.repeat(64);

test('no cluster secret: preproduction, production after approval, then a return', async () => {
  const events = [];
  const planFor = (direction, content) => ({
    scope: 'both', direction, content, manifest: '3'.repeat(64), server: '4'.repeat(64),
  });
  const tier = (name, overrides = {}) => ({
    api: null, tier: name,
    verifyImage: async () => { throw new Error('cluster proof without a cluster'); },
    publish: async ({ bootstrap }) => {
      assert.equal(bootstrap, false);
      events.push('publish ' + name);
    },
    check: async () => events.push('check ' + name),
    print: message => events.push('log ' + message),
    ...overrides,
  });

  // A server-only release cannot be honoured without a cluster account.
  await assert.rejects(
    release(tier('preproduction', { plan: { ...planFor('update', two), scope: 'server' } })),
    /requires a cluster account/);
  assert.deepEqual(events.filter(e => e.startsWith('publish')), []);
  events.length = 0;

  // 1. Preproduction publishes its content only and writes its proof.
  const proof = await release(tier('preproduction', { plan: planFor('update', two) }));
  assert.match(proof, /^[a-f0-9]{64}$/);

  // 2. Production: the owner's approval of this run is the only gate
  //    besides the preproduction proof. Administrator bypass is still
  //    enabled today, so it is only a warning without a cluster account.
  const owner = { login: 'owner', type: 'User' };
  const env = {
    id: 1, name: 'games-production', can_admins_bypass: true,
    protection_rules: [{ type: 'required_reviewers', reviewers: [{ type: 'User', reviewer: owner }] }],
    deployment_branch_policy: { custom_branch_policies: true },
  };
  const get = path => path.endsWith('/approvals')
    ? [{ environments: [env], state: 'approved', user: owner }]
    : path.endsWith('/deployment-branch-policies')
      ? { total_count: 1, branch_policies: [{ type: 'branch', name: 'main' }] }
      : env;
  const warnings = [];
  checkApproval(get, 'games-production', 'owner', true, '123', { warn: m => warnings.push(m) });
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].includes('administrators to bypass'));

  await assert.rejects(
    release(tier('production', { plan: planFor('update', two), preprodProof: '0'.repeat(64) })),
    /preproduction token/);
  assert.equal(await release(tier('production',
    { plan: planFor('update', two), preprodProof: proof })), proof);

  // 3. A return skips preproduction (as on main) and goes straight to
  //    production, still after the environment's owner approval above.
  await release(tier('production', { plan: planFor('return', one), direction: 'return' }));

  assert.deepEqual(events.filter(e => e.startsWith('publish ')), [
    'publish preproduction', 'publish production', 'publish production',
  ]);
  assert.ok(events.some(e => e.includes('server is not touched')));
});

test('run.sh without a cluster secret delegates without a kubeconfig, with one it decodes it', () => {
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
    assert.equal(empty.status, 0, empty.stderr);
    let seen = readFileSync(log, 'utf8');
    assert.ok(seen.includes('scripts/deploy/server/release.mjs preproduction deploy-inputs'));
    assert.ok(seen.includes('KUBECONFIG=<unset>'));

    const configured = run(Buffer.from('fake-kubeconfig').toString('base64'));
    assert.equal(configured.status, 0, configured.stderr);
    seen = readFileSync(log, 'utf8');
    assert.ok(seen.includes('config-content:fake-kubeconfig'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
