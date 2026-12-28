import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  buildCommit, deploymentDirection, loadPolicy, productionUrl, publicationSite, requireAgreement, selectVersions,
} from './decision.mjs';
import { releaseProvenance, sha256, toolsDir } from './releases.mjs';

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

test('preproduction fails closed without its own host and folder', () => {
  const prod = { app: 'stp-games', host: new URL(productionUrl).hostname, folder: 'stp-games' };
  const preprod = (url, folder) => publicationSite('games-preprod', url, folder, prod, 'workflow');
  assert.throws(() => preprod('', ''), /Configure SPA_SITE_URL and SPA_SITE_FOLDER.*games-preprod/);
  assert.throws(() => preprod(productionUrl, 'preprod'), /own host and folder/);
  assert.throws(() => preprod('https://preprod.example.com/', prod.folder), /own host and folder/);
  assert.throws(() => preprod('https://preprod.example.com/path', 'preprod'), /HTTPS origin/);
  assert.equal(preprod('https://preprod.example.com/', 'preprod').app, 'stp-games-preprod');
  assert.throws(() => publicationSite('games-production', 'https://preprod.example.com/', 'preprod', prod), /pinned production/);
});

test('provenance binds the file to the matching release ref, run, source commit and hosted runner', () => {
  const repository = 'https://github.com/rhanka/stp-games';
  const path = '.github/workflows/release.yml';
  const ref = 'refs/tags/v0.2.176';
  const file = 'stp-games-0.2.176.tar.gz';
  const digest = 'a'.repeat(64);
  const commit = 'b'.repeat(40);
  const identity = `${repository}/${path}@${ref}`;
  const build = {
    buildType: 'https://actions.github.io/buildtypes/workflow/v1',
    externalParameters: { workflow: { repository, path, ref } },
    internalParameters: { github: { runner_environment: 'github-hosted' } },
    resolvedDependencies: [{ uri: `git+${repository}@${ref}`, digest: { gitCommit: commit } }],
  };
  const bundle = () => ({ dsseEnvelope: { payload: Buffer.from(JSON.stringify({
    subject: [{ name: file, digest: { sha256: digest } }],
    predicateType: 'https://slsa.dev/provenance/v1',
    predicate: { buildDefinition: build, runDetails: { builder: { id: identity },
      metadata: { invocationId: `${repository}/actions/runs/12/attempts/2` } } },
  })).toString('base64') } });
  assert.deepEqual(releaseProvenance(bundle(), file, digest, '0.2.176', commit), { identity, id: '12', attempt: '2' });
  assert.equal(releaseProvenance(bundle(), file, digest, '0.2.175', commit), null);
  assert.equal(releaseProvenance(bundle(), file, digest, '0.2.176', 'c'.repeat(40)), null);
  build.internalParameters.github.runner_environment = 'self-hosted';
  assert.equal(releaseProvenance(bundle(), file, digest, '0.2.176', commit), null);
});

test('the pinned publisher can return only under its own previous-release and signing-time rules', async () => {
  const path = join(toolsDir(), 'publisher/release-check/check.mjs');
  assert.equal(sha256(readFileSync(path)), '7986c3104b5ff0cdd896eba98cf0b4963bbc11e9345900e585e1af70d422f73d');
  const { isReturn, mustFollow } = await import(pathToFileURL(path));
  const online = { digest: 'online', time: 5_000, until: 10_000 };
  const former = { digest: 'former', time: 4_000 };
  assert.equal(isReturn('former', online, former, 0, 9_999), true);
  assert.equal(isReturn('former', online, former, 0, 10_000), false);
  assert.equal(isReturn('another', online, former, 0, 9_999), false);
  assert.equal(isReturn('former', online, former, 4_000, 9_999), false);
  assert.throws(() => mustFollow('0.2.173', former.time, '0.2.176', online.time), /not newer/);
  assert.doesNotThrow(() => mustFollow('0.2.173', 6_000, '0.2.176', online.time));
});
