// @ts-check
// Says which site is in dist/, whatever its commit: `Site <SHA-256>`, on one line. Run `node scripts/site.mjs` after `npm run build`.
// Two commits with the same tree give the same line. e2e/proof.ts reads it in the logs of CI, to compare what CI played with what is released.
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe } from './release.mjs';

/** @param {string} directory */
export function site(directory) {
  /** @param {string | Uint8Array} data @param {'hex' | 'base64'} [form] */
  const sha256 = (data, form = 'hex') => createHash('sha256').update(data).digest(form);
  /** @param {string} text @param {string | RegExp} part The one place that may change with the commit. */
  const without = (text, part) => {
    if (text.split(part).length !== 2) throw new Error(`Expected once: ${part}`);
    return text.replace(part, '');
  };
  const page = readFileSync(join(directory, 'index.html'), 'utf8');
  // The page holds the commit and its time (src/pwa/version.ts); the worker holds the hash of the page, and of the whole.
  /** @type {Record<string, string>} */
  const changed = {
    'index.html': without(page, /<meta name="version" content="[0-9a-f]{7} \d+">/),
    'sw.js': without(without(readFileSync(join(directory, 'sw.js'), 'utf8'), /const VERSION = '[0-9a-f]{12}';/), `sha256-${sha256(page, 'base64')}`),
  };
  const { files } = describe(directory, '', '');
  return sha256(files.map((file) => `${hashOf(file)}  ${file.path}\n`).join(''));
  /** @param {{ path: string, sha256: string }} file */
  function hashOf(file) {
    return file.path in changed ? sha256(changed[file.path]) : file.sha256;
  }
}

if (process.argv[1] === import.meta.filename) {
  const found = site(join(import.meta.dirname, '../dist'));
  console.log(`Site ${found}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `site=${found}\n`);
}
