import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { site } from './site.mjs';

let root: string;
beforeEach(() => (root = mkdtempSync(join(tmpdir(), 'stp-games-site-'))));
afterEach(() => rmSync(root, { recursive: true }));

function build(name: string, commit: string, { text = 'Jeux', code = 'code', version = createHash('sha256').update(commit).digest('hex').slice(0, 12), worker = '' } = {}) {
  const directory = join(root, name);
  mkdirSync(join(directory, 'assets'), { recursive: true });
  const page = `<meta name="version" content="${commit}">\n<h1>${text}</h1>`;
  const files = {
    'index.html': page, 'manifest.webmanifest': '{}', 'assets/index-B1a_-9zQ.js': code,
    'sw.js': `const VERSION = '${version}';\nconst FILES = ["sha256-${createHash('sha256').update(page).digest('base64')}"];${worker}`,
  };
  for (const [file, content] of Object.entries(files)) writeFileSync(join(directory, file), content);
  return site(directory);
}

it('is the same for two commits of the same site, and for no other site', () => {
  const first = build('a', 'ff7cf8e 1798044177');
  expect(first).toMatch(/^[0-9a-f]{64}$/);
  expect(build('b', '75c7a93 1798039000')).toBe(first);
  expect(build('c', 'ff7cf8e 1798044177', { code: 'other' })).not.toBe(first);
  expect(build('d', 'ff7cf8e 1798044177', { text: 'Games' })).not.toBe(first);
  expect(build('e', 'ff7cf8e 1798044177', { worker: 'more()' })).not.toBe(first);
});

it('refuses a page or a worker that it does not know', () => {
  expect(() => build('a', 'no version')).toThrow('Expected once');
  expect(() => build('b', 'ff7cf8e 1798044177', { version: '' })).toThrow('Expected once');
});
