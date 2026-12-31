import { currentRepository } from './publisher/scripts/repository.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkConditions } from './check.mjs';
import { buildCommit, deploymentDirection, productionUrl } from './decision.mjs';
import { checkProductionPointer, publicBucket } from './publish.mjs';
import { cosignBin, publicFile, readJson, sha256 } from './releases.mjs';
import { readSigned } from './publisher/release-check/check.mjs';
import { loadSites, parseTarGzip, publishApp } from './publisher/scripts/publish.mjs';
import { policy, world } from './publisher/tests/fake-signing.mjs';

// Published release pairs live in version-named directories. Attestations are
// public API responses saved as github-<version>-<tar.gz|manifest.json>.json.
// Point DEPLOY_TOOLS at pinned cosign for those pairs. Only the unsigned local
// queue build uses the test cosign command and an ephemeral signer.
const [published, attestations, queue, queueCosign] = process.argv.slice(2);
if (process.env.GITHUB_ACTIONS || !queueCosign)
  throw new Error('Local use: node scripts/deploy/prove-publisher.mjs <published versions> <attestations> <queue release> <test cosign>');

const site = loadSites(new URL('./publisher/sites.json', import.meta.url)).find(({ app }) => app === 'stp-games');
const api = 'https://api.github.com';
const repository = currentRepository();
const repo = `${api}/repos/${repository}`;
const pointer = `${site.folder}/release.txt`;
const objects = new Map();
const fakeBucket = {
  get: async (key) => objects.get(key) ?? null,
  list: async (prefix) => [...objects.keys()].filter((key) => key.startsWith(prefix)),
  put: async (key, bytes) => {
    assert.ok(key.startsWith(site.folder + '/'));
    objects.set(key, bytes);
  },
};

function fixture(version, directory, signing) {
  const stem = `stp-games-${version}`;
  const names = [`${stem}.tar.gz`, `${stem}.manifest.json`];
  const bytes = names.map((name) => readFileSync(join(directory, name)));
  const [digest, manifestDigest] = bytes.map(sha256);
  const manifest = JSON.parse(bytes[1]);
  const tag = `v${version}`;
  const assets = names.map((name, i) => ({
    name, digest: `sha256:${sha256(bytes[i])}`, url: `${repo}/releases/assets/${i}`,
  }));
  const bundles = signing ? [signing, signing] : ['tar.gz', 'manifest.json'].map((suffix) =>
    readJson(join(attestations, `github-${version}-${suffix}.json`)));
  const responses = new Map([
    [`${repo}/releases/tags/${tag}`, () => Response.json({ tag_name: tag, assets })],
    ...assets.flatMap((asset, i) => [
      [asset.url, () => new Response(bytes[i])],
      [`${repo}/attestations/${asset.digest}`, () => Response.json(bundles[i])],
    ]),
  ]);
  return {
    version, digest, manifestDigest, commit: manifest.commit, manifest,
    options: {
      app: site.app, sites: [site], digest, releaseTag: tag, expectedManifestDigest: manifestDigest,
      env: { GITHUB_REPOSITORY: repository }, cosignBin: signing ? queueCosign : cosignBin(),
      fetchFn: async (url) => {
        if (responses.has(url)) return responses.get(url)();
        const where = new URL(url);
        assert.equal(where.origin + '/', productionUrl);
        const path = decodeURIComponent(where.pathname.slice(1)) || 'index.html';
        const body = objects.get(`${site.folder}/live/${path}`);
        return body ? new Response(body) : new Response(null, { status: 404 });
      },
    },
  };
}

const older = fixture('0.2.173', join(published, '0.2.173'));
const current = fixture('0.2.176', join(published, '0.2.176'));
const next = fixture('0.2.179', join(published, '0.2.179'));
const queueNames = ['stp-games-0.2.180.tar.gz', 'stp-games-0.2.180.manifest.json'];
const queueBytes = queueNames.map((name) => readFileSync(join(queue, name)));
const signer = world();
const now = new Date();
const bundle = signer.signs(Object.fromEntries(queueNames.map((name, i) => [name, queueBytes[i]])), Math.floor(+now / 1000));
assert.deepEqual(readSigned(bundle, { ...policy, ...signer }).names,
  new Map(queueNames.map((name, i) => [sha256(queueBytes[i]), name])));
const local = fixture('0.2.180', queue, { attestations: [{ bundle }] });
const files = parseTarGzip(queueBytes[0], site);
assert.equal(files.filter(({ contentType }) => contentType === 'audio/flac').length, 73);
assert.ok(local.commit.startsWith(buildCommit(files.find(({ path }) => path === 'index.html').bytes.toString())));

for (const release of [current, next, local]) {
  let firstWrite;
  const guard = { ...fakeBucket, put: async (path) => {
    firstWrite ??= path;
    throw new Error('Reached the first write without touching storage');
  } };
  const dry = await publishApp({ ...release.options, s3: guard, dryRun: true, now: () => now });
  assert.ok(dry.ok && dry.dryRun);
  assert.equal(firstWrite, undefined);
  await assert.rejects(publishApp({ ...release.options, s3: guard, now: () => now }),
    { message: `S3 PUT ${site.folder}/publish.lock.json: request failed` });
  assert.equal(firstWrite, `${site.folder}/publish.lock.json`);
  assert.equal(objects.size, 0);
  console.log(`v${release.version} accepted through the first write (${dry.files.length} files)`);
}

let served;
for (const target of [current, next, current, local, current]) {
  const previous = served;
  const direction = previous && deploymentDirection(target.version, previous.version);
  const result = await publishApp({
    ...target.options, s3: fakeBucket, servedDigest: previous?.digest, now: () => now, keepLockOnFailure: true,
    beforeWrite: async () => {
      if (!previous) return;
      const home = await target.options.fetchFn(productionUrl);
      assert.equal(sha256(Buffer.from(await home.arrayBuffer())), previous.manifest.files.find(({ path }) => path === 'index.html').sha256);
      await checkProductionPointer(fakeBucket, site.folder, { candidate: target, previous, direction }, +now);
    },
  });
  assert.ok(result.ok);
  assert.equal(result.results.length, target.manifest.files.length);
  assert.equal(objects.get(pointer).toString(), `${target.digest}\n${previous ? previous.digest + '\n' : ''}`);
  served = target;
  console.log(`Fake storage ${direction ?? 'first publication'} to v${target.version} verified`);
}

const live = await publicFile(productionUrl, '');
assert.equal(sha256(live), current.manifest.files.find(({ path }) => path === 'index.html').sha256,
  'live home page no longer matches v0.2.176');
await assert.rejects(publicFile(productionUrl, '.release.json'), { status: 404 });
console.log('Live home page matches v0.2.176 and /.release.json returns 404');
const liveBucket = publicBucket('https://sentropic-apps-spa.s3.bhs.io.cloud.ovh.net');
for (const candidate of [current, next, older]) {
  const direction = deploymentDirection(candidate.version, current.version);
  const unknown = new Set();
  const plan = { candidate, previous: current, direction };
  await checkProductionPointer(liveBucket, site.folder, plan, +now, (message) => unknown.add(message));
  const report = await publishApp({
    ...candidate.options, dryRun: true, s3: liveBucket, servedDigest: current.digest, now: () => now,
    onUnknownRead: (error) => unknown.add(error.message),
  });
  assert.ok(report.dryRun && report.ok);
  console.log(`Live read-only v${candidate.version} ${direction} passed readable checks (${unknown.size} unknown reads)`);
  if (direction === 'return') {
    assert.throws(() => checkConditions(published, plan), /agreement/i);
    console.log('Live return fails the saved-data agreement check');
  }
}
