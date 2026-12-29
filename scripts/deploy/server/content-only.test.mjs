import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { loadAll as loadYaml } from '../vendor/js-yaml.mjs';

// Without a cluster account for a tier, the workflow must run the steps,
// scripts and inputs of main 38f16ce0 for that tier word for word, and no
// script of scripts/deploy/server may start. The server steps sit behind
// the one condition on env.GAMES_KUBE_CONFIG_DATA in deploy.yml.
const mainWorkflow = () => loadYaml(execFileSync('git',
  ['show', '38f16ce0:.github/workflows/deploy.yml'], { encoding: 'utf8' }))[0];
const currentWorkflow = () => loadYaml(readFileSync('.github/workflows/deploy.yml', 'utf8'))[0];

// The whole workflow is compared with main 38f16ce0: every key of every
// job, the exact step conditions, and the whole run text of every step on
// the content-only path. The only accepted differences are the closed list
// below (job keys, the added block in the two publish steps, and the
// account gates on steps). Any other change fails here.
const CONTENT_IF = "env.GAMES_KUBE_CONFIG_DATA == ''";
const SERVER_IF = "env.GAMES_KUBE_CONFIG_DATA != ''";
const JOB_ENV = { GAMES_KUBE_CONFIG_DATA: '${{ secrets.GAMES_KUBE_CONFIG_DATA }}' };
const allowedJobDiffs = {
  preprod: {
    if: "needs.prepare.outputs.direction == 'update' || inputs.scope == 'server'",
    'timeout-minutes': 45,
    outputs: { address: '${{ vars.SPA_SITE_URL }}', proof: '${{ steps.publish-server.outputs.proof }}' },
  },
  production: {
    needs: ['prepare', 'check', 'preprod', 'preprod-browser'],
    'timeout-minutes': 45,
  },
};
const allowedExtraJobKeys = { preprod: { env: JOB_ENV }, production: { env: JOB_ENV } };
const addedBlock = tier => [
  'echo "No GAMES_KUBE_CONFIG_DATA for ' + tier + '. The server is not touched; publishing content only."',
  'if [[ "${{ inputs.scope || \'both\' }}" == "server" ]]; then',
  '  echo "::error::A server-only release requires a cluster account. The server is not touched."',
  '  exit 1',
  'fi',
  '',
].join('\n');
const stripOneNewline = text => text.endsWith('\n') ? text.slice(0, -1) : text;
// The one added prepare step: it only reads the public production status
// and the checked-out history, and writes the server revision line to the
// job summary the owner sees before approving production.
const addedPrepareStep = {
  if: "steps.prepare.outputs.direction != 'update'",
  name: 'Show the production server revision for approval',
  env: {
    SERVER_SCOPE: "${{ inputs.scope || 'both' }}",
    SERVER_REVISION: '${{ inputs.server_revision }}',
  },
  run: [
    'baseline=771b4f801cd4e9e88e0e7369e92242b6cadfa474',
    "from=$(curl -fsS --max-time 15 https://games.sent-tech.ca/.release.json 2>/dev/null | jq -r '.server // empty' || true)",
    'if [[ -z "$from" ]]; then from=$baseline; fi',
    'if [[ "$SERVER_SCOPE" == "content" ]]; then',
    '  to=$from',
    'elif [[ -n "$SERVER_REVISION" ]]; then',
    '  to=$SERVER_REVISION',
    'else',
    '  to=$(git log -1 --format=%H HEAD -- deploy/site/base deploy/site/nginx deploy/site/overlays scripts/deploy/publisher/release-check/archive.mjs scripts/deploy/publisher/release-check/check.mjs scripts/deploy/publisher/release-check/kustomization.yaml scripts/deploy/publisher/release-check/mime.types || true)',
    '  if [[ -z "$to" ]]; then to=$from; fi',
    'fi',
    'line="Server: \\`$from\\` → \\`$to\\`"',
    'if [[ "$from" == "$to" ]]; then line="$line (unchanged)"; fi',
    "printf '\\n%s\\n' \"$line\" >> \"$GITHUB_STEP_SUMMARY\"",
    '',
  ].join('\n'),
};

test('without a cluster account the workflow equals main 38f16ce0 apart from the closed list', () => {
  const main = mainWorkflow();
  const current = currentWorkflow();
  assert.deepEqual(Object.keys(current.jobs).sort(), Object.keys(main.jobs).sort(), 'job names differ');
  for (const [key, value] of Object.entries(main)) {
    if (key === 'jobs' || key === 'on' || key === true || key === 'true') continue;
    assert.deepEqual(current[key], value, 'top-level key ' + key + ' differs from main');
  }
  const mainOn = main.on ?? main[true] ?? main.true;
  const currentOn = current.on ?? current[true] ?? current.true;
  assert.deepEqual(currentOn.workflow_run, mainOn.workflow_run, 'workflow_run trigger differs');
  assert.deepEqual(currentOn.workflow_dispatch.inputs.version,
    mainOn.workflow_dispatch.inputs.version, 'version input differs');
  assert.deepEqual(Object.keys(currentOn.workflow_dispatch.inputs).sort(),
    ['scope', 'server_revision', 'version'], 'dispatch inputs differ');
  assert.deepEqual(currentOn.workflow_dispatch.inputs.scope, {
    description: 'Change the server, the content, or both',
    type: 'choice', options: ['both', 'server', 'content'], default: 'both',
  });
  assert.deepEqual(currentOn.workflow_dispatch.inputs.server_revision, {
    description: 'Full main commit for a server return. Empty uses the latest server.',
    type: 'string',
  });

  const serverRuns = [];
  for (const jobName of Object.keys(main.jobs)) {
    const mainJob = main.jobs[jobName];
    const currentJob = current.jobs[jobName];
    for (const key of Object.keys(mainJob)) {
      if (key === 'steps') continue;
      const allowed = allowedJobDiffs[jobName]?.[key];
      assert.deepEqual(currentJob[key], allowed ?? mainJob[key],
        'job ' + jobName + ' key ' + key + ' differs from main');
    }
    for (const key of Object.keys(currentJob)) {
      if (key in mainJob) continue;
      assert.deepEqual(currentJob[key], allowedExtraJobKeys[jobName]?.[key],
        'job ' + jobName + ' has unexpected key ' + key);
    }
    // No step condition outside the closed list may appear.
    for (const step of currentJob.steps) {
      assert.ok([undefined, 'always()', "github.event_name == 'workflow_dispatch'", CONTENT_IF, SERVER_IF,
        addedPrepareStep.if]
        .includes(step.if), 'unexpected step condition in job ' + jobName + ': ' + step.if);
    }
    serverRuns.push(...currentJob.steps.filter(step => step.if === SERVER_IF).map(step => step.run ?? ''));
    const contentSteps = currentJob.steps.filter(step => step.if !== SERVER_IF);
    if (jobName === 'prepare') {
      const addedIndex = contentSteps.findIndex(step => step.name === addedPrepareStep.name);
      assert.ok(addedIndex >= 0, 'prepare job lacks the server revision summary step');
      assert.equal(addedIndex, 4, 'prepare server revision summary step moved');
      assert.deepEqual(contentSteps[addedIndex], addedPrepareStep,
        'prepare server revision summary step differs from the closed list');
      contentSteps.splice(addedIndex, 1);
    }
    const expectedSteps = structuredClone(mainJob.steps);
    assert.equal(contentSteps.length, expectedSteps.length,
      'job ' + jobName + ' content-only step count differs from main');
    for (let index = 0; index < expectedSteps.length; index++) {
      const expected = expectedSteps[index];
      const actual = contentSteps[index];
      const label = 'job ' + jobName + ' step ' + index + ' (' + (actual.name ?? actual.uses) + ')';
      if (actual.if === CONTENT_IF) expected.if = CONTENT_IF;
      if (actual.name?.startsWith('Publish and read every file from')) {
        const tier = actual.name.endsWith('preproduction') ? 'preproduction' : 'production';
        const block = addedBlock(tier);
        assert.equal((actual.run ?? '').split(block).length - 1, 1,
          label + ': the added block must appear exactly once, word for word');
        assert.equal(stripOneNewline(actual.run.replace(block, '')),
          stripOneNewline(expected.run ?? ''), label + ': run differs from main');
        delete actual.run;
        delete expected.run;
      }
      assert.deepEqual(actual, expected, label + ' differs from main');
    }
  }
  // No server script starts on the content-only path, in any job.
  const contentRuns = Object.values(current.jobs)
    .flatMap(job => job.steps.filter(step => step.if !== SERVER_IF).map(step => step.run ?? ''));
  assert.ok(contentRuns.every(run => !run.includes('scripts/deploy/server/')),
    'a server script starts without a cluster account');
  // With an account the same condition admits the server scripts.
  const serverText = serverRuns.join('\n');
  for (const expected of ['scripts/deploy/server/approval.mjs', 'scripts/deploy/server/render.mjs',
    'scripts/deploy/server/run.sh']) {
    assert.ok(serverText.includes(expected), expected + ' behind the condition');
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
      'exit "${FAKE_NODE_EXIT:-0}"',
      '',
    ].join('\n'));
    chmodSync(join(fakeBin, 'node'), 0o755);
    const run = (secret, extra = {}) => spawnSync('bash',
      ['scripts/deploy/server/run.sh', 'preproduction', 'deploy-inputs'], {
        encoding: 'utf8',
        env: { ...process.env, PATH: fakeBin + ':' + process.env.PATH,
          DEPLOY_TOOLS: '', GAMES_KUBE_CONFIG_DATA: secret,
          RUNNER_TEMP: join(process.cwd(), root), FAKE_NODE_LOG: join(process.cwd(), log),
          ...extra },
      });
    const kubeDirs = () => [...readFileSync(log, 'utf8')
      .matchAll(/^KUBECONFIG=(.*)$/gm)].map(match => dirname(match[1]));

    const empty = run('');
    assert.equal(empty.status, 1);
    assert.ok(empty.stderr.includes('needs a cluster account'), empty.stderr);

    const secret = Buffer.from('fake-kubeconfig').toString('base64');
    const configured = run(secret);
    assert.equal(configured.status, 0, configured.stderr);
    const seen = readFileSync(log, 'utf8');
    assert.ok(seen.includes('scripts/deploy/server/release.mjs preproduction deploy-inputs'));
    assert.ok(seen.includes('config-content:fake-kubeconfig'));
    assert.equal(kubeDirs().length, 1);
    assert.ok(!existsSync(kubeDirs()[0]), 'kubeconfig directory removed on success');

    const failed = run(secret, { FAKE_NODE_EXIT: '7' });
    assert.equal(failed.status, 7, 'run.sh keeps the node exit code');
    assert.equal(kubeDirs().length, 2);
    assert.ok(!existsSync(kubeDirs()[1]), 'kubeconfig directory removed on failure');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
