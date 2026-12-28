import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { test } from 'node:test';
import { CONTENT_TYPES } from '../scripts/publish.mjs';

test('audio, provenance and game archives have the public content types', () => {
  assert.equal(CONTENT_TYPES['.flac'], 'audio/flac');
  assert.equal(CONTENT_TYPES['.mp3'], 'audio/mpeg');
  assert.equal(CONTENT_TYPES['.md'], 'text/plain; charset=utf-8');
  assert.equal(CONTENT_TYPES['.car'], 'application/octet-stream');
});

for (const directory of ['public', process.env.DEPLOY_BUILD_DIR ?? 'dist']) {
  test(`every file in ${directory} has a publishable extension`, () => {
    const files = readdirSync(resolve(directory), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile());
    assert.ok(files.length, `Expected files in ${directory}`);
    const unknown = files.filter(({ name }) => !Object.hasOwn(CONTENT_TYPES, extname(name).toLowerCase()));
    assert.deepEqual(unknown.map(({ name, parentPath }) => resolve(parentPath, name)).sort(), []);
  });
}
