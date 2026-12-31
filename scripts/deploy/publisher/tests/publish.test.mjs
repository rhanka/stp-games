import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { CONTENT_TYPES, loadSites, parseTarGzip, publishApp, retryRequest, validateSites } from '../scripts/publish.mjs';
import { repositories, releaseWorkflow, workflowIdentities } from '../scripts/repository.mjs';
import { look } from '../release-check/check.mjs';
import { policy, world } from './fake-signing.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SECRET = 'test-secret-value-do-not-print';
const sha = (b) => createHash('sha256').update(b).digest('hex');

function tar(entries) {
  const parts = [];
  for (const e of entries) {
    const body = Buffer.from(e.body ?? '');
    const h = Buffer.alloc(512, 0);
    h.write(e.name, 0, 100, 'utf8');
    h.write('0000644\0', 100, 8, 'utf8'); h.write('0001000\0', 108, 8, 'utf8'); h.write('0001000\0', 116, 8, 'utf8');
    h.write(body.length.toString(8).padStart(11, '0') + '\0', 124, 12, 'utf8');
    h.write('00000000000\0', 136, 12, 'utf8');
    h.write('        ', 148, 8, 'utf8');
    h.write(e.type ?? '0', 156, 1, 'utf8');
    if (e.linkname) h.write(e.linkname, 157, 100, 'utf8');
    h.write('ustar\0', 257, 6, 'utf8'); h.write('00', 263, 2, 'utf8');
    let sum = 0; for (const b of h) sum += b;
    h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'utf8');
    parts.push(h, body, Buffer.alloc((512 - (body.length % 512)) % 512, 0));
  }
  parts.push(Buffer.alloc(1024, 0));
  return gzipSync(Buffer.concat(parts));
}
const goodFiles = (over = {}) => [
  { name: 'index.html', body: over.index ?? '<html>v1</html>' },
  { name: 'sw.js', body: over.sw ?? 'sw-v1' },
  { name: 'manifest.webmanifest', body: '{}' },
  { name: 'icon-192.png', body: Buffer.from([137, 80, 78, 71]) },
  { name: 'assets/app-aaa.js', body: over.asset ?? 'asset-v1' },
];
const VERSION = '1.2.3';
const ARCHIVE_NAME = `stp-games-${VERSION}.tar.gz`;
const MANIFEST_NAME = `stp-games-${VERSION}.manifest.json`;
const COMMIT = '0123456789abcdef0123456789abcdef01234567';
function site(over = {}) {
  return { app: 'stp-games', folder: 'stp-games', host: 'games.sent-tech.ca', repository: 'rhanka/stp-games',
    workflowIdentity: 'https://github.com/rhanka/stp-games/.github/workflows/release.yml@refs/heads/main',
    oidcIssuer: 'https://token.actions.githubusercontent.com',
    archivePattern: '^stp-games-([0-9]+\\.[0-9]+\\.[0-9]+)\\.tar\\.gz$',
    readAccess: 'anonymous', writeAccess: 'public-read',
    maxArchiveBytes: 10 * 1024 * 1024, maxTotalBytes: 1024 * 1024, maxFiles: 100, ...over };
}
function manifestFor(entries, mutate) {
  const files = entries.filter((e) => !e.type || e.type === '0').map((e) => {
    const body = Buffer.isBuffer(e.body) ? e.body : Buffer.from(e.body ?? '');
    return { path: e.name, size: body.length, sha256: sha(e.body ?? ''), cache: e.name.startsWith('assets/') ? 'immutable' : 'no-cache' };
  }).sort((a, b) => a.path.localeCompare(b.path));
  const m = { version: VERSION, commit: COMMIT, files };
  if (mutate) mutate(m);
  return Buffer.from(JSON.stringify(m, null, 2) + '\n');
}
function setRelease(fx, entries, mutate, version = VERSION) {
  fx.state.archive = tar(entries); fx.state.digest = sha(fx.state.archive); fx.state.version = version;
  fx.state.manifestBytes = manifestFor(entries, (m) => { m.version = version; mutate?.(m); });
}
function bundleFor(subjectDigest, predicateType = 'https://slsa.dev/provenance/v1', integratedTime = '100', name = ARCHIVE_NAME) {
  const payload = Buffer.from(JSON.stringify({ _type: 'https://in-toto.io/Statement/v1',
    subject: [{ name, digest: { sha256: subjectDigest } }], predicateType, predicate: {} })).toString('base64');
  return { mediaType: 'application/vnd.dev.sigstore.bundle.v0.3+json', verificationMaterial: { tlogEntries: [{ integratedTime }] }, dsseEnvelope: { payload, payloadType: 'application/vnd.in-toto+json', signatures: [{ sig: 'Zm9v' }] } };
}

const REFUSED_TIME = '9999'; // the false cosign refuses a signature of that time
function fakeCosign(dir, { failVerify = false, identity = site().workflowIdentity } = {}) {
  const p = join(dir, 'cosign.cjs');
  writeFileSync(p, `#!/usr/bin/env node
const fs = require('fs');
const args = process.argv.slice(2);
if (process.env.FAKE_COSIGN_LOG) fs.appendFileSync(process.env.FAKE_COSIGN_LOG, JSON.stringify(args) + '\\n');
if (args[0] === 'version') { console.log('cosign v3.1.4'); process.exit(0); }
if (args[0] !== 'verify-blob-attestation') process.exit(9);
if (fs.readFileSync(args[args.indexOf('--bundle') + 1], 'utf8').includes('"${REFUSED_TIME}"')) process.exit(7);
if (${failVerify ? 'true' : 'false'}) console.error('fake cosign: signature refused (test)');
const expected = { '--type': 'slsaprovenance1', '--certificate-identity': '${identity}', '--certificate-oidc-issuer': 'https://token.actions.githubusercontent.com' };
for (const [flag, value] of Object.entries(expected))
  if (!args.includes(flag) || args[args.indexOf(flag) + 1] !== value) process.exit(8);
if (args.includes('--certificate-identity-regexp') || args.includes('--certificate-oidc-issuer-regexp')) process.exit(8);
process.exit(${failVerify ? '1' : '0'});
`);
  chmodSync(p, 0o755);
  return p;
}

async function fakeServers() {
  const objects = new Map(); const puts = [];
  const state = { archive: null, digest: null, version: VERSION, manifestBytes: null, releasesGone: false, releasesFail: false, failPut: null,
    corruptPublic: false, staleIndexReads: 0, lateAssetReads: 0, manifestMissing: false, duplicateAsset: false, predicateType: undefined, signedAt: ['100'], stealLockAt: null };
  const s3 = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const key = decodeURIComponent(u.pathname.replace(/^\/bucket\/?/, ''));
    const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
      const body = Buffer.concat(chunks);
      if (req.method === 'PUT') {
        if (state.rejectAcl && req.headers['x-amz-acl']) { res.writeHead(400); return res.end('ACL disabled'); }
        puts.push({ key, headers: { ...req.headers } });
        if (state.failPut && key.includes(state.failPut)) { res.writeHead(500); return res.end('boom'); }
        objects.set(key, { body, headers: { ...req.headers } });
        if (key === state.changePointerOnLock && JSON.parse(body).token)
          objects.set(key.replace('publish.lock.json', 'release.txt'), { body: Buffer.from('a'.repeat(64) + '\n'), headers: {} });
        if (state.stealLockAt && key.includes(state.stealLockAt)) {
          state.stealLockAt = null;
          objects.set('stp-games/publish.lock.json', { body: Buffer.from(JSON.stringify({ token: 'competitor', expiresAt: '2999-01-01T00:00:00.000Z' })), headers: {} });
        }
        res.writeHead(200); return res.end();
      }
      if (req.method === 'GET' && u.searchParams.has('prefix')) {
        const prefix = u.searchParams.get('prefix');
        const keys = [...objects.keys()].filter((k) => k.startsWith(prefix));
        res.writeHead(200, { 'content-type': 'application/xml' });
        return res.end(`<ListBucketResult>${keys.map((k) => `<Key>${k}</Key>`).join('')}<IsTruncated>false</IsTruncated></ListBucketResult>`);
      }
      if (req.method === 'GET' && !req.headers.authorization && state.corruptPublic && key.startsWith('stp-games/live/')) {
        res.writeHead(200); return res.end('tampered');
      }
      if (req.method === 'GET' && !req.headers.authorization && state.staleIndexReads > 0 && key === 'stp-games/live/index.html') {
        state.staleIndexReads -= 1;
        res.writeHead(200); return res.end('<html>stale</html>');
      }
      if (req.method === 'GET' && !req.headers.authorization && state.lateAssetReads > 0 && key.startsWith('stp-games/live/assets/')) {
        state.lateAssetReads -= 1;
        res.writeHead(404); return res.end('nf');
      }
      const obj = objects.get(key);
      if (!obj) { res.writeHead(404); return res.end('nf'); }
      res.writeHead(200, { 'content-type': obj.headers['content-type'] ?? 'application/octet-stream' }); res.end(obj.body);
    });
  });
  const gh = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const json = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (u.pathname.includes('/attestations/')) {
      const d = u.pathname.split('sha256:')[1];
      if (!state.signedAt) return json({ message: 'API rate limit exceeded' }, 403);
      const known = d && (d === state.digest || (state.manifestBytes && d === sha(state.manifestBytes)));
      // Real GitHub shape: { repository_id, bundle_url, initiator, bundle }.
      return known ? json({ attestations: state.signedAt.map((at) => ({ repository_id: 123456, bundle_url: 'https://example.invalid/bundle', initiator: 'user', bundle: bundleFor(d, state.predicateType, at, `stp-games-${state.version}.tar.gz`) })) }) : json({}, 404);
    }
    if (u.pathname.endsWith('/releases')) {
      if (state.releasesFail) return json({ message: 'API rate limit exceeded' }, 403);
      if (state.releasesGone) return json([]);
      const base = `http://127.0.0.1:${gh.address().port}`;
      const assets = [{ name: `stp-games-${state.version}.tar.gz`, url: `${base}/asset`, digest: `sha256:${state.digest}` }];
      if (!state.manifestMissing) assets.push({ name: `stp-games-${state.version}.manifest.json`, url: `${base}/manifestAsset`, digest: `sha256:${state.manifestBytes ? sha(state.manifestBytes) : '0'.repeat(64)}` });
      const rels = [{ assets }];
      if (state.duplicateAsset) rels.push({ assets: [{ name: ARCHIVE_NAME, url: `${base}/asset`, digest: `sha256:${state.digest}` }] });
      return json(rels);
    }
    if (u.pathname === '/asset') { res.writeHead(200); return res.end(state.archive); }
    if (u.pathname === '/manifestAsset') { res.writeHead(200); return res.end(state.manifestBytes); }
    json({}, 404);
  });
  await Promise.all([new Promise((r) => s3.listen(0, '127.0.0.1', r)), new Promise((r) => gh.listen(0, '127.0.0.1', r))]);
  return { s3, gh, objects, puts, state,
    s3Url: `http://127.0.0.1:${s3.address().port}`, ghUrl: `http://127.0.0.1:${gh.address().port}`,
    close: () => { s3.closeAllConnections?.(); gh.closeAllConnections?.(); s3.close(); gh.close(); } };
}
function optsFor(fx, cosignBin, over = {}) {
  return { app: 'stp-games', sites: [site()], cosignBin, githubApiUrl: fx.ghUrl,
    publicBaseUrl: `${fx.s3Url}/bucket/stp-games/live`,
    env: { SPA_S3_ENDPOINT: fx.s3Url, SPA_S3_REGION: 'test-region', SPA_S3_BUCKET: 'bucket',
      SPA_S3_ACCESS_KEY_ID: 'test-access-key', SPA_S3_SECRET_ACCESS_KEY: SECRET }, ...over };
}
async function setup(t, archiveEntries, { failVerify = false, manifestMutate, identity } = {}) {
  const fx = await fakeServers(); t.after(() => fx.close());
  const dir = mkdtempSync(join(tmpdir(), 'spa-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  setRelease(fx, archiveEntries, manifestMutate);
  return { fx, cosignBin: fakeCosign(dir, { failVerify, identity }), digest: fx.state.digest, dir };
}
const keyBody = (fx, k) => fx.objects.get(k)?.body?.toString();

// Exercise the tracked publisher in isolation and the public, redirected asset downloads.
async function gamesCi(t, { repository = repositories[0], signer = repositories[0] } = {}) {
  const origin = `https://github.com/${signer}`, ref = 'refs/heads/main';
  const identity = `${origin}/${releaseWorkflow}@${ref}`;
  const { fx, cosignBin, digest, dir } = await setup(t, goodFiles(), { identity });
  for (const path of ['scripts/publish.mjs', 'scripts/repository.mjs', 'release-check/check.mjs', 'release-check/archive.mjs', 'release-check/mime.types', 'sites.json'])
    cpSync(join(here, '..', path), join(dir, path));
  const api = `https://api.github.com/repos/${repository}`, tag = 'v' + VERSION;
  const token = 'test-read-token', app = 'stp-games-preprod';
  const bodies = new Map([[ARCHIVE_NAME, fx.state.archive], [MANIFEST_NAME, fx.state.manifestBytes]]);
  const assets = [...bodies].map(([name, bytes]) => ({
    name, url: api + '/releases/assets/' + name, digest: 'sha256:' + sha(bytes),
  }));
  const release = { tag_name: tag, draft: false, assets };
  const predicate = {
    buildDefinition: {
      buildType: 'https://actions.github.io/buildtypes/workflow/v1',
      externalParameters: { workflow: { repository: origin, path: releaseWorkflow, ref } },
      internalParameters: { github: { repository_id: '1507756052', runner_environment: 'github-hosted' } },
      resolvedDependencies: [{ uri: `git+${origin}@${ref}`, digest: { gitCommit: COMMIT } }],
    },
    runDetails: { builder: { id: identity }, metadata: { invocationId: `${origin}/actions/runs/12/attempts/1` } },
  };
  const by = world({ workflow: identity, predicate });
  const bundle = by.signs(Object.fromEntries(bodies), 1800000000);
  const calls = [];
  const fetchFn = async (url, init) => {
    const auth = new Headers(init.headers).get('authorization');
    calls.push({ url, auth, redirect: init.redirect });
    if (url.startsWith(fx.s3Url)) return fetch(url, init);
    if (url === api + '/releases/tags/' + release.tag_name) return Response.json(release);
    if (url.startsWith(api + '/attestations/')) return Response.json({ attestations: [{ bundle }] });
    const asset = assets.find((a) => a.url === url);
    if (asset) return new Response(null, { status: 302, headers: { location: 'https://cdn.example/' + asset.name + '?sig=opaque' } });
    if (url.startsWith('https://cdn.example/')) return new Response(bodies.get(new URL(url).pathname.slice(1)));
    return new Response(null, { status: 404 });
  };
  const opts = optsFor(fx, cosignBin, { app, digest, sites: loadSites(join(dir, 'sites.json')), fetchFn,
    githubApiUrl: undefined, publicBaseUrl: fx.s3Url + '/bucket/' + app + '/live',
    releaseTag: tag, expectedManifestDigest: sha(fx.state.manifestBytes) });
  opts.env.SPA_GITHUB_READ_TOKEN = token;
  opts.env.GITHUB_REPOSITORY = repository;
  return { fx, opts, calls, dir, api, token, release, by };
}

test('Games CI can publish the checked tag using just the tracked publisher files and the API read token', async (t) => {
  const { fx, opts, calls, dir, api, token, by } = await gamesCi(t);
  const publisher = await import(join(dir, 'scripts/publish.mjs'));
  const result = await publisher.publishApp(opts);
  const authenticated = calls.filter(({ auth }) => auth === 'Bearer ' + token);
  assert.deepEqual(authenticated.map(({ url }) => url.slice(api.length)), [
    '/releases/tags/v1.2.3', '/releases/assets/' + ARCHIVE_NAME, '/releases/assets/' + MANIFEST_NAME,
    '/attestations/sha256:' + opts.digest, '/attestations/sha256:' + opts.expectedManifestDigest,
  ]);
  assert.ok(authenticated.every(({ redirect }) => redirect === 'manual'));
  assert.equal(calls.filter(({ url, auth }) => url.includes('?sig=opaque') && !auth).length, 2);
  assert.doesNotMatch(JSON.stringify(result), /test-read-token|sig=opaque/);
  const disk = join(dir, 'site');
  mkdirSync(disk);
  await look(disk, { ...policy, ...by, notBefore: '2023-01-01', patienceSeconds: 5, bucket: fx.s3Url + '/bucket/' + opts.app });
  assert.equal(readFileSync(join(disk, 'current/files/index.html'), 'utf8'), '<html>v1</html>');
});

test('Games CI uses the new address with a signature from either exact Release identity', async (t) => {
  for (const signer of repositories) {
    await t.test(signer, async (t) => {
      const { fx, opts, calls, api, by, dir } = await gamesCi(t, { repository: repositories[1], signer });
      const receipt = await publishApp({ ...opts, expectedCommit: COMMIT });
      assert.ok(receipt.ok);
      assert.ok(calls.filter(({ url }) => url.startsWith('https://api.github.com/'))
        .every(({ url }) => url.startsWith(api + '/')));
      const disk = join(dir, 'site');
      mkdirSync(disk);
      await look(disk, { ...policy, ...by, workflows: workflowIdentities, notBefore: '2023-01-01', patienceSeconds: 5,
        bucket: fx.s3Url + '/bucket/' + opts.app });
      assert.equal(readFileSync(join(disk, 'current/files/index.html'), 'utf8'), '<html>v1</html>');
    });
  }
});

test('Games CI refuses a certificate identity that differs from its signed provenance', async (t) => {
  const { fx, opts } = await gamesCi(t, { repository: repositories[1], signer: repositories[1] });
  const cosignBin = fakeCosign(mkdtempSync(join(tmpdir(), 'cosign-old-')), { identity: workflowIdentities[0] });
  t.after(() => rmSync(dirname(cosignBin), { recursive: true, force: true }));
  await assert.rejects(publishApp({ ...opts, cosignBin }), /origin check refused/);
  assert.equal(fx.puts.length, 0);
});

test('Games CI rejects malformed tags before contacting GitHub', async (t) => {
  const { opts, calls } = await gamesCi(t);
  await assert.rejects(publishApp({ ...opts, releaseTag: 'v1.2.3-rc1' }), { message: 'invalid Games release tag' });
  assert.deepEqual(calls, []);
});

for (const reason of ['wrong archive version', 'missing archive']) {
  test('Games CI refuses a published tag with a ' + reason, async (t) => {
    const { opts, release, calls } = await gamesCi(t);
    if (reason === 'wrong archive version') release.tag_name = opts.releaseTag = 'v1.2.4';
    else release.assets = release.assets.filter(({ name }) => name !== ARCHIVE_NAME);
    await assert.rejects(publishApp(opts), { message: 'release tag does not contain the checked archive' });
    assert.equal(calls.length, 1);
  });
}

test('Games CI refuses unpublished or different tags and redacts asset response failures', async (t) => {
  const { fx, opts, release } = await gamesCi(t);
  for (const invalid of [{ draft: true }, { tag_name: 'v1.2.4' }])
    await assert.rejects(publishApp({ ...opts, fetchFn: async () => Response.json({ ...release, ...invalid }) }), /tag/);
  await assert.rejects(publishApp({ ...opts, releaseTag: 'v0.0.0' }), /tag/);
  for (const answer of [
    () => new Response(null, { status: 500 }),
    () => ({ ok: true, arrayBuffer: async () => { throw new Error('test-read-token ?sig=opaque'); } }),
  ]) {
    const fetchFn = (url, init) => url.includes('?sig=') ? answer() : opts.fetchFn(url, init);
    await assert.rejects(publishApp({ ...opts, fetchFn }), (error) => {
      assert.match(error.message, /GitHub download/);
      assert.doesNotMatch(error.message, /token|sig=|https:/);
      return true;
    });
  }
  assert.equal(fx.puts.length, 0);
});

test('Games CI requires the entire registered site for tagged publication', async (t) => {
  const { fx, opts } = await gamesCi(t);
  const pre = opts.sites.find((s) => s.app === opts.app);
  for (const change of [{ workflowIdentity: pre.workflowIdentity.map((identity) => identity.replace('heads/main', 'tags/v1.2.3')) },
    { folder: 'stp-games' }, { host: 'games.sent-tech.ca' }, { repository: 'other/games' },
    { oidcIssuer: 'https://other.example' }, { archivePattern: '^(.+)$' }, { archiveName: ARCHIVE_NAME },
    { maxArchiveBytes: pre.maxArchiveBytes + 1 }, { maxTotalBytes: pre.maxTotalBytes + 1 }, { maxFiles: pre.maxFiles + 1 }, { readAccess: 'authenticated' }])
    await assert.rejects(publishApp({ ...opts, sites: [{ ...pre, ...change }] }), /registered Games site/);
  assert.equal(fx.puts.length, 0);
});

test('Games CI requires the public archive bundle to name the checked manifest as the pod does', async (t) => {
  const { fx, opts, by } = await gamesCi(t);
  const other = by.signs({ [ARCHIVE_NAME]: fx.state.archive, [MANIFEST_NAME]: 'different manifest' }, 1800000001);
  const fetchFn = (url, init) => url.endsWith('sha256:' + opts.digest)
    ? Response.json({ attestations: [{ bundle: other }] }) : opts.fetchFn(url, init);
  await assert.rejects(publishApp({ ...opts, fetchFn }), /signed together/);
  assert.equal(fx.puts.length, 0);
});

test('Games CI checks the manifest pin before any write, including when GitHub falls back to S3', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  const publish = (expectedManifestDigest) => publishApp(optsFor(fx, cosignBin, { digest, expectedManifestDigest }));
  for (const expected of ['a'.repeat(64), '', 'invalid']) await assert.rejects(publish(expected), /manifest digest|bad digest/);
  assert.equal(fx.puts.length, 0);
  await publish();
  fx.state.releasesGone = true;
  fx.puts.length = 0;
  await assert.rejects(publish('b'.repeat(64)), /manifest digest/);
  assert.equal(fx.puts.length, 0);
});

test('sites.json: strict validation, duplicates refused', () => {
  const sites = loadSites(join(here, '..', 'sites.json'));
  assert.equal(sites[0].host, 'games.sent-tech.ca');
  assert.match(sites[0].archivePattern, /^\^/); assert.match(ARCHIVE_NAME, new RegExp(sites[0].archivePattern));
  assert.throws(() => validateSites({ sites: [site({ archivePattern: 'stp-games-.*\\.tar\\.gz' })] }), /archivePattern/);
  assert.throws(() => validateSites({ sites: [site({ archivePattern: '^((?!x).)*$' })] }), /archivePattern|RegExp|pattern/);
  assert.throws(() => validateSites({ sites: [{ ...site(), extra: 1 }] }), /unknown field/);
  assert.throws(() => validateSites({ sites: [site(), site()] }), /duplicate/);
  const exact = site().workflowIdentity;
  for (const workflowIdentity of [[], [exact, exact], [exact, exact.replace('release.yml', 'ci.yml')],
    [exact.replace('main', 'other')], [exact.replace('github.com', 'github.example')],
    [exact.replace('rhanka', 'another')], ['^' + exact + '$']]) {
    assert.throws(() => validateSites({ sites: [site({ workflowIdentity })] }), /workflowIdentity/);
  }
  assert.deepEqual(validateSites({ sites: [site({ workflowIdentity: [...workflowIdentities] })] })[0].workflowIdentity,
    workflowIdentities);
  assert.throws(() => validateSites({ sites: [site(), { ...site(), app: 'x2', folder: 'x2', host: 'games.sent-tech.ca' }] }), /duplicate host/);
});

test('Games preprod uses the same Release on main and confines all writes to its own folder', async (t) => {
  const sites = loadSites(join(here, '..', 'sites.json'));
  const app = 'stp-games-preprod', prod = sites.find((s) => s.app === 'stp-games');
  assert.deepEqual(sites.find((s) => s.app === app), { ...prod, app, folder: app, host: 'games-preprod.sent-tech.ca' });
  assert.deepEqual(prod.workflowIdentity, workflowIdentities);
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  const receipt = await publishApp(optsFor(fx, cosignBin, { app, sites, digest, publicBaseUrl: `${fx.s3Url}/bucket/${app}/live` }));
  assert.equal(receipt.ok, true);
  assert.equal(keyBody(fx, app + '/release.txt'), digest + '\n');
  assert.ok(fx.puts.every(({ key }) => key.startsWith(app + '/')));
});

test('tar content checks: outside, absolute, link, hidden, bomb, unknown type', () => {
  const s = site({ maxTotalBytes: 1024 });
  assert.throws(() => parseTarGzip(tar([{ name: '../evil.txt', body: 'x' }, ...goodFiles()]), s), /outside/);
  assert.throws(() => parseTarGzip(tar([{ name: '/etc/passwd.txt', body: 'x' }, ...goodFiles()]), s), /absolute/);
  assert.throws(() => parseTarGzip(tar([{ name: 'link.js', type: '2', linkname: '/etc/passwd', body: '' }, ...goodFiles()]), s), /refused/);
  assert.throws(() => parseTarGzip(tar([{ name: '.hidden.txt', body: 'x' }, ...goodFiles()]), s), /hidden/);
  assert.throws(() => parseTarGzip(tar([{ name: 'big.js', body: Buffer.alloc(5000, 65) }, ...goodFiles()]), s), /size|limit|gunzip/);
  assert.throws(() => parseTarGzip(tar([{ name: 'x.exe', body: 'x' }, ...goodFiles()]), site()), /refused/);
  // Same character rule as the nginx server (B3): a file the edge would refuse must not be publishable.
  for (const bad of ['assets/bad name.js', 'assets/x?y.js', 'assets/x#y.js', 'assets/x%20y.js', 'assets/x\ty.js', 'assets/café.js', 'assets/x+y.js']) {
    assert.throws(() => parseTarGzip(tar([{ name: bad, body: 'x' }, ...goodFiles()]), site()), /bad segment/, bad);
  }
  assert.throws(() => parseTarGzip(tar([{ name: 'sw.js', body: 'x' }]), site()), /index\.html/);
});

test('happy path: write order, ACLs, cache, receipt, no secret', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  const receipt = await publishApp(optsFor(fx, cosignBin, { digest }));
  assert.equal(receipt.ok, true); assert.equal(receipt.digest, digest); assert.equal(receipt.previousDigest, null);
  const keys = fx.puts.map((p) => p.key);
  const idx = (frag) => keys.findIndex((k) => k.includes(frag));
  assert.ok(idx(`releases/${digest}/${ARCHIVE_NAME}`) < idx('live/assets/'));
  assert.ok(idx(`releases/${digest}/${MANIFEST_NAME}`) < idx('live/assets/'));
  assert.ok(fx.objects.has(`stp-games/releases/${digest}/bundle.json`));
  assert.ok(fx.objects.has(`stp-games/releases/${digest}/manifest.bundle.json`));
  assert.ok(idx('live/assets/') < idx('live/icon-192.png'));
  assert.ok(idx('live/icon-192.png') < idx('live/manifest.webmanifest'));
  assert.ok(idx('live/manifest.webmanifest') < idx('live/index.html'));
  assert.equal(keys.filter((k) => k.startsWith('stp-games/live/')).at(-1), 'stp-games/live/sw.js');
  assert.equal(keyBody(fx, 'stp-games/release.txt'), `${digest}\n`);
  assert.ok(idx('live/sw.js') < idx('stp-games/release.txt'), 'the site server learns of a release when all of it is there');
  assert.ok(idx('publish.lock.json') < idx('live/'), 'the publication lock is taken before any live file is written');
  assert.ok(idx('publish.lock.json') < idx('stp-games/release.txt'), 'the publication lock is taken before release.txt is switched');
  const live = fx.puts.filter((p) => p.key.startsWith('stp-games/live/'));
  assert.ok(live.every((p) => p.headers['x-amz-acl'] === 'public-read'));
  const open = fx.puts.filter((p) => p.headers['x-amz-acl'] && !p.key.startsWith('stp-games/live/')).map((p) => p.key.replace(`stp-games/releases/${digest}/`, ''));
  assert.deepEqual(open, [ARCHIVE_NAME, MANIFEST_NAME, 'bundle.json', 'stp-games/release.txt'], 'what the site server verifies is public, the receipt and the lock are not');
  assert.equal(fx.objects.get('stp-games/live/assets/app-aaa.js').headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.equal(fx.objects.get('stp-games/live/index.html').headers['cache-control'], 'no-cache');
  assert.ok(!JSON.stringify(receipt).includes(SECRET));
});

test('unknown app, wrong digest, wrong origin, missing cosign: refused before writes', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { app: 'nope', digest })), /unknown app/);
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest: '0'.repeat(64) })), /not found|attestation|mismatch/);
  const bad = await setup(t, goodFiles(), { failVerify: true });
  await assert.rejects(publishApp(optsFor(bad.fx, bad.cosignBin, { digest: bad.digest })), /origin check.*signature refused/);
  assert.equal(bad.fx.puts.length, 0);
  await assert.rejects(publishApp(optsFor(fx, '/nonexistent/cosign-x', { digest })), /cosign/);
  assert.equal(fx.puts.length, 0);
});

test('dry-run writes nothing', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  const r = await publishApp(optsFor(fx, cosignBin, { digest, dryRun: true }));
  assert.equal(r.dryRun, true); assert.equal(fx.puts.length, 0);
});

test('Games CI reports only dry-run 403s as unknown and still rejects every known conflict', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  const unknown = [];
  const onUnknownRead = (error, asset) => unknown.push([error.message, asset]);
  const deny = (status) => async (key) => { throw Object.assign(new Error(key), { status }); };
  const run = (get, extra) => publishApp(optsFor(fx, cosignBin, { digest,
    s3: { get, list: async () => [] }, dryRun: true, wait: async () => {},
    beforeWrite: assert.fail, readBack: assert.fail, onUnknownRead, ...extra }));
  const pointer = 'stp-games/release.txt', asset = 'stp-games/live/assets/app-aaa.js';
  const result = await run(deny(403));
  assert.deepEqual(unknown, [[`S3 GET ${pointer}: HTTP 403`, false], [`S3 GET ${asset}: HTTP 403`, true]]);
  assert.deepEqual(result.unknownReads, [pointer, asset]);
  assert.equal(result.files.find((f) => f.path.startsWith('assets/')).action, 'unknown');
  await assert.rejects(run(deny(403), { dryRun: false }), { status: 403 });
  await assert.rejects(run(deny(403), { onUnknownRead: undefined }), { status: 403 });
  await assert.rejects(run(deny(500)), { status: 500 });
  await assert.rejects(run(async (key) => key === pointer ? null : deny(403)(key), { dryRun: false }), { status: 403 });
  await assert.rejects(run(async (key) => key === pointer ? deny(403)(key) : Buffer.from('changed')), /already published/);
  const top = 'a'.repeat(64);
  await assert.rejects(run(async (key) => {
    if (key === pointer) return Buffer.from(top + '\n');
    if (key.endsWith('/bundle.json')) return Buffer.from(JSON.stringify(bundleFor(top, undefined, '200')));
    return deny(403)(key);
  }), /not newer/, 'a private receipt cannot hide a public signing time');
  assert.equal(fx.puts.length, 0);
});

test('Games CI can stop before the first write and reads back under the lock before success', async (t) => {
  const { fx, opts } = await gamesCi(t);
  const lock = opts.app + '/publish.lock.json', pointer = opts.app + '/release.txt';
  const receipt = opts.app + '/releases/' + opts.digest + '/receipt.json';
  const held = () => JSON.parse(keyBody(fx, lock)).token;
  const events = [];
  const beforeWrite = async () => { assert.equal(fx.puts.length, 0); events.push('before'); };
  const readBack = async () => {
    assert.ok(held());
    assert.equal(keyBody(fx, pointer), opts.digest + '\n');
    assert.equal(keyBody(fx, receipt), undefined);
    events.push('after');
  };
  await assert.rejects(publishApp({ ...opts, beforeWrite: async () => { throw new Error('baseline changed'); } }), /baseline changed/);
  assert.equal(fx.puts.length, 0);
  const result = await publishApp({ ...opts, beforeWrite, readBack, keepLockOnFailure: true });
  assert.deepEqual(events, ['before', 'after']);
  assert.equal(result.ok, true);
  assert.equal(JSON.parse(keyBody(fx, receipt)).ok, true);
  assert.equal(held(), null);
});

test('Games CI keeps a failed lock through expiry, even on failed receipt storage', async (t) => {
  for (const failReceipt of [false, true]) {
    const { fx, opts } = await gamesCi(t);
    const now = () => new Date('2027-01-15T12:00:00Z');
    const readBack = async () => { if (!failReceipt) throw new Error('CI read failed'); };
    if (failReceipt) fx.state.failPut = 'receipt.json';
    await assert.rejects(publishApp({ ...opts, readBack, keepLockOnFailure: true, now, wait: async () => {} }),
      failReceipt ? /receipt.json: HTTP 500/ : /CI read-back GET \/: request failed/);
    const lock = JSON.parse(keyBody(fx, opts.app + '/publish.lock.json'));
    assert.ok(lock.token);
    assert.equal(lock.expiresAt, '2027-01-15T12:10:00.000Z');
    await assert.rejects(publishApp({ ...opts, now }), /holds the lock/);
    assert.equal(JSON.parse(keyBody(fx, opts.app + '/publish.lock.json')).token, lock.token);
    assert.equal(fx.objects.has(opts.app + '/releases/' + opts.digest + '/receipt.json'), false);
  }
});

test('Games CI cannot replace byte checks with a no-op or claim success after losing the lock', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  const opts = optsFor(fx, cosignBin, { digest });
  fx.state.corruptPublic = true;
  await assert.rejects(publishApp({ ...opts, readBack: async () => {} }), /read-back mismatch/);
  const receipt = () => JSON.parse(keyBody(fx, 'stp-games/releases/' + digest + '/receipt.json'));
  assert.equal(receipt().ok, false);
  assert.deepEqual(receipt().results, [{ path: 'assets/app-aaa.js', readBack: 'mismatch' }],
    'do not claim successful reads for the remaining files');
  fx.state.corruptPublic = false;
  const lock = 'stp-games/publish.lock.json';
  const readBack = async () => fx.objects.set(lock, { body: Buffer.from('{"token":"other"}'), headers: {} });
  await assert.rejects(publishApp({ ...opts, readBack }), /concurrent publication/);
  assert.equal(receipt().ok, false);
  assert.equal(JSON.parse(keyBody(fx, lock)).token, 'other');
});

test('Games CI cannot report success after read-back outlives its lock', async (t) => {
  const { fx, opts } = await gamesCi(t);
  let at = 0;
  await assert.rejects(publishApp({ ...opts, now: () => new Date(at), readBack: async () => { at += 600_000; } }),
    /lock expired/);
  assert.equal(fx.objects.has(opts.app + '/releases/' + opts.digest + '/receipt.json'), false);
});

test('changed assets/ name stops before the switch; identical asset is skipped', async (t) => {
  const v1 = await setup(t, goodFiles()); const { fx, cosignBin } = v1;
  await publishApp(optsFor(fx, cosignBin, { digest: v1.digest }));
  setRelease(fx, goodFiles({ index: '<html>v2</html>', asset: 'asset-v2-changed' }));
  fx.state.signedAt = ['200'];
  const before = fx.puts.length;
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest: fx.state.digest })), /already published/);
  assert.equal(fx.puts.length, before);
  assert.equal(keyBody(fx, 'stp-games/live/index.html'), '<html>v1</html>');
  setRelease(fx, goodFiles({ index: '<html>v3</html>' })); // same asset content
  const r = await publishApp(optsFor(fx, cosignBin, { digest: fx.state.digest }));
  assert.equal(r.files.find((f) => f.path === 'assets/app-aaa.js').action, 'skipped-identical');
  assert.equal(r.previousDigest, v1.digest);
  assert.equal(keyBody(fx, 'stp-games/live/index.html'), '<html>v3</html>');
});

test('interruption before index.html leaves the old version served', async (t) => {
  const v1 = await setup(t, goodFiles()); const { fx, cosignBin } = v1;
  await publishApp(optsFor(fx, cosignBin, { digest: v1.digest }));
  setRelease(fx, goodFiles({ index: '<html>v2</html>', sw: 'sw-v2', asset: 'asset-v2' }));
  fx.state.failPut = 'live/index.html';
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest: fx.state.digest })));
  assert.equal(keyBody(fx, 'stp-games/live/index.html'), '<html>v1</html>');
  assert.equal(keyBody(fx, 'stp-games/live/sw.js'), 'sw-v1');
});

test('way back: older digest from S3 releases when the GitHub release is gone', async (t) => {
  const v1 = await setup(t, goodFiles()); const { fx, cosignBin } = v1;
  await publishApp(optsFor(fx, cosignBin, { digest: v1.digest }));
  setRelease(fx, goodFiles({ index: '<html>v2</html>' }));
  fx.state.signedAt = ['200'];
  const second = fx.state.digest; await publishApp(optsFor(fx, cosignBin, { digest: second }));
  assert.equal(keyBody(fx, 'stp-games/release.txt'), `${second}\n${v1.digest}\n`);
  fx.state.releasesGone = true; fx.state.digest = v1.digest; fx.state.signedAt = ['100'];
  for (let times = 0; times < 2; times += 1) {       // the same command again does not forget the other release
    const r = await publishApp(optsFor(fx, cosignBin, { digest: v1.digest }));
    assert.equal(r.ok, true); assert.equal(r.origin, 's3-releases');
    assert.equal(keyBody(fx, 'stp-games/live/index.html'), '<html>v1</html>');
    assert.equal(keyBody(fx, 'stp-games/release.txt'), `${v1.digest}\n${second}\n`);
  }
});

test('a release that corrects a security fault names no release before it', async (t) => {
  const v1 = await setup(t, goodFiles()); const { fx, cosignBin } = v1;
  await publishApp(optsFor(fx, cosignBin, { digest: v1.digest }));
  fx.state.signedAt = ['200'];
  setRelease(fx, goodFiles({ index: '<html>v2</html>' }), (m) => { m.alone = 'yes'; });
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest: fx.state.digest })), /bad alone/);
  setRelease(fx, goodFiles({ index: '<html>v2</html>' }), (m) => { m.alone = true; });
  await publishApp(optsFor(fx, cosignBin, { digest: fx.state.digest }));
  assert.equal(keyBody(fx, 'stp-games/release.txt'), `${fx.state.digest}\n`);
});

/** Releases of the games, signed `signedAt` seconds after 1970 and published `hours` after a first noon. */
async function releases(t) {
  const { fx, cosignBin } = await setup(t, goodFiles());
  const make = (version, signedAt, alone) => {
    setRelease(fx, goodFiles({ index: `<html>${version}</html>` }), alone && ((m) => { m.alone = true; }), version);
    fx.state.signedAt = [signedAt];
    return fx.state.digest;
  };
  const publish = (digest, hours = 0, over = {}) => publishApp(optsFor(fx, cosignBin, { digest,
    now: () => new Date(Date.parse('2027-01-15T12:00:00Z') + hours * 3600000), ...over }));
  const refused = async (digest, hours, message, over) => {
    const written = fx.puts.length;
    await assert.rejects(publish(digest, hours, over), { message });
    assert.equal(fx.puts.length, written, 'nothing is written');
  };
  const pointer = () => keyBody(fx, 'stp-games/release.txt').trim().split('\n');
  return { fx, make, publish, refused, pointer };
}
const OLDER = '0.2.74, signed on 1970-01-01T00:16:40.000Z, is not newer than 0.2.73: sign it again';
const BACK = '0.2.73, signed on 1970-01-01T00:16:40.000Z, is not newer than 0.2.74: sign it again';

test('Games CI treats the reported baseline as a check, never a waiver or a way to rewrite history', async (t) => {
  const { fx, make, publish, refused, pointer } = await releases(t);
  const first = make('0.2.73', '1000'); await publish(first);
  const top = make('0.2.74', '2000'); await publish(top, 1);
  await refused(first, 26, BACK, { servedDigest: first });
  const next = make('0.2.75', '3000'), count = fx.puts.length;
  await assert.rejects(publish(next, 26, { servedDigest: 'a'.repeat(64) }), /baseline/);
  await assert.rejects(publish(next, 26, { servedDigest: top, beforeWrite: async () => {
    fx.objects.get('stp-games/release.txt').body = Buffer.from(first + '\n');
  } }), /pointer changed/);
  assert.equal(fx.puts.length, count);
  fx.objects.get('stp-games/release.txt').body = Buffer.from(top + '\n' + first + '\n');
  await publish(next, 26, { servedDigest: first });
  assert.deepEqual(pointer(), [next, top]);
});

test('a release signed before the one online is refused before anything is written', async (t) => {
  const { fx, make, publish, refused, pointer } = await releases(t);
  const online = make('0.2.73', '2000'); await publish(online);
  const ahead = make('0.2.74', '1000'); // built before, published after
  await refused(ahead, 0, OLDER); await refused(ahead, 0, OLDER, { dryRun: true });
  fx.state.signedAt = ['1000', '3000']; await publish(ahead); // signed again
  assert.deepEqual(pointer(), [ahead, online]);
});

test('the release just before comes back for a day, as the site allows it, and a return opens no other day', async (t) => {
  const { fx, make, publish, refused, pointer } = await releases(t);
  const one = make('0.2.73', '1000'); await publish(one);
  const two = make('0.2.74', '2000'); await publish(two, 1);
  await publish(one, 24); assert.deepEqual(pointer(), [one, two]);
  const between = make('0.2.75', '1500'); // newer than the one online, older than the one it withdrew
  await refused(between, 24, '0.2.75, signed on 1970-01-01T00:25:00.000Z, is not newer than 0.2.74: sign it again');
  await publish(two, 24); assert.deepEqual(pointer(), [two, one]); // and forward again
  await refused(one, 26, BACK);                                     // 25 h after 0.2.74 was first online
  fx.objects.delete(`stp-games/releases/${two}/receipt.json`);    // that time unknown: the site decides
  await publish(one, 26); assert.deepEqual(pointer(), [one, two]);
});

test('no return after a release marked alone', async (t) => {
  const { make, publish, refused } = await releases(t);
  const faulty = make('0.2.73', '1000'); await publish(faulty);
  await publish(make('0.2.74', '2000', true), 1);
  await refused(faulty, 1, BACK);
});

test('an archive signed again is published with its newest valid signature, in whatever order GitHub gives them', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  const publishes = async (signedAt, newest) => {
    fx.state.signedAt = signedAt; await publishApp(optsFor(fx, cosignBin, { digest }));
    for (const name of ['bundle.json', 'manifest.bundle.json'])
      assert.equal(JSON.parse(keyBody(fx, `stp-games/releases/${digest}/${name}`)).verificationMaterial.tlogEntries[0].integratedTime, newest, `${name}, ${signedAt}`);
  };
  await publishes(['300'], '300');                   // then signed again: the same command replaces it in S3
  for (const order of [['300', '1000'], ['1000', '300'], ['300', REFUSED_TIME, '1000']]) { await publishes(order, '1000'); await publishes(['300'], '300'); }
  fx.state.releasesGone = true;                      // GitHub lists its last 100 releases only: the archive then comes from S3
  await publishes(['300', '1000'], '1000'); await publishes(['300'], '1000');
  await publishes(null, '1000');                     // GitHub does not answer: the signature comes from S3 too
});

test('way back: GitHub releases failing (403) falls back to the signed S3 copy', async (t) => {
  const v1 = await setup(t, goodFiles()); const { fx, cosignBin } = v1;
  await publishApp(optsFor(fx, cosignBin, { digest: v1.digest }));
  fx.state.releasesFail = true;
  const r = await publishApp(optsFor(fx, cosignBin, { digest: v1.digest }));
  assert.equal(r.ok, true); assert.equal(r.origin, 's3-releases');
  assert.equal(keyBody(fx, 'stp-games/live/index.html'), '<html>v1</html>');
});

test('read-back refuses a stale non-assets answer on the first mismatch', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  fx.state.staleIndexReads = 2;
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest, wait: () => assert.fail('mismatch retried') })),
    /read-back mismatch for index\.html/);
  assert.equal(fx.state.staleIndexReads, 1);
  assert.equal(keyBody(fx, 'stp-games/live/index.html'), '<html>v1</html>');
});

test('read-back refuses a missing public asset on the first 404', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  fx.state.lateAssetReads = 2;
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest, wait: () => assert.fail('404 retried') })),
    /read-back GET assets\/app-aaa\.js: HTTP 404/);
  assert.equal(fx.state.lateAssetReads, 1);
});

test('read-back mismatch identifies the file without echoing public response bytes', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  fx.state.corruptPublic = true;
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest })), (error) => {
    assert.match(error.message, /read-back mismatch for assets\/app-aaa\.js/);
    assert.doesNotMatch(error.message, /tampered/);
    return true;
  });
});

test('publication recovers from cuts across S3, public reads and CI read-back', async (t) => {
  const { fx, opts } = await gamesCi(t);
  const root = '/bucket/' + opts.app;
  const pointer = root + '/release.txt', lock = root + '/publish.lock.json';
  const receipt = root + '/releases/' + opts.digest + '/receipt.json';
  const live = root + '/live/assets/app-aaa.js';
  const faults = new Set(['LIST', 'locked GET', 'pointer GET', 'live PUT', 'pointer PUT',
    'public 503', 'public body', 'receipt PUT', 'CI GET']);
  const events = [], delays = [];
  const bodies = new Map();
  let lockedReads = 0;
  const serve = opts.fetchFn;
  opts.fetchFn = async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    const method = init.method ?? 'GET';
    const held = keyBody(fx, lock.slice('/bucket/'.length));
    const locked = Boolean(held && JSON.parse(held).token);
    events.push(method + ' ' + pathname);
    if (searchParams.has('list-type') && faults.delete('LIST')) return new Response(null, { status: 429 });
    if (locked && pathname === lock && method === 'GET' && ++lockedReads === 2 && faults.delete('locked GET'))
      throw new TypeError('fetch failed');
    if (locked && pathname === pointer && method === 'GET' && faults.delete('pointer GET')) throw new TypeError('fetch failed');
    if (method === 'PUT' && [live, pointer, receipt].includes(pathname)) {
      const prior = bodies.get(pathname);
      if (prior) assert.deepEqual(init.body, prior);
      else bodies.set(pathname, Buffer.from(init.body));
      const fault = pathname === live ? 'live PUT' : pathname === pointer ? 'pointer PUT' : 'receipt PUT';
      if (faults.delete(fault)) {
        // The server processed the exact bytes, but the client never got the answer.
        const response = await serve(url, init);
        await response.arrayBuffer();
        throw new TypeError('fetch failed');
      }
    }
    if (method === 'GET' && !init.headers.authorization && pathname === live) {
      if (faults.delete('public 503')) return new Response(SECRET, { status: 503 });
      if (faults.delete('public body')) {
        return new Response(new ReadableStream({
          start: (stream) => stream.error(new TypeError('terminated')),
        }));
      }
    }
    return serve(url, init);
  };
  opts.wait = async (ms) => delays.push(ms);
  opts.readBack = async () => { if (faults.delete('CI GET')) throw new TypeError('fetch failed'); };
  assert.equal((await publishApp(opts)).ok, true);
  assert.deepEqual([...faults], []);
  assert.deepEqual(delays, [500, 500, 500, 500, 500, 500, 1500, 500, 500]);
  for (const path of [live, pointer, receipt]) {
    const writes = events.flatMap((event, i) => event === 'PUT ' + path ? [i] : []);
    assert.equal(writes.length, 2);
    assert.ok(events.slice(writes[0] + 1, writes[1]).includes('GET ' + lock));
  }
});

test('an ambiguous lock acquisition does not replay the ownership change', async (t) => {
  const { fx, opts } = await gamesCi(t);
  const lock = opts.app + '/publish.lock.json';
  const serve = opts.fetchFn;
  await assert.rejects(publishApp({
    ...opts, keepLockOnFailure: true,
    fetchFn: async (url, init) => {
      const response = await serve(url, init);
      if (init.method === 'PUT' && new URL(url).pathname === '/bucket/' + lock) {
        await response.arrayBuffer();
        throw new TypeError('fetch failed');
      }
      return response;
    },
    wait: async () => {},
  }), { message: `S3 PUT ${lock}: network request failed` });
  assert.deepEqual(fx.puts.map(({ key }) => key), [lock]);
  assert.ok(JSON.parse(keyBody(fx, lock)).token);
});

test('ownership loss or expiry during a live PUT wait prevents any further live write', async (t) => {
  for (const expired of [false, true]) {
    const { fx, opts } = await gamesCi(t);
    const lock = opts.app + '/publish.lock.json';
    let time = Date.parse('2026-12-31T12:00:00Z');
    const serve = opts.fetchFn;
    let failedPuts = 0;
    opts.fetchFn = (url, init) => {
      if (init.method === 'PUT' && new URL(url).pathname.includes('/live/')) {
        failedPuts++;
        return new Response(null, { status: 503 });
      }
      return serve(url, init);
    };
    await assert.rejects(publishApp({
      ...opts, keepLockOnFailure: true, now: () => new Date(time),
      wait: async () => {
        if (expired) time += 600_000;
        else fx.objects.set(lock, { body: Buffer.from('{"token":"competitor"}'), headers: {} });
      },
    }), expired ? /lock expired.*publish\.lock\.json/ : /concurrent publication.*publish\.lock\.json/);
    assert.equal(failedPuts, 1);
    assert.equal(keyBody(fx, opts.app + '/release.txt'), undefined);
    assert.ok(JSON.parse(keyBody(fx, lock)).token);
  }
});

test('request retries are time-bounded and report only the operation, path and failure class', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    const timeout = new AbortController();
    setTimeout(() => timeout.abort(), ms);
    return timeout.signal;
  });
  const start = Date.now(), starts = [];
  const sensitive = SECRET + ' https://bucket.invalid/live/file?X-Amz-Signature=opaque Authorization: fake';
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const done = assert.rejects(retryRequest('S3 GET', 'live/file', (signal) => {
    starts.push(Date.now() - start);
    return new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error(sensitive)), { once: true });
    });
  }, { wait }), { message: 'S3 GET live/file: request timed out' });
  await Promise.resolve();
  for (const ms of [20_000, 500, 20_000, 1500, 20_000]) {
    t.mock.timers.tick(ms);
    await Promise.resolve();
    await Promise.resolve();
  }
  await done;
  assert.deepEqual(starts, [0, 20_500, 42_000]);
  assert.equal(Date.now() - start, 62_000);

  for (const status of [400, 401, 403, 404, 408, 425]) {
    let calls = 0;
    await assert.rejects(retryRequest('S3 PUT', 'live/file', () => {
      calls++;
      throw Object.assign(new Error(sensitive), { status });
    }), { message: `S3 PUT live/file: HTTP ${status}` });
    assert.equal(calls, 1);
  }
});

test('a lasting public cut reports the failed GET and leaves the switched pointer and lock in place', async (t) => {
  const { fx, opts } = await gamesCi(t);
  const serve = opts.fetchFn;
  const failures = [];
  await assert.rejects(publishApp({
    ...opts, keepLockOnFailure: true,
    fetchFn: (url, init) => {
      if (!init.method && new URL(url).pathname.endsWith('/live/assets/app-aaa.js')) {
        failures.push(url);
        throw new TypeError('fetch failed', { cause: Object.assign(new Error(SECRET), { code: 'ECONNRESET' }) });
      }
      return serve(url, init);
    },
    wait: async () => {},
  }), { message: 'read-back GET assets/app-aaa.js: network request failed' });
  assert.equal(failures.length, 3);
  assert.equal(keyBody(fx, opts.app + '/release.txt'), opts.digest + '\n');
  assert.equal(keyBody(fx, opts.app + '/live/assets/app-aaa.js'), 'asset-v1');
  assert.equal(keyBody(fx, opts.app + '/releases/' + opts.digest + '/receipt.json'), undefined);
  assert.ok(JSON.parse(keyBody(fx, opts.app + '/publish.lock.json')).token);
});

test('CLI wiring with fake cosign executable; secrets absent from output and argv', async (t) => {
  const { fx, cosignBin, digest, dir } = await setup(t, goodFiles());
  const log = join(dir, 'cosign.log');
  const env = { ...process.env, COSIGN_BIN: cosignBin, FAKE_COSIGN_LOG: log,
    SPA_S3_ENDPOINT: fx.s3Url, SPA_S3_REGION: 'test-region', SPA_S3_BUCKET: 'bucket',
    SPA_S3_ACCESS_KEY_ID: 'test-access-key', SPA_S3_SECRET_ACCESS_KEY: SECRET };
  const pub = join(here, '..', 'scripts', 'publish.mjs');
  const run = (args) => new Promise((resolve) => {
    const child = spawn(process.execPath, [pub, ...args], { env });
    let stdout = '', stderr = '';
    child.stdout.on('data', (c) => { stdout += c; }); child.stderr.on('data', (c) => { stderr += c; });
    child.on('error', (e) => { stderr += String(e); });
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
  const ok = await run(['stp-games', digest, '--github-api-url', fx.ghUrl, '--public-base-url', `${fx.s3Url}/bucket/stp-games/live`]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).digest, digest);
  assert.ok(!ok.stdout.includes(SECRET) && !ok.stderr.includes(SECRET));
  assert.ok(!readFileSync(log, 'utf8').includes(SECRET));
  const bad = await run(['unknown-app', digest, '--github-api-url', fx.ghUrl]);
  assert.notEqual(bad.status, 0);
});

test('several release assets with the given digest: refused before writes', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  fx.state.duplicateAsset = true;
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest })), /several/);
  assert.equal(fx.puts.length, 0);
});

test('manifest beside the archive is required; missing manifest refused before writes', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  fx.state.manifestMissing = true;
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest })), /manifest/);
  assert.equal(fx.puts.length, 0);
});

test('manifest must match the archive exactly (both directions) and the name version', async (t) => {
  const cases = [
    ['wrong version', (m) => { m.version = '9.9.9'; }],
    ['file missing from manifest', (m) => { m.files = m.files.filter((f) => f.path !== 'sw.js'); }],
    ['extra file in manifest', (m) => { m.files.push({ path: 'extra.js', size: 1, sha256: '0'.repeat(64), cache: 'no-cache' }); }],
    ['hash mismatch', (m) => { m.files.find((f) => f.path === 'index.html').sha256 = '0'.repeat(64); }],
    ['size mismatch', (m) => { m.files.find((f) => f.path === 'index.html').size += 1; }],
  ];
  for (const [label, mutate] of cases) {
    const { fx, cosignBin, digest } = await setup(t, goodFiles(), { manifestMutate: mutate });
    await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest })), /manifest/, label);
    assert.equal(fx.puts.length, 0, label);
  }
});

test('manifest cache class is information only: our rules decide the headers', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles(), { manifestMutate: (m) => {
    for (const f of m.files) f.cache = f.cache === 'immutable' ? 'no-cache' : 'immutable';
  } });
  const r = await publishApp(optsFor(fx, cosignBin, { digest }));
  assert.equal(r.ok, true);
  assert.equal(fx.objects.get('stp-games/live/assets/app-aaa.js').headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.equal(fx.objects.get('stp-games/live/index.html').headers['cache-control'], 'no-cache');
});

test('a predicate type other than slsaprovenance1 is refused before writes', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  fx.state.predicateType = 'https://spdx.dev/Document';
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest })), /predicate/);
  assert.equal(fx.puts.length, 0);
});

test('a competitor taking the lock mid-publication is detected at the end (non-zero)', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  fx.state.stealLockAt = 'live/sw.js';
  await assert.rejects(publishApp(optsFor(fx, cosignBin, { digest })), /concurrent|lock/);
});

function paxRecord(key, value) {
  const body = `${key}=${value}\n`;
  let len = body.length + 2;
  while (String(len).length + 1 + body.length !== len) len = String(len).length + 1 + body.length;
  return `${len} ${body}`;
}

test('tar pax: path, size and mtime records are honoured', () => {
  const longName = 'assets/' + 'n'.repeat(120) + '.js';
  const body = 'pax-body';
  const x = paxRecord('path', longName) + paxRecord('size', String(body.length)) + paxRecord('mtime', '1700000000.5');
  const files = parseTarGzip(tar([
    { name: 'PaxHeaders/x', type: 'x', body: x },
    { name: longName.slice(0, 90), body },
    ...goodFiles(),
  ]), site());
  assert.equal(files.find((f) => f.path === longName)?.bytes.toString(), body);
});

test('tar pax: any other record, and malformed records, are refused', () => {
  for (const rec of ['comment=hello', 'atime=1700000000', 'GNU.sparse.major=1', 'SCHILY.xattr.user.a=b']) {
    assert.throws(() => parseTarGzip(tar([
      { name: 'PaxHeaders/x', type: 'x', body: paxRecord(...rec.split(/=(.*)/s).slice(0, 2)) },
      { name: 'index.html', body: 'x' }, ...goodFiles(),
    ]), site()), /pax/, rec);
  }
  assert.throws(() => parseTarGzip(tar([
    { name: 'PaxHeaders/x', type: 'x', body: '99 path=index.html\n' },
    { name: 'index.html', body: 'x' }, ...goodFiles(),
  ]), site()), /pax/);
});

test('tar GNU longname entry is honoured', () => {
  const longName = 'assets/' + 'g'.repeat(120) + '.js';
  const files = parseTarGzip(tar([
    { name: './@LongLink', type: 'L', body: longName + '\0' },
    { name: longName.slice(0, 90), body: 'gnu-body' },
    ...goodFiles(),
  ]), site());
  assert.equal(files.find((f) => f.path === longName)?.bytes.toString(), 'gnu-body');
});

test('an archive made with this machine tar and the release workflow options is accepted', (t) => {
  const ver = spawnSync('tar', ['--version'], { encoding: 'utf8' });
  if (ver.status !== 0 || !ver.stdout.includes('GNU tar')) return t.skip('GNU tar not available');
  const dir = mkdtempSync(join(tmpdir(), 'spa-symtar-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dist = join(dir, 'dist'); mkdirSync(join(dist, 'assets', 'd'.repeat(80)), { recursive: true });
  const files = { 'index.html': '<html>v</html>', 'sw.js': 'sw', 'manifest.webmanifest': '{}', 'assets/app-A1b2C3d4.js': 'asset',
    [`assets/${'d'.repeat(80)}/${'f'.repeat(80)}.js`]: 'deep' };
  for (const [p, c] of Object.entries(files)) { mkdirSync(dirname(join(dist, p)), { recursive: true }); writeFileSync(join(dist, p), c); }
  // Same options as scripts/release.mjs in rhanka/stp-games PR 33 (ustar).
  // This machine's GNU tar adds atime/ctime records in pax mode, which the reader refuses by design.
  for (const format of ['ustar']) {
    const out = join(dir, `out-${format}.tar.gz`);
    const r = spawnSync('tar', ['--create', `--file=${out}`, '--use-compress-program=gzip -n -9', `--directory=${dist}`,
      `--format=${format}`, '--mtime=@1700000000', '--owner=0', '--group=0', '--numeric-owner', '--mode=644',
      '--no-recursion', '--null', '--verbatim-files-from', '--files-from=-'],
      { input: Object.keys(files).sort().map((p) => p + '\0').join(''), encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const parsed = parseTarGzip(readFileSync(out), site());
    assert.deepEqual(parsed.map((f) => f.path).sort(), Object.keys(files).sort());
    assert.equal(parsed.find((f) => f.path === 'index.html').bytes.toString(), '<html>v</html>');
  }
});

test('--resolve: the command connects to the given address and keeps the TLS name', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  let hello = null;                                  // first bytes of the handshake: no certificate, no key
  const server = createNetServer((s) => { s.on('error', () => {}); s.once('data', (d) => { hello ??= d; s.destroy(); child.kill(); }); });
  t.after(() => server.close());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const env = { ...process.env, COSIGN_BIN: cosignBin, SPA_S3_ENDPOINT: fx.s3Url, SPA_S3_REGION: 'test-region',
    SPA_S3_BUCKET: 'bucket', SPA_S3_ACCESS_KEY_ID: 'test-access-key', SPA_S3_SECRET_ACCESS_KEY: SECRET };
  // spawn, never spawnSync: the fake servers live in this process.
  const child = spawn(process.execPath, [join(here, '..', 'scripts', 'publish.mjs'), 'stp-games', digest,
    '--github-api-url', fx.ghUrl, '--public-base-url', `https://games.sent-tech.ca:${server.address().port}`,
    '--resolve', '127.0.0.1'], { env });
  let stderr = ''; child.stderr.on('data', (c) => { stderr += c; });
  await new Promise((r) => child.on('close', r));    // stopped at the handshake: it would try again for a minute
  assert.ok(hello?.includes('games.sent-tech.ca'), `no handshake received: ${stderr}`);
});

test('write access is required and an anonymous reader needs public objects', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  const publish = (entry) => publishApp(optsFor(fx, cosignBin, { digest, sites: [entry] }));
  const { writeAccess, ...missing } = site();
  await assert.rejects(publish(missing), /missing field writeAccess/);
  await assert.rejects(publish(site({ readAccess: 'unknown' })), /bad readAccess/);
  await assert.rejects(publish(site({ writeAccess: 'private' })), /must be public-read or none/);
  await assert.rejects(publish(site({ writeAccess: 'none' })), /anonymous site requires public-read/);
  assert.deepEqual(fx.puts, []);
});

test('authenticated readers can publish without sending any ACL header', async (t) => {
  const { fx, cosignBin, digest } = await setup(t, goodFiles());
  fx.state.rejectAcl = true;
  const receipt = await publishApp(optsFor(fx, cosignBin, {
    digest, sites: [site({ readAccess: 'authenticated', writeAccess: 'none' })],
  }));
  assert.equal(receipt.ok, true);
  assert.ok(fx.puts.length > goodFiles().length);
  for (const { key, headers } of fx.puts) assert.ok(!('x-amz-acl' in headers), key);
});

test('lock handover with a changed pointer stops before writing release artifacts', async (t) => {
  const { fx, opts } = await gamesCi(t);
  fx.state.changePointerOnLock = opts.app + '/publish.lock.json';
  await assert.rejects(publishApp(opts), /release pointer changed/);
  assert.ok(fx.puts.length > 0);
  assert.ok(fx.puts.every(({ key }) => key === fx.state.changePointerOnLock));
});

test('a return to a version signed before the move reads its signatures from the former owner', async (t) => {
  const [former, current] = repositories;
  const { opts, calls, api } = await gamesCi(t, { repository: current, signer: former });
  const served = opts.fetchFn;
  opts.fetchFn = async (url, init) => {
    if (url.startsWith(api + '/attestations/')) return new Response(null, { status: 404 });
    const owner = `https://api.github.com/users/${former.split('/')[0]}`;
    return served(url.startsWith(owner + '/attestations/') ? url.replace(owner, api) : url, init);
  };
  const receipt = await publishApp({ ...opts, expectedCommit: COMMIT });
  assert.ok(receipt.ok);
  assert.equal(calls.filter(({ url }) => url.startsWith(api + '/attestations/')).length, 2);
});
