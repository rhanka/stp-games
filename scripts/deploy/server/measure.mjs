// Prepare with Node, then run the verifier alone with the container's heap limit.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, mkdirSync, mkdtempSync, readFileSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { describe, pack } from '../../release.mjs';
import { archiveLimits, look } from '../publisher/release-check/check.mjs';
import { policy, world } from '../publisher/tests/fake-signing.mjs';

const [, , mode, work] = process.argv;
const { maxArchiveBytes, maxTotalBytes, maxFiles } = archiveLimits;
const mib = 1024 ** 2;
const versions = ['0.0.1', '0.0.2'];
const time = 1_800_000_000;
const prefix = version => join(work, version, 'stp-games-' + version);
const hashFile = async path => {
  const sum = createHash('sha256');
  for await (const part of createReadStream(path)) sum.update(part);
  return sum.digest('hex');
};
if (mode === 'prepare') {
  mkdirSync(work, { recursive: true });
  const dist = mkdtempSync(join(work, 'fixture-'));
  writeFileSync(join(dist, 'index.html'), 'x');
  writeFileSync(join(dist, 'sw.js'), '');
  writeFileSync(join(dist, 'manifest.webmanifest'), '');
  writeFileSync(join(dist, 'game.car'), randomBytes(Math.floor(63.8 * mib)));
  writeFileSync(join(dist, 'padding.car'), Buffer.alloc(maxTotalBytes - statSync(join(dist, 'game.car')).size - 1));
  for (let i = 5; i < maxFiles; i++) writeFileSync(join(dist, 'f-' + i + '.txt'), '');
  for (const [index, version] of versions.entries()) {
    const manifest = describe(dist, version, 'fixture');
    pack(dist, join(work, version), manifest, time + index);
    const archive = prefix(version) + '.tar.gz';
    const gzip = statSync(archive).size;
    assert.ok(gzip < maxArchiveBytes && gzip > maxArchiveBytes - mib);
    // Trailing gzip padding brings the transport to exactly the byte cap.
    truncateSync(archive, maxArchiveBytes);
    assert.equal(manifest.files.length, maxFiles);
    assert.equal(manifest.files.reduce((total, file) => total + file.size, 0), maxTotalBytes);
    console.log(version, { gzip, archive: maxArchiveBytes, unpacked: maxTotalBytes, files: maxFiles });
  }
} else {
  assert.equal(mode, 'verify');
  const { signDigests, logs, authorities } = world();
  const objects = new Map();
  const digests = [];
  for (const [index, version] of versions.entries()) {
    const archive = prefix(version) + '.tar.gz', manifest = prefix(version) + '.manifest.json';
    const digest = await hashFile(archive);
    digests.push(digest);
    const path = '/releases/' + digest + '/';
    const name = 'stp-games-' + version;
    objects.set(path + name + '.tar.gz', () => Readable.toWeb(createReadStream(archive)));
    objects.set(path + name + '.manifest.json', () => readFileSync(manifest));
    const bundle = signDigests({ [name + '.tar.gz']: digest, [name + '.manifest.json']: await hashFile(manifest) }, time + index);
    objects.set(path + 'bundle.json', () => JSON.stringify(bundle));
  }
  objects.set('/release.txt', () => digests.toReversed().join('\n') + '\n');
  globalThis.fetch = async url => new Response(objects.get(new URL(url).pathname)());
  const target = mkdtempSync(join(work, 'site-'));
  const trust = { ...policy, logs, authorities, bucket: 'https://fixture.invalid', patienceSeconds: 60, notBefore: '2023-01-01' };
  await look(target, trust);
  await look(target, trust);
  assert.equal(JSON.parse(readFileSync(join(target, 'current/about.json'))).digest, digests[1]);
  assert.equal(JSON.parse(readFileSync(join(target, 'current/former/about.json'))).digest, digests[0]);
  console.log('Verifier peak RSS:', process.resourceUsage().maxRSS, 'KiB');
}
