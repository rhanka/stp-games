import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  buildCommit, checkPublicationSite, deploymentDirection, loadPolicy, productionUrl, registeredSite, requireAgreement, selectVersions,
} from './decision.mjs';
import { releaseProvenance, sha256 } from './releases.mjs';
import * as releases from './releases.mjs';
import * as decision from './decision.mjs';
import * as publication from './publish.mjs';
import { currentRepository, defaultRepository, repositories } from './publisher/scripts/repository.mjs';
import { load } from './vendor/js-yaml.mjs';

const oldAddress = 'rhanka/stp-games';
const newAddress = 'stp-platform/stp-games';
const refusedAddresses = ['another/stp-games', 'rhanka/another', 'stp-platform/stp-games-copy', 'STP-Platform/stp-games'];

test('only the two exact GitHub addresses are allowed', () => {
  assert.deepEqual(repositories, [oldAddress, newAddress]);
  assert.equal(defaultRepository, oldAddress);
  for (const name of repositories) assert.equal(currentRepository(name), name);
  for (const name of [...refusedAddresses, '']) assert.throws(() => currentRepository(name), /Untrusted GitHub repository/);
});

test('GitHub requests use the current address and still refuse redirects', async (t) => {
  const original = process.env.GITHUB_REPOSITORY;
  t.after(() => {
    if (original === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = original;
  });
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, `https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/runs/12`);
    assert.equal(options.redirect, 'error');
    return Response.json({ id: 12 });
  });
  for (const name of repositories) {
    process.env.GITHUB_REPOSITORY = name;
    assert.deepEqual(await releases.github('/actions/runs/12'), { id: 12 });
  }
  process.env.GITHUB_REPOSITORY = refusedAddresses[0];
  await assert.rejects(releases.github('/actions/runs/12'), /Untrusted GitHub repository/);
  assert.equal(fetch.mock.callCount(), repositories.length);
});

test('Release and Deploy mirror the repository list in their job guards', () => {
  const workflow = (name) => load(readFileSync(new URL(`../../.github/workflows/${name}.yml`, import.meta.url), 'utf8'));
  const release = workflow('release');
  const deploy = workflow('deploy');
  const guard = '(' + repositories.map((name) => `github.repository == '${name}'`).join(' || ') + ")" + " && github.repository_id == '1507756052'";
  assert.equal(release.jobs.build.if, guard + " && (github.event_name == 'push' || github.ref == 'refs/heads/main')");
  assert.ok(deploy.jobs.prepare.if.startsWith(guard + " && github.ref == 'refs/heads/main' &&"));
  const compress = (condition) => condition.replace(/\s+/g, ' ').trim();
  const deployCondition = compress(deploy.jobs.prepare.if);
  assert.equal(compress(deploy.concurrency.group),
    "${{ ( " + deployCondition + " ) && 'games-deployment' || format('games-deployment-filtered-{0}', github.run_id) }}");
  assert.match(deployCondition, /github\.event\.workflow_run\.head_repository\.full_name == github\.repository/);
  for (const definition of [release, deploy]) {
    for (const job of Object.values(definition.jobs)) {
      for (const step of job.steps ?? []) {
        if (step.run) assert.ok(!step.run.includes('${{'), step.name ?? step.id);
      }
    }
  }
});

test('automatic deployment compares with the online build even when versions were skipped', () => {
  assert.deepEqual(selectVersions('workflow_run', '0.2.175', '0.2.176', '0.2.173'),
    { current: '0.2.173', target: '0.2.176', direction: 'update' });
  assert.equal(deploymentDirection('0.2.10', '0.2.9'), 'update');
  assert.equal(buildCommit('<title>Games</title><meta name="version" content="c3e1331 1798370151">'), 'c3e1331');
  assert.throws(() => buildCommit('<title>Games</title>'), /did not identify/);
  assert.throws(() => selectVersions('workflow_dispatch', 'latest', undefined, '0.2.173'), /Expected a version/);
  assert.throws(() => selectVersions('pull_request', '0.2.175', undefined, '0.2.173'), /Unsupported/);
});

test('a manual return uses the live baseline, while an older Release cannot return automatically', () => {
  assert.deepEqual(selectVersions('workflow_dispatch', '0.2.173', undefined, '0.2.176'),
    { current: '0.2.176', target: '0.2.173', direction: 'return' });
  assert.equal(selectVersions('workflow_dispatch', '0.2.176', undefined, '0.2.176').direction, 'same');
  assert.throws(() => selectVersions('workflow_run', undefined, '0.2.173', '0.2.176'), /Dispatch it manually/);
});

test('a saved-data agreement must cover the exact versions and every protected path', () => {
  const changes = ['src/shell/saved.ts', 'src/shell/results/store.ts'];
  const agreements = loadPolicy('agreements');
  const agree = (target, current, files, entries = agreements) => requireAgreement(target, current, files, entries);
  const recorded = agree('0.2.176', '0.2.173', changes);
  assert.equal(recorded.who, 'Sentropic');
  assert.equal(agree('0.2.176', '0.2.175', ['src/core/session.ts']), null);
  assert.throws(() => agree('0.2.176', '0.2.175', changes), /compared with 0\.2\.175/);
  assert.throws(() => agree('0.2.173', '0.2.176', changes), /compared with 0\.2\.176/);
  assert.throws(() => agree('0.2.176', '0.2.173', [...changes, 'src/pwa/sw.js']), /src\/pwa\/sw\.js/);
  for (const record of [{ ...recorded, who: ' ' }, { ...recorded, date: '2026-02-30' }]) {
    assert.throws(() => agree('0.2.176', '0.2.173', changes, [record]), /reviewed agreement/);
  }
});

test('both environments use their exact registry entry', async () => {
  const publisher = await releases.loadPublisher();
  const sites = releases.loadPublisherSites(publisher);
  const [production, preproduction] = ['games-production', 'games-preprod'].map((name) => registeredSite(sites, name));
  for (const site of [production, preproduction]) {
    assert.equal(site, sites.find(({ app }) => app === site.app));
    assert.deepEqual(Object.keys(site).sort(), ['app', 'archivePattern', 'folder', 'host', 'maxArchiveBytes', 'maxFiles',
      'maxTotalBytes', 'oidcIssuer', 'readAccess', 'repository', 'workflowIdentity', 'writeAccess']);
    assert.ok(Object.values(site).every((value) => value !== undefined));
  }
  assert.equal(production.app, 'stp-games');
  assert.equal(preproduction.app, 'stp-games-preprod');
  assert.equal(preproduction.workflowIdentity, production.workflowIdentity);
  const preprod = (url, folder) => checkPublicationSite('games-preprod', url, folder, preproduction);
  const preprodUrl = `https://${preproduction.host}/`;
  assert.throws(() => preprod('', ''), /Configure SPA_SITE_URL and SPA_SITE_FOLDER.*games-preprod/);
  assert.throws(() => preprod(productionUrl, preproduction.folder), /registered host/);
  assert.throws(() => preprod(preprodUrl, production.folder), /registered host.*folder/);
  assert.throws(() => preprod(`${preprodUrl}path`, preproduction.folder), /HTTPS origin/);
  assert.equal(preprod(preprodUrl, preproduction.folder), preprodUrl);
  assert.equal(checkPublicationSite('games-production', productionUrl, production.folder, production), productionUrl);
  assert.throws(() => checkPublicationSite('games-production', preprodUrl, preproduction.folder, production), /registered host/);
});

test('storage writes in src are covered by the saved-data rule', () => {
  const storageCalls = [
    '\\.(setItem|removeItem)[[:space:]]*\\(',
    '(localStore|tabStore)[[:space:]]*\\(',
    '=>[[:space:]]*(window\\.|globalThis\\.)?(localStorage|sessionStorage)\\b',
    '\\b(localStorage|sessionStorage)\\.clear[[:space:]]*\\(',
    '\\b(localStorage|sessionStorage)[[:space:]]*\\[.*\\][[:space:]]*=([^=>]|$)',
    '\\bindexedDB\\b',
    'document\\.cookie[[:space:]]*=',
    '\\bcaches\\.(open|delete)[[:space:]]*\\(',
  ].join('|');
  const files = execFileSync('git', ['grep', '--untracked', '-IlzE',
    storageCalls,
    '--', 'src', ':(exclude,glob)**/*.test.*', ':(exclude,glob)**/*.e2e.*',
    ':(exclude,glob)**/testing/**', ':(exclude)src/shell/testPage.ts',
  ], { encoding: 'utf8' }).split('\0').filter(Boolean);
  assert.ok(files.includes('src/shell/saved.ts'));
  const missing = files.filter((file) => !decision.isProtectedSavedData(file));
  assert.deepEqual(missing, [], `Storage writes missing from the saved-data rule: ${missing.join(', ')}`);
});

test('new games are exempt and an agreement with back: true also covers its reverse', () => {
  const files = ['src/core/storage.ts', 'src/games/new-game/store.ts', 'src/games/old-game/progress.ts'];
  const entry = { version: '0.2.183', comparedWith: '0.2.182', back: true,
    files: [files[0], files[2]], who: 'Sentropic', date: '2026-12-27' };
  const olderGames = new Set(['old-game']);
  assert.equal(requireAgreement('0.2.183', '0.2.182', files, [entry], olderGames), entry);
  assert.equal(requireAgreement('0.2.182', '0.2.183', files, [entry], olderGames), entry);
  assert.throws(() => requireAgreement('0.2.182', '0.2.183', files, [{ ...entry, back: false }], olderGames),
    /src\/core\/storage\.ts.*src\/games\/old-game\/progress\.ts/);
  assert.throws(() => requireAgreement('0.2.183', '0.2.182', files, [
    { ...entry, files: [files[0]] },
  ], olderGames), /src\/games\/old-game\/progress\.ts/);
});

test('saved-data format modules are protected even when they do not write', () => {
  for (const path of ['src/shell/learning/minutes.ts', 'src/core/bridgeProgress.ts',
    'src/core/sandProgress.ts', 'src/shell/savedProgress.ts']) {
    assert.equal(decision.isProtectedSavedData(path), true, path);
  }
});

test('the recorded bidirectional agreements cannot authorize a jump over a neighbour', () => {
  const agreements = loadPolicy('agreements');
  const changes = agreements.filter(({ version }) => ['0.2.181', '0.2.183'].includes(version))
    .flatMap(({ files }) => files);
  assert.throws(() => requireAgreement('0.2.180', '0.2.183', changes, agreements), /compared with 0\.2\.183/);
});

test('trial policy distinguishes a missing version from an intentionally empty list', () => {
  assert.throws(() => decision.trialsFor('0.2.172'), /0\.2\.172.*trials\.json/);
  for (let patch = 177; patch <= 183; patch++) assert.ok(Array.isArray(decision.trialsFor(`0.2.${patch}`)));
  const required = { trial: 'spaces-back', baseline: '0.2.182' };
  assert.deepEqual(decision.trialsFor('0.2.183').find(({ trial }) => trial === required.trial), required);
  for (const list of [[], [{ trial: 'spaces-back', baseline: '0.2.181' }]]) {
    assert.throws(() => decision.trialsFor('0.2.183', { '0.2.183': list }), /spaces-back.*0\.2\.182/);
  }
  assert.deepEqual(decision.trialsFor('0.2.186').find(({ trial }) => trial === 'cars-back'),
    { trial: 'cars-back', baseline: '0.2.185' });
  for (const list of [[], [{ trial: 'cars-back', baseline: '0.2.184' }]]) {
    assert.throws(() => decision.trialsFor('0.2.186', { '0.2.186': list }), /cars-back.*0\.2\.185/);
  }
  assert.equal(decision.trialsFor('0.2.179')[0].game, 'pluie-de-touches');
  assert.equal(decision.trialsFor('0.2.180')[0].game, 'cordes-d-ambre');
});

test('a successful rerun can publish attestations from an earlier attempt of that run', async () => {
  const repo = oldAddress;
  const path = '.github/workflows/release.yml';
  const identity = `https://github.com/${repo}/${path}@refs/heads/main`;
  const commit = 'a'.repeat(40);
  const archive = { id: '12', attempt: '1', identity };
  const manifest = { ...archive, attempt: '2' };
  const run = { conclusion: 'success', run_attempt: 2, head_sha: commit, name: 'Release', path, repository: { full_name: repo }, head_repository: { full_name: repo } };
  const getRun = async (id) => {
    assert.equal(id, '12');
    return run;
  };
  assert.deepEqual(await releases.publishedProof([archive], [manifest], commit, getRun, '12', repo), archive);
  assert.equal(await releases.publishedProof([archive], [manifest], commit, getRun, '13', repo), null);
  assert.equal(await releases.publishedProof([archive], [{ ...manifest, id: '13' }], commit, getRun, '12', repo), null);
  assert.equal(await releases.publishedProof([archive], [{ ...manifest, identity: 'other' }], commit, getRun, '12', repo), null);
  assert.equal(await releases.publishedProof([archive], [manifest], commit, async () => ({ ...run, conclusion: 'failure' }), '12', repo), null);
});

test('an old signed run still proves a release when GitHub reports the new address', async () => {
  const path = '.github/workflows/release.yml';
  const commit = 'a'.repeat(40);
  const proof = { id: '12', attempt: '1', identity: `https://github.com/${oldAddress}/${path}@refs/heads/main` };
  const run = { conclusion: 'success', run_attempt: 1, head_sha: commit, name: 'Release', path,
    repository: { full_name: newAddress }, head_repository: { full_name: newAddress } };
  assert.deepEqual(await releases.publishedProof([proof], [proof], commit, async () => run, '12', newAddress), proof);
  for (const field of ['repository', 'head_repository']) {
    const oldRun = { ...run, [field]: { full_name: oldAddress } };
    assert.equal(await releases.publishedProof([proof], [proof], commit, async () => oldRun, '12', newAddress), null);
  }
});

test('an attested Release remains successful after a failed or unfinished rerun', async () => {
  const repo = oldAddress;
  const path = '.github/workflows/release.yml';
  const commit = 'a'.repeat(40);
  const proof = { id: '12', attempt: '1', identity: `https://github.com/${repo}/${path}@refs/heads/main` };
  const run = { id: 12, head_sha: commit, name: 'Release', path, repository: { full_name: repo }, head_repository: { full_name: repo } };
  for (const conclusion of [null, 'failure', 'cancelled']) {
    const attempts = [];
    const found = await releases.publishedProof([proof], [proof], commit, async (id, attempt) => {
      assert.equal(id, '12');
      attempts.push(attempt);
      if (!attempt) return { ...run, run_attempt: 3, conclusion };
      return { ...run, run_attempt: attempt, conclusion: attempt === 1 ? 'success' : 'failure' };
    }, undefined, repo);
    assert.deepEqual(found, proof);
    assert.ok(attempts.includes(1));
  }
});

test('both environments must restrict deployments to the main branch and production needs a reviewer', async () => {
  const check = (policies, reviewers, branchPolicy = { custom_branch_policies: true, protected_branches: false }) =>
    publication.environmentProtection(async (path) => {
      if (path.endsWith('/deployment-branch-policies')) return { branch_policies: policies, total_count: policies.length };
      return {
        deployment_branch_policy: branchPolicy,
        protection_rules: [{ type: 'required_reviewers', reviewers: path.endsWith('games-production') ? reviewers : [] }],
      };
    });
  const main = { name: 'main', type: 'branch' };
  await check([main], [{}]);
  await assert.rejects(check([main, { name: '*', type: 'tag' }], [{}]), /games-preprod.*main/);
  await assert.rejects(check([{ ...main, type: 'tag' }], [{}]), /games-preprod.*main/);
  await assert.rejects(check([main], [{}], { custom_branch_policies: false, protected_branches: true }), /games-preprod.*main/);
  await assert.rejects(check([main], []), /games-production.*reviewer/);
  await assert.rejects(publication.environmentProtection(async (path) => {
    if (path.includes('games-production/')) return { branch_policies: [], total_count: 0 };
    if (path.endsWith('/deployment-branch-policies')) return { branch_policies: [main], total_count: 1 };
    return { deployment_branch_policy: { custom_branch_policies: true },
      protection_rules: [{ type: 'required_reviewers', reviewers: [{}] }] };
  }), /games-production.*main/);
});

const fileEntry = (path, content) => ({ path, size: Buffer.byteLength(content), sha256: sha256(content) });

test('activation polls the known former home page and handles first preprod publication', async () => {
  const candidate = { files: [fileEntry('index.html', 'new')] };
  for (const status of [404, 503]) {
    const first = async () => { throw new releases.PublicHttpError('/', status); };
    assert.equal(await publication.readHomeBeforeWrite(productionUrl, { preprod: true, read: first }), null);
    const waits = [];
    let reads = 0;
    await publication.waitForActivation(productionUrl, candidate, null, {
      read: async (_base, path) => {
        assert.equal(path, '');
        if (++reads === 1) return first();
        return Buffer.from('new');
      },
      wait: async (ms) => waits.push(ms),
    });
    assert.deepEqual(waits, [2000]);
  }
});

test('final read-back retries HTTP 408 and 425 and waits for stale bytes to converge', async () => {
  const expected = { version: '0.2.183', files: [fileEntry('index.html', 'new')] };
  const delays = [];
  const responses = [408, 425, 'old', 'new'];
  await publication.verifyLive(productionUrl, expected, {
    read: async (_base, path) => {
      assert.equal(path, '');
      const next = responses.shift();
      if (typeof next === 'number') throw new releases.PublicHttpError('/', next);
      return Buffer.from(next);
    },
    wait: async (ms) => { delays.push(ms); },
  });
  assert.deepEqual(delays, [1000, 1000, 1000]);
  await assert.rejects(publication.verifyLive(productionUrl, expected, {
    read: async () => { throw new releases.PublicHttpError('/', 403); },
    wait: () => assert.fail('HTTP 403 must stop CI verification'),
  }), /index\.html: HTTP 403/);
});

test('publication fault diagnostics report the pointer, home page and both versions independently', async () => {
  const home = '<meta name="version" content="aaaaaaa 1000000000">';
  const former = '<meta name="version" content="bbbbbbb 1000000000">';
  const known = [
    { version: '0.2.183', digest: 'a'.repeat(64), files: [fileEntry('index.html', home), fileEntry('health.txt', 'new')] },
    { version: '0.2.182', digest: 'b'.repeat(64), files: [fileEntry('index.html', former), fileEntry('health.txt', 'old')] },
  ];
  const log = [];
  await publication.onlineReport(productionUrl, known, {
    pointer: async () => Buffer.from(`${known[1].digest}\n${known[0].digest}\n`),
    read: async (_base, path) => Buffer.from(path ? 'old' : home),
    report: (line) => log.push(line),
  });
  assert.match(log[0], /release\.txt.*v0\.2\.182.*v0\.2\.183/);
  assert.match(log[1], /home page.*v0\.2\.183.*aaaaaaa/);
  assert.match(log[2], /1\/2.*v0\.2\.183/);
  assert.match(log[3], /1\/2.*v0\.2\.182/);

  log.length = 0;
  await publication.onlineReport(productionUrl, known, {
    pointer: async () => { throw new Error('bucket unavailable'); },
    read: async (_base, path) => {
      if (!path) throw new Error('home unavailable');
      return Buffer.from('old');
    },
    report: (line) => log.push(line),
  });
  assert.match(log[0], /release\.txt.*bucket unavailable/);
  assert.match(log[1], /home page.*public GET index\.html: request failed/);
  assert.doesNotMatch(log[1], /home unavailable/);
  assert.match(log[2], /0\/2.*v0\.2\.183.*1 could not be read/);
  assert.match(log[3], /1\/2.*v0\.2\.182.*1 could not be read/);
});

test('a production dry run has no write method or keys and refuses an unprovable return', async () => {
  const digest = 'a'.repeat(64);
  const previous = 'b'.repeat(64);
  const requested = 'c'.repeat(64);
  const bundle = Buffer.from('{}');
  const receipt = Buffer.from(JSON.stringify({ ok: true, digest, since: '2026-12-27T00:00:00.000Z' }));
  const objects = new Map([
    ['stp-games/release.txt', Buffer.from(`${digest}\n${previous}\n`)],
    [`stp-games/releases/${digest}/bundle.json`, bundle],
    [`stp-games/releases/${previous}/bundle.json`, bundle],
    [`stp-games/releases/${digest}/receipt.json`, receipt],
  ]);
  const bucket = publication.publicBucket('https://bucket.example.com/', async (url) =>
    new Response(objects.get(new URL(url).pathname.slice(1)) ?? null,
      { status: objects.has(new URL(url).pathname.slice(1)) ? 200 : 404 }));
  assert.equal(bucket.put, undefined);
  assert.equal(await bucket.get('stp-games/missing'), null);
  await assert.rejects(publication.checkProductionPointer(bucket, 'stp-games',
    { direction: 'return', candidate: { digest: requested }, previous: { digest } }), /previously served release/);
  await assert.rejects(publication.checkProductionPointer(bucket, 'stp-games',
    { direction: 'return', candidate: { digest: previous }, previous: { digest } }, Date.parse('2026-12-28T00:00:00Z')),
  /24.hour/);
  await publication.checkProductionPointer(bucket, 'stp-games',
    { direction: 'return', candidate: { digest: previous }, previous: { digest } }, Date.parse('2026-12-27T23:59:59Z'));
  objects.delete(`stp-games/releases/${digest}/receipt.json`);
  await publication.checkProductionPointer(bucket, 'stp-games',
    { direction: 'return', candidate: { digest: previous }, previous: { digest } });
});

test('anonymous bucket 403 defers the order decision in dry runs only', async () => {
  const current = 'a'.repeat(64);
  const former = 'b'.repeat(64);
  const bucket = publication.publicBucket('https://bucket.example.com/', async (url) =>
    url.pathname.endsWith('/release.txt') ? new Response(`${current}\n${former}\n`) : new Response(null, { status: 403 }));
  const plan = { direction: 'return', candidate: { digest: former }, previous: { digest: current } };
  const messages = [];
  await publication.checkProductionPointer(bucket, 'stp-games', plan, Date.now(), (message) => messages.push(message));
  assert.match(messages.join('\n'), /receipt\.json.*403.*unknown/i);
  await assert.rejects(publication.checkProductionPointer(bucket, 'stp-games', plan), /403/);

  const unreadable = publication.publicBucket('https://bucket.example.com/', async () => new Response(null, { status: 403 }));
  await publication.checkProductionPointer(unreadable, 'stp-games', { ...plan, direction: 'update' },
    Date.now(), (message) => messages.push(message));
  assert.match(messages.at(-1), /release\.txt.*403.*unknown/i);
});

for (const [name, version, digest, direction] of [
  ['retry the pending release', '0.2.183', 'a', 'update'],
  ['deploy a newer release', '0.2.184', 'c', 'update'],
  ['republish the version still served', '0.2.182', 'b', 'same'],
]) {
  test(`a half-finished publication can ${name}`, async () => {
    const live = 'b'.repeat(64);
    const bucket = { get: async () => Buffer.from(`${'a'.repeat(64)}\n${live}\n`) };
    await publication.checkProductionPointer(bucket, 'stp-games', {
      candidate: { version, digest: digest.repeat(64) }, previous: { version: '0.2.182', digest: live }, direction,
    });
  });
}

test('provenance binds the file to the matching release ref, run, source commit and hosted runner', () => {
  const path = '.github/workflows/release.yml';
  const ref = 'refs/tags/v0.2.176';
  const file = 'stp-games-0.2.176.tar.gz';
  const digest = 'a'.repeat(64);
  const commit = 'b'.repeat(40);
  const origin = (address) => `https://github.com/${address}`;
  const identity = (address) => `${origin(address)}/${path}@${ref}`;
  const invocation = (address) => `${origin(address)}/actions/runs/12/attempts/2`;
  const source = (address) => ({ uri: `git+${origin(address)}@${ref}`, digest: { gitCommit: commit } });
  const statement = (address) => ({
    subject: [{ name: file, digest: { sha256: digest } }],
    predicateType: 'https://slsa.dev/provenance/v1',
    predicate: {
      buildDefinition: {
        buildType: 'https://actions.github.io/buildtypes/workflow/v1',
        externalParameters: { workflow: { repository: origin(address), path, ref } },
        internalParameters: { github: { repository_id: '1507756052', runner_environment: 'github-hosted' } },
        resolvedDependencies: [source(address)],
      },
      runDetails: { builder: { id: identity(address) }, metadata: { invocationId: invocation(address) } },
    },
  });
  const bundle = (value) => ({ dsseEnvelope: { payload: Buffer.from(JSON.stringify(value)).toString('base64') } });
  const verify = (value) => releaseProvenance(bundle(value), file, digest, '0.2.176', commit);
  for (const name of repositories) {
    const valid = statement(name);
    assert.deepEqual(verify(valid), { identity: identity(name), id: '12', attempt: '2' });
    assert.equal(releaseProvenance(bundle(valid), file, digest, '0.2.175', commit), null);
    assert.equal(releaseProvenance(bundle(valid), file, digest, '0.2.176', 'c'.repeat(40)), null);
    assert.equal(releaseProvenance(bundle(valid), file, 'c'.repeat(64), '0.2.176', commit), null);
  }
  for (const name of refusedAddresses) assert.equal(verify(statement(name)), null);
  for (const change of [
    ({ buildDefinition }) => { buildDefinition.externalParameters.workflow.repository = origin(newAddress); },
    ({ buildDefinition }) => { buildDefinition.externalParameters.workflow.path = '.github/workflows/other.yml'; },
    ({ buildDefinition }) => { buildDefinition.internalParameters.github.runner_environment = 'self-hosted'; },
    ({ buildDefinition }) => { buildDefinition.internalParameters.github.repository_id = '1507756053'; },
    ({ buildDefinition }) => { delete buildDefinition.internalParameters.github.repository_id; },
    ({ buildDefinition }) => { buildDefinition.resolvedDependencies = [source(newAddress)]; },
    ({ runDetails }) => { runDetails.builder.id = identity(newAddress); },
    ({ runDetails }) => { runDetails.metadata.invocationId = invocation(newAddress); },
  ]) {
    const mixed = statement(oldAddress);
    change(mixed.predicate);
    assert.equal(verify(mixed), null);
  }
});

test('the publisher can return only under its own previous-release and signing-time rules', async () => {
  const { isReturn, mustFollow } = await import('./publisher/release-check/check.mjs');
  const online = { digest: 'online', time: 5_000, until: 10_000 };
  const former = { digest: 'former', time: 4_000 };
  assert.equal(isReturn('former', online, former, 0, 9_999), true);
  assert.equal(isReturn('former', online, former, 0, 10_000), false);
  assert.equal(isReturn('another', online, former, 0, 9_999), false);
  assert.equal(isReturn('former', online, former, 4_000, 9_999), false);
  assert.throws(() => mustFollow('0.2.173', former.time, '0.2.176', online.time), /not newer/);
  assert.doesNotThrow(() => mustFollow('0.2.173', 6_000, '0.2.176', online.time));
});

async function publisherFixture(t, fileCount = 1) {
  const publisher = await releases.loadPublisher();
  const sites = releases.loadPublisherSites(publisher);
  const site = registeredSite(sites, 'games-production');
  const directory = mkdtempSync(join(tmpdir(), 'deploy-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const cosignBin = join(directory, 'fake-cosign');
  writeFileSync(cosignBin, '#!/bin/sh\ncase "$1" in\n  version) echo v3.1.4 ;;\n  verify-blob-attestation) exit 0 ;;\n  *) exit 1 ;;\nesac\n', { mode: 0o700 });

  const version = '0.2.176';
  const archiveName = `stp-games-${version}.tar.gz`;
  const manifestName = `stp-games-${version}.manifest.json`;
  const index = 'candidate home page';
  const bodies = new Map([['index.html', index]]);
  for (let i = 1; i < fileCount; i++) bodies.set(`file-${i}.txt`, `body ${i}`);
  for (const [path, body] of bodies) writeFileSync(join(directory, path), body);
  const archive = execFileSync('tar', ['--format=ustar', '-czf', '-', '-C', directory, ...bodies.keys()]);
  const files = [...bodies].map(([path, body]) => ({ ...fileEntry(path, body), cache: 'no-cache' }));
  const manifest = Buffer.from(JSON.stringify({ version, commit: 'a'.repeat(40), files }));
  const digest = sha256(archive);
  const manifestDigest = sha256(manifest);
  const subject = (name, sha256) => ({ name, digest: { sha256 } });
  const bundle = (signed, subjects) => ({
    verificationMaterial: { tlogEntries: [{ integratedTime: Date.parse(signed) / 1000 }] },
    dsseEnvelope: { payload: Buffer.from(JSON.stringify({ predicateType: publisher.SLSA_PREDICATE_TYPE, subject: subjects })).toString('base64') },
  });
  const attestation = bundle('2026-12-25T00:00:00Z', [subject(archiveName, digest), subject(manifestName, manifestDigest)]);
  const tag = `v${version}`;
  const api = 'https://api.github.com';
  const release = { tag_name: tag, assets: [
    { name: archiveName, digest: `sha256:${digest}`, url: `${api}/archive` },
    { name: manifestName, url: `${api}/manifest` },
  ] };
  const responses = new Map([
    [`/repos/${site.repository}/releases/tags/${tag}`, () => Response.json(release)],
    ['/archive', () => new Response(archive)],
    ['/manifest', () => new Response(manifest)],
    ...[digest, manifestDigest].map((hash) => [`/repos/${site.repository}/attestations/sha256:${hash}`,
      () => Response.json({ attestations: [{ bundle: attestation }] })]),
  ]);
  const pointer = `${site.folder}/release.txt`;
  const lock = `${site.folder}/publish.lock.json`;
  const storage = new Map();
  const writes = [];
  const s3 = {
    get: async (key) => storage.get(key) ?? null,
    list: async (prefix) => [...storage.keys()].filter((key) => key.startsWith(prefix)),
    put: async (key, bytes) => { writes.push(key); storage.set(key, bytes); },
  };
  const publicReads = [];
  const fetchFn = async (url) => {
    const { origin, pathname } = new URL(url);
    if (origin === api && responses.has(pathname)) return responses.get(pathname)();
    assert.equal(new URL(url).hostname, site.host);
    publicReads.push(pathname);
    if (bodies.has(pathname.slice(1))) return new Response(bodies.get(pathname.slice(1)));
    return new Response(null, { status: 404 });
  };
  const options = { app: site.app, sites: [site], digest, expectedManifestDigest: manifestDigest, releaseTag: tag,
    env: {}, cosignBin, fetchFn, s3, keepLockOnFailure: true,
    now: () => new Date('2026-12-28T00:00:00Z') };
  return { publish: (overrides) => publisher.publishApp({ ...options, ...overrides }),
    site, digest, bundle, pointer, lock, storage, writes, s3, index, fetchFn, publicReads,
    archiveName, manifestName, version, files, bodies };
}

test('release object replays check lock ownership and expiry after waiting', async (t) => {
  const { publish, site, digest, pointer, lock, storage, s3, writes, archiveName, manifestName } = await publisherFixture(t);
  const prefix = `${site.folder}/releases/${digest}/`;
  for (const name of [archiveName, manifestName, 'bundle.json', 'manifest.bundle.json']) {
    for (const expired of [false, true]) {
      storage.clear();
      writes.length = 0;
      let time = Date.parse('2026-12-28T00:00:00Z');
      let attempts = 0;
      await assert.rejects(publish({
        now: () => new Date(time),
        s3: { ...s3, put: async (key, bytes) => {
          if (key === prefix + name && ++attempts === 1) throw new TypeError('fetch failed');
          await s3.put(key, bytes);
        } },
        wait: async (ms) => {
          assert.equal(ms, 500);
          if (expired) time += 600_000;
          else storage.set(lock, Buffer.from('{"token":"competitor"}'));
        },
      }), expired ? /publication lock expired after a retry/ : /concurrent publication detected after a retry/);
      assert.equal(attempts, 1, name);
      assert.equal(storage.has(prefix + name), false, name);
      assert.equal(storage.has(pointer), false);
      assert.ok(writes.every((key) => key === lock || key.startsWith(prefix)));
    }
  }
});

test('a lock token with an unusable expiry blocks publication and identifies the record', async (t) => {
  const { publish, lock, storage, writes } = await publisherFixture(t);
  for (const expiresAt of [undefined, 'unreadable', null, 0, ['2020-01-01']]) {
    const record = Buffer.from(JSON.stringify({ token: 'holder', expiresAt }));
    storage.set(lock, record);
    await assert.rejects(publish(), (error) => {
      assert.match(error.message, /another publication holds the lock.*inspect expiresAt.*confirm the holder/);
      assert.ok(error.message.includes(lock));
      return true;
    });
    assert.deepEqual(writes, []);
    assert.equal(storage.get(lock), record);
  }
});

function fakePublicationClock(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-12-28T00:00:00Z') });
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    const timer = new AbortController();
    setTimeout(() => timer.abort(new DOMException('Timed out', 'TimeoutError')), ms);
    return timer.signal;
  });
  const wait = (ms, _value, { signal } = {}) => new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });
  const advance = async (ms) => {
    for (let remaining = ms; remaining > 0; remaining -= 500) {
      await new Promise((resolve) => setImmediate(resolve));
      t.mock.timers.tick(Math.min(remaining, 500));
    }
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { wait, advance, now: () => new Date() };
}

test('a 60-second cut after the pointer switch recovers with and without a status endpoint', async (t) => {
  const { publish, digest, pointer, lock, storage, files, index, version, fetchFn, s3 } = await publisherFixture(t);
  const clock = fakePublicationClock(t);
  for (const statusPresent of [true, false]) {
    const former = 'b'.repeat(64);
    storage.clear();
    storage.set(pointer, Buffer.from(`${former}\n`));
    const started = Date.now();
    let statusReads = 0, homeReads = 0, fileReads = 0, ciReads = 0, droppedLockReads = 0;
    const read = async (_base, path) => {
      if (path === '.release.json') {
        statusReads++;
        if (statusPresent) return Buffer.from(JSON.stringify({ version, digest, former }));
        throw new releases.PublicHttpError('/.release.json', 404);
      }
      assert.equal(path, '');
      assert.equal(storage.get(pointer).toString(), `${digest}\n${former}\n`);
      homeReads++;
      if (Date.now() - started < 60_000) throw new TypeError('fetch failed');
      return Buffer.from(Date.now() - started < 62_000 ? 'former home page' : index);
    };
    const result = publish({
      ...clock,
      s3: { ...s3, get: (key, options) => {
        const elapsed = Date.now() - started;
        if (key === lock && elapsed > 62_000 && elapsed < 122_000) {
          droppedLockReads++;
          throw new TypeError('fetch failed');
        }
        return s3.get(key, options);
      } },
      waitForActivation: (phase) => publication.waitForActivation(productionUrl, { files }, sha256('former home page'), { ...phase, read }),
      fetchFn: (url, init) => {
        if (new URL(url).hostname === new URL(productionUrl).hostname && new URL(url).pathname === '/index.html') {
          fileReads++;
          if (Date.now() - started < 122_000) return new Response(null, { status: 503 });
        }
        return fetchFn(url, init);
      },
      readBack: (_signal, phase) => publication.verifyLive(productionUrl, { files, version }, {
        ...phase, read: async () => {
          ciReads++;
          if (Date.now() - started < 182_000) throw new TypeError('fetch failed');
          return Buffer.from(index);
        },
      }),
    });
    const success = result.then((receipt) => {
      assert.equal(Date.now() - started, 182_000);
      return receipt.ok;
    });
    await clock.advance(182_000);
    assert.equal(await success, true);
    assert.equal(statusReads, 0);
    assert.ok(homeReads > 2);
    assert.equal(fileReads, 2);
    assert.ok(droppedLockReads > 2);
    assert.equal(ciReads, 61);
  }
});

test('a 1,150-file read-back shares one deadline and bounds failure handling and lock cleanup', async (t) => {
  const { publish, version, files, fetchFn, s3, lock, pointer, storage } = await publisherFixture(t, 1150);
  const clock = fakePublicationClock(t);
  const started = Date.now();
  const last = files.at(-1).path;
  const seen = new Set();
  let inFlight = 0, parallel = 0, diagnosticAt, receiptAt, stoppedAt, hangingLockAt;
  const hang = (signal) => new Promise((_, reject) => {
    signal.throwIfAborted();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  const result = publish({
    ...clock,
    keepLockOnFailure: false,
    waitForActivation: (phase) => publication.waitForActivation(productionUrl, { files }, sha256('former'), {
      ...phase, read: async () => Buffer.from(Date.now() - started < 180_000 ? 'former' : 'candidate home page'),
    }),
    fetchFn: async (url, init) => {
      const { pathname } = new URL(url);
      if (pathname === '/.release.json') {
        diagnosticAt = Date.now() - started;
        return new Response(JSON.stringify({ version, former: 'b'.repeat(64) }));
      }
      if (!files.some(({ path }) => pathname === '/' + path)) return fetchFn(url, init);
      assert.ok(storage.has(pointer));
      seen.add(pathname);
      parallel = Math.max(parallel, ++inFlight);
      await Promise.resolve();
      inFlight--;
      if (pathname === '/' + last) return new Response('former bytes');
      return fetchFn(url, init);
    },
    s3: {
      ...s3,
      get: (key, { signal }) => {
        if (key === lock && receiptAt !== undefined) {
          hangingLockAt ??= Date.now() - started;
          return hang(signal);
        }
        return s3.get(key);
      },
      put: (key, bytes, { signal }) => {
        if (key.endsWith('/receipt.json')) {
          receiptAt = Date.now() - started;
          return hang(signal);
        }
        return s3.put(key, bytes);
      },
    },
    readBack: () => assert.fail('CI must follow successful built-in read-back'),
  });
  const failed = assert.rejects(result, new RegExp(`read-back mismatch for ${last}.*deadline reached.*the site says:`))
    .then(() => { stoppedAt = Date.now() - started; });
  await clock.advance(450_000);
  await failed;
  assert.equal(seen.size, 1150);
  assert.equal(parallel, 8);
  assert.equal(diagnosticAt, 420_000);
  assert.equal(receiptAt, 420_000);
  assert.equal(hangingLockAt, 440_500);
  assert.equal(stoppedAt, 450_000);
  assert.equal(Date.parse(JSON.parse(storage.get(lock)).expiresAt) - started - stoppedAt, 150_000);
});

test('time spent uploading under the lock reduces the shared deadline and preserves its margin', async (t) => {
  const { publish, s3, lock, pointer, fetchFn, storage } = await publisherFixture(t, 16);
  const clock = fakePublicationClock(t);
  const start = Date.now();
  let switchedAt, stoppedAt;
  const result = publish({
    ...clock,
    s3: {
      ...s3,
      put: async (key, bytes, { signal }) => {
        if (key.includes('/live/')) await clock.wait(15_000, undefined, { signal });
        if (key.endsWith('/receipt.json')) await clock.wait(31_000, undefined, { signal });
        if (key === pointer) switchedAt = Date.now() - start;
        await s3.put(key, bytes);
      },
    },
    fetchFn: (url, init) => new URL(url).pathname === '/index.html' ? new Response('stale') : fetchFn(url, init),
  });
  const failed = assert.rejects(result, /read-back mismatch for index.html.*deadline reached/)
    .then(() => { stoppedAt = Date.now() - start; });
  await clock.advance(570_000);
  await failed;
  assert.equal(switchedAt, 240_000);
  assert.equal(stoppedAt, 570_000);
  assert.equal(Date.parse(JSON.parse(storage.get(lock)).expiresAt) - start - stoppedAt, 30_000);
});

test('unavailable receipt history does not stop a new publication', async (t) => {
  const { publish, s3 } = await publisherFixture(t);
  let attempts = 0;
  const receipt = await publish({
    wait: async () => {},
    s3: { ...s3, list: async () => {
      attempts++;
      throw new releases.PublicHttpError('releases/', 503);
    } },
  });
  assert.equal(attempts, 3);
  assert.equal(receipt.previousDigest, null);
  assert.equal(receipt.ok, true);
});

test('lock loss during a public retry aborts a sibling request and skips the receipt', async (t) => {
  const { publish, lock, storage, writes, fetchFn } = await publisherFixture(t, 2);
  let aborted = false;
  await assert.rejects(publish({
    fetchFn: (url, init) => {
      const { pathname } = new URL(url);
      if (pathname === '/index.html') return new Response('old');
      if (pathname === '/file-1.txt') return new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => {
          aborted = true;
          reject(init.signal.reason);
        }, { once: true });
      });
      return fetchFn(url, init);
    },
    wait: async () => { storage.set(lock, Buffer.from('{"token":"competitor"}')); },
  }), /concurrent publication detected during public read-back/);
  assert.equal(aborted, true);
  assert.ok(!writes.some((key) => key.endsWith('/receipt.json')));
});

test('the served digest cannot authorize an expired return', async (t) => {
  const { publish, site, digest, bundle, pointer, storage, writes } = await publisherFixture(t);
  const pending = 'b'.repeat(64);
  storage.set(pointer, Buffer.from(`${pending}\n${digest}\n`));
  const pendingRelease = `${site.folder}/releases/${pending}`;
  storage.set(`${pendingRelease}/bundle.json`, Buffer.from(JSON.stringify(
    bundle('2026-12-26T00:00:00Z', [{ name: 'stp-games-0.2.179.tar.gz', digest: { sha256: pending } }]))));
  storage.set(`${pendingRelease}/receipt.json`, Buffer.from(JSON.stringify({ since: '2026-12-26T12:00:00Z' })));
  storage.set(`${site.folder}/releases/${digest}/bundle.json`, Buffer.from(JSON.stringify(
    bundle('2026-12-25T00:00:00Z', [{ name: 'stp-games-0.2.176.tar.gz', digest: { sha256: digest } }]))));
  await assert.rejects(publish({ servedDigest: digest }), /not newer/);
  await assert.rejects(publish({ servedDigest: 'c'.repeat(64) }), /checked baseline missing/);
  assert.deepEqual(writes, []);
});

test('a changed public file fails built-in read-back before the CI callback', async (t) => {
  const { publish, site, digest, pointer, storage, writes, fetchFn, publicReads } = await publisherFixture(t);
  const former = 'b'.repeat(64);
  storage.set(pointer, Buffer.from(`${digest}\n${former}\n`));
  const receiptKey = `${site.folder}/releases/${digest}/receipt.json`;
  await assert.rejects(publish({
    servedDigest: former, readBackTimeoutMs: 50, readBackRetryMs: 10,
    fetchFn: (url, init) => new URL(url).pathname === '/index.html' ? new Response('altered') : fetchFn(url, init),
    beforeWrite: () => assert.deepEqual(writes, []),
    readBack: () => assert.fail('CI reading must follow successful built-in reading'),
  }), /read-back mismatch for index\.html.*deadline reached/);
  assert.equal(JSON.parse(storage.get(receiptKey)).ok, false);
  assert.deepEqual(publicReads.splice(0), ['/.release.json']);
  const later = () => new Date('2026-12-28T00:11:00Z');
  const receipt = await publish({ servedDigest: digest, now: later,
    readBack: () => assert.deepEqual(publicReads, ['/index.html']) });
  assert.equal(receipt.ok, true);
  assert.equal(storage.get(pointer).toString(), `${digest}\n${former}\n`);
});

test('a pointer changed during publication blocks the pointer switch', async (t) => {
  const { publish, site, pointer, storage, writes, s3 } = await publisherFixture(t);
  const moved = Buffer.from(`${'b'.repeat(64)}\n`);
  await assert.rejects(publish({ beforeWrite: () => storage.set(pointer, moved) }), /release pointer changed during publication/);
  assert.deepEqual(writes, []);
  storage.delete(pointer);
  await assert.rejects(publish({
    beforeWrite: () => assert.deepEqual(writes, []),
    s3: { ...s3, put: async (key, bytes) => {
      await s3.put(key, bytes);
      if (key === `${site.folder}/live/index.html`) storage.set(pointer, moved);
    } },
  }), /release pointer changed during publication/);
  assert.ok(writes.includes(`${site.folder}/live/index.html`));
  assert.ok(!writes.includes(pointer));
  assert.equal(storage.get(pointer), moved);
});

test('a lock expiring during CI read-back blocks the success receipt', async (t) => {
  const { publish, lock, storage, writes, publicReads } = await publisherFixture(t);
  let now = new Date('2026-12-28T00:00:00Z');
  await assert.rejects(publish({ now: () => now, readBack: () => {
    assert.deepEqual(publicReads, ['/index.html']);
    now = new Date('2026-12-28T00:10:00Z');
  } }), /publication lock expired after CI read-back/);
  assert.ok(JSON.parse(storage.get(lock)).token);
  assert.ok(!writes.some((key) => key.endsWith('/receipt.json')));
});

test('the proofs of a release signed before the repository moved are read from the former owner', async (t) => {
  const [former, current] = ['https://github.com/former/stp-games/.github/workflows/release.yml@refs/heads/main',
    'https://github.com/stp-platform/stp-games/.github/workflows/release.yml@refs/heads/main'];
  const original = process.env.GITHUB_REPOSITORY;
  t.after(() => { if (original === undefined) delete process.env.GITHUB_REPOSITORY; else process.env.GITHUB_REPOSITORY = original; });
  process.env.GITHUB_REPOSITORY = 'stp-platform/stp-games';
  const asked = [];
  const answers = new Map([['/users/former/attestations/sha256:aa', () => Response.json({ attestations: ['old'] })]]);
  t.mock.method(globalThis, 'fetch', async (url) => {
    const { pathname } = new URL(url);
    asked.push(pathname);
    return answers.get(pathname)?.() ?? new Response(null, { status: pathname.includes('sha256:cc') ? 500 : 404 });
  });
  assert.deepEqual(await releases.attestationsOf('aa', [former, current]), ['old']);
  assert.equal(asked.length, 2);
  await assert.rejects(releases.attestationsOf('bb', [former, current]), /attestations\/sha256:bb returned HTTP 404/);
  asked.length = 0;
  await assert.rejects(releases.attestationsOf('cc', [former, current]), /HTTP 500/);
  assert.equal(asked.length, 1);
});
