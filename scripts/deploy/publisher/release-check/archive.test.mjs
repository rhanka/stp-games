// Guards of the verifier's tar reader: every refused shape stays refused.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { parseManifest, parseTarGzip } from './archive.mjs';

const limits = { maxArchiveBytes: 10 * 1024 ** 2, maxTotalBytes: 1024, maxFiles: 3 };
const header = (path, size, type = '0') => {
  const head = Buffer.alloc(512), octal = (n, w) => n.toString(8).padStart(w, '0');
  head.write(path, 0);
  head.write(octal(size, 11), 124);
  head.write(octal(1_800_000_000, 11), 136);
  head.write(type, 156);
  head.write('ustar', 257);
  head.fill(32, 148, 156);
  head.write(octal(head.reduce((sum, byte) => sum + byte, 0), 6) + '\0 ', 148);
  return head;
};
const file = (path, text) => {
  const body = Buffer.from(text);
  return Buffer.concat([header(path, body.length), body, Buffer.alloc((512 - body.length % 512) % 512)]);
};
const bundle = (...parts) => gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));

test('a well-formed archive parses', () => {
  const files = parseTarGzip(bundle(file('index.html', 'hi'), file('ok.txt', 'x')), limits);
  assert.deepEqual(files.map(f => f.path), ['index.html', 'ok.txt']);
});

test('duplicate path is refused', () => {
  assert.throws(() => parseTarGzip(bundle(file('index.html', 'a'), file('index.html', 'b')), limits),
    /duplicate path index\.html/);
});

test('header sum mismatch is refused', () => {
  const entry = Buffer.from(file('index.html', 'hi'));
  entry[10] = 88; // change the name after the checksum was computed
  assert.throws(() => parseTarGzip(bundle(entry), limits), /header checksum mismatch/);
});

test('file count over the limit is refused', () => {
  const archive = bundle(file('index.html', 'a'), file('a.txt', 'a'), file('b.txt', 'a'), file('c.txt', 'a'));
  assert.throws(() => parseTarGzip(archive, limits), /file count exceeds the limit/);
});

test('total size over the limit is refused', () => {
  const archive = bundle(file('index.html', 'x'.repeat(2000)));
  assert.throws(() => parseTarGzip(archive, limits), /total size exceeds the limit/);
});

test('missing end blocks are refused', () => {
  const archive = gzipSync(file('index.html', 'hi'));
  assert.throws(() => parseTarGzip(archive, limits), /missing end blocks/);
});

test('truncated file data is refused', () => {
  const partial = Buffer.concat([header('index.html', 600), Buffer.from('short')]);
  assert.throws(() => parseTarGzip(gzipSync(partial), limits), /truncated file data/);
});

test('the Digital Asset Links file is the one hidden path allowed through', () => {
  const files = parseTarGzip(bundle(file('index.html', 'hi'), file('.well-known/assetlinks.json', '[]')), limits);
  assert.deepEqual(files.map((f) => f.path), ['index.html', '.well-known/assetlinks.json']);
  const withPrefix = parseTarGzip(bundle(file('index.html', 'hi'), file('./.well-known/assetlinks.json', '[]')), limits);
  assert.deepEqual(withPrefix.map((f) => f.path), ['index.html', '.well-known/assetlinks.json']);
});

test('the neighbours of the Digital Asset Links file stay refused', () => {
  const dir = (path) => header(path, 0, '5');
  const refused = (...entries) =>
    assert.throws(() => parseTarGzip(bundle(file('index.html', 'hi'), ...entries), limits), /hidden file refused/);
  refused(file('.well-known/x', 'x'));
  refused(file('.well-known/assetlinks.json/x', 'x'));
  refused(file('a/.well-known/assetlinks.json', 'x'));
  refused(file('.WELL-KNOWN/assetlinks.json', 'x'));
  refused(dir('.well-known/')); // the folder itself is not excepted
  refused(dir('.well-known/assetlinks.json')); // nor the same name as a directory
});

test('the manifest allows the Digital Asset Links file and refuses its neighbours', () => {
  const entry = (path) => ({ path, size: 1, sha256: 'a'.repeat(64), cache: 'no-cache' });
  const manifest = (files) => ({ version: '1.0.0', commit: 'abc123', files });
  assert.doesNotThrow(() => parseManifest(manifest([entry('index.html'), entry('.well-known/assetlinks.json')])));
  assert.throws(() => parseManifest(manifest([entry('index.html'), entry('.well-known/x')])), /hidden file refused/);
  assert.throws(() => parseManifest(manifest([entry('index.html'), entry('a/.well-known/assetlinks.json')])), /hidden file refused/);
});
