import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { loadAll as loadYaml } from '../vendor/js-yaml.mjs';

// Without a cluster account for a tier, the workflow must run the steps,
// scripts and inputs of main 38f16ce0 for that tier word for word, and no
// script of scripts/deploy/server may start. The server steps sit behind
// the job env flag GAMES_CLUSTER_CONFIGURED in deploy.yml: the job env
// derives it from secrets.GAMES_KUBE_CONFIG_DATA (the secrets context is
// not available in steps.if), and the steps test that flag only.
const mainWorkflow = () => loadYaml(execFileSync('git',
  ['show', '38f16ce0:.github/workflows/deploy.yml'], { encoding: 'utf8' }))[0];
const currentWorkflow = () => loadYaml(readFileSync('.github/workflows/deploy.yml', 'utf8'))[0];

// The whole workflow is compared with main 38f16ce0: every key of every
// job, the exact step conditions, and the whole run text of every step on
// the content-only path. The only accepted differences are the closed list
// below (job keys, the job env flag in the two tier jobs, the added block
// in the two publish steps, the account gates on steps and the two exact
// repository addresses on the prepare and concurrency conditions). Any other
// change fails here.
const CONTENT_IF = "env.GAMES_CLUSTER_CONFIGURED != 'true'";
const SERVER_IF = "env.GAMES_CLUSTER_CONFIGURED == 'true'";
const CLUSTER_FLAG = "${{ secrets.GAMES_KUBE_CONFIG_DATA != '' }}";
const allowedJobDiffs = {
  preprod: {
    if: "needs.prepare.outputs.direction == 'update' || inputs.scope == 'server'",
    'timeout-minutes': 45,
    outputs: { address: '${{ vars.SPA_SITE_URL }}', proof: '${{ steps.publish-server.outputs.proof }}' },
  },
  production: {
    needs: ['prepare', 'check', 'preprod', 'preprod-browser'],
    if: "!cancelled() && needs.prepare.result == 'success' && needs.check.result == 'success' && (inputs.scope != 'server' || needs.preprod.result == 'success') && ((needs.prepare.outputs.direction != 'update' && needs.preprod.result == 'skipped' && needs.preprod-browser.result == 'skipped') || needs.preprod-browser.result == 'success')",
    'timeout-minutes': 45,
  },
};
const allowedExtraJobKeys = {
  preprod: { env: { GAMES_CLUSTER_CONFIGURED: CLUSTER_FLAG } },
  production: { env: { GAMES_CLUSTER_CONFIGURED: CLUSTER_FLAG } },
};
const addedBlock = tier => [
  'echo "No GAMES_KUBE_CONFIG_DATA for ' + tier + '. The server is not touched; publishing content only."',
  'if [[ "$SCOPE" == "server" ]]; then',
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
    'line="Server: \\`$from\\` → \\`$to\\` (only with a cluster account)"',
    'if [[ "$from" == "$to" ]]; then line="$line (unchanged)"; fi',
    "printf '\\n%s\\n' \"$line\" >> \"$GITHUB_STEP_SUMMARY\"",
    '',
  ].join('\n'),
};

const bothAddresses = (condition) => {
  // Written out here: this test runs on every pull request and must not follow the list it checks.
  const tests = ["github.repository == 'rhanka/stp-games'", "github.repository == 'stp-platform/stp-games'"];
  return condition.replace(tests[0], `(${tests.join(' || ')}) && github.repository_id == '1507756052'`);
};

test('without a cluster account the workflow equals main 38f16ce0 apart from the closed list', () => {
  const main = mainWorkflow();
  const current = currentWorkflow();
  assert.deepEqual(Object.keys(current.jobs).sort(), Object.keys(main.jobs).sort(), 'job names differ');
  for (const [key, value] of Object.entries(main)) {
    if (key === 'jobs' || key === 'on' || key === true || key === 'true') continue;
    const expected = key === 'concurrency' ? { ...value, group: bothAddresses(value.group) } : value;
    assert.deepEqual(current[key], expected, 'top-level key ' + key + ' differs from main');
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
      const allowed = jobName === 'prepare' && key === 'if'
        ? bothAddresses(mainJob.if) : allowedJobDiffs[jobName]?.[key];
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
        assert.equal(actual.env?.SCOPE, "${{ inputs.scope || 'both' }}", label + ': scope variable');
        delete actual.env.SCOPE;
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

test('the production job condition admits exactly the table of directions, scopes and preprod results', () => {
  const expression = currentWorkflow().jobs.production.if;
  const evaluate = ({ direction, scope, preprodResult, browserResult, cancelled = false }) => {
    const js = expression
      .replaceAll('needs.preprod-browser.result', 'browserResult')
      .replaceAll('needs.preprod.result', 'preprodResult')
      .replaceAll('needs.prepare.outputs.direction', 'direction')
      .replaceAll('needs.prepare.result', 'prepareResult')
      .replaceAll('needs.check.result', 'checkResult')
      .replaceAll('inputs.scope', 'scope')
      .replaceAll('cancelled()', 'cancelled');
    assert.ok(!/needs\.|inputs\.|cancelled\(\)/.test(js), 'unmapped expression in: ' + js);
    return new Function('direction', 'scope', 'preprodResult', 'browserResult', 'prepareResult', 'checkResult', 'cancelled',
      'return (' + js + ')')(direction, scope, preprodResult, browserResult, 'success', 'success', cancelled);
  };
  for (const direction of ['update', 'same', 'return']) {
    for (const scope of ['both', 'server']) {
      for (const preprodResult of ['success', 'failure', 'skipped', 'cancelled']) {
        // preprod-browser has no if of its own: it runs only after a
        // successful preprod, and here it then succeeds; otherwise skipped.
        const browserResult = preprodResult === 'success' ? 'success' : 'skipped';
        const expected = (scope !== 'server' || preprodResult === 'success') &&
          (browserResult === 'success' ||
            (direction !== 'update' && preprodResult === 'skipped' && browserResult === 'skipped'));
        assert.equal(evaluate({ direction, scope, preprodResult, browserResult }), expected,
          direction + ' scope=' + scope + ' preprod=' + preprodResult + ' browser=' + browserResult);
      }
      // A failed browser trial stops production even after a good preprod.
      assert.equal(evaluate({ direction, scope, preprodResult: 'success', browserResult: 'failure' }), false,
        direction + ' scope=' + scope + ' browser=failure');
    }
  }
  assert.equal(evaluate({ direction: 'update', scope: 'both', preprodResult: 'success',
    browserResult: 'success', cancelled: true }), false, 'a cancelled run never reaches production');
});

// Every expression in every workflow file may use only the contexts
// GitHub allows at that place. Rows copied from the context availability
// table (only the rows our files use):
// https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#context-availability
// In particular secrets is absent from jobs.<job_id>.steps.if, so a step
// condition can never test a secret directly; deploy.yml tests the job
// env flag derived from the secret in jobs.<job_id>.env instead.
const row = (...contexts) => new Set(contexts);
const ALLOWED_CONTEXTS = {
  concurrency: row('github', 'inputs', 'vars'),
  'jobs.<job_id>.env': row('github', 'needs', 'strategy', 'matrix', 'vars', 'secrets', 'inputs'),
  'jobs.<job_id>.environment.url': row('github', 'needs', 'strategy', 'matrix', 'job', 'runner', 'env', 'vars', 'steps', 'inputs'),
  'jobs.<job_id>.if': row('github', 'needs', 'vars', 'inputs'),
  'jobs.<job_id>.name': row('github', 'needs', 'strategy', 'matrix', 'vars', 'inputs'),
  'jobs.<job_id>.outputs.<output_id>': row('github', 'needs', 'strategy', 'matrix', 'job', 'runner', 'env', 'vars', 'secrets', 'steps', 'inputs'),
  'jobs.<job_id>.strategy': row('github', 'needs', 'vars', 'inputs'),
  'jobs.<job_id>.steps.env': row('github', 'needs', 'strategy', 'matrix', 'job', 'runner', 'env', 'vars', 'secrets', 'steps', 'inputs'),
  'jobs.<job_id>.steps.if': row('github', 'needs', 'strategy', 'matrix', 'job', 'runner', 'env', 'vars', 'steps', 'inputs'),
  'jobs.<job_id>.steps.run': row('github', 'needs', 'strategy', 'matrix', 'job', 'runner', 'env', 'vars', 'secrets', 'steps', 'inputs'),
  'jobs.<job_id>.steps.with': row('github', 'needs', 'strategy', 'matrix', 'job', 'runner', 'env', 'vars', 'secrets', 'steps', 'inputs'),
};
const placeOf = path => {
  if (path[0] === 'concurrency') return 'concurrency';
  if (path[0] !== 'jobs') return path.join('.');
  const rest = path.slice(2);
  if (rest[0] === 'steps') return 'jobs.<job_id>.steps.' + rest[2];
  if (rest[0] === 'outputs') return 'jobs.<job_id>.outputs.<output_id>';
  if (rest[0] === 'environment') return rest[1] === 'url'
    ? 'jobs.<job_id>.environment.url' : 'jobs.<job_id>.environment';
  return 'jobs.<job_id>.' + rest[0];
};

test('every workflow expression uses only contexts allowed at its place', () => {
  const files = readdirSync('.github/workflows')
    .filter(name => name.endsWith('.yml')).sort();
  assert.ok(files.length, 'no workflow files found');
  let checked = 0;
  for (const file of files) {
    const workflow = loadYaml(readFileSync('.github/workflows/' + file, 'utf8'))[0];
    const walk = (node, path) => {
      if (typeof node === 'string') {
        // An if value is an expression with or without the ${{ }} wrapper;
        // everywhere else only the wrapped parts are expressions.
        const expressions = path[path.length - 1] === 'if' ? [node]
          : [...node.matchAll(/\$\{\{([\s\S]*?)\}\}/g)].map(match => match[1]);
        for (const expression of expressions) {
          // A context is a root name only: not a property after a dot
          // (strategy.job-total is the strategy, not the job context).
          const used = new Set([...expression
            .replace(/'(?:[^']|'')*'/g, "''")
            .matchAll(/(?<![\w.-])(github|env|vars|jobs|job|steps|runner|secrets|strategy|matrix|needs|inputs)(?![\w-])/g)]
            .map(match => match[1]));
          if (!used.size) continue;
          checked++;
          const place = placeOf(path);
          const allowed = ALLOWED_CONTEXTS[place];
          assert.ok(allowed, file + ': no copied availability row for ' + place +
            '; copy the row from the contexts availability table');
          for (const context of used) {
            assert.ok(allowed.has(context), file + ': ' + place + ' uses context ' + context +
              ' in "' + expression.trim() + '", which GitHub does not allow there');
          }
        }
        return;
      }
      if (Array.isArray(node)) {
        node.forEach((item, index) => walk(item, [...path, String(index)]));
      } else if (node && typeof node === 'object') {
        for (const [key, value] of Object.entries(node)) walk(value, [...path, String(key)]);
      }
    };
    walk(workflow, []);
  }
  assert.ok(checked, 'no workflow expression was checked');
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
