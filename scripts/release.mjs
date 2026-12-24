// @ts-check
// Packs dist/ into release/, the files of one GitHub release: the archive, its manifest and their SHA-256 sums.
// Run `node scripts/release.mjs` after `npm run build`. It needs GNU tar. The same dist/ and commit give the same bytes.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * `immutable`: the name holds a hash of the content. `no-cache`: the browser asks the server before each use.
 * @typedef {'immutable' | 'no-cache'} CacheClass
 * `alone`: this version corrects a fault of security, so the site never goes back to one from before it. Absent otherwise, never false.
 * @typedef {{ version: string, commit: string, alone?: true, files: { path: string, size: number, sha256: string, cache: CacheClass }[] }} Manifest
 */

/** @param {Uint8Array} data */
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/**
 * Vite writes `assets/<name>-<hash>.<extension>`, and nothing else in that directory.
 * @param {string} path
 * @returns {CacheClass}
 */
export function cacheClass(path) {
  if (!path.startsWith('assets/')) return 'no-cache';
  if (!/^assets\/[^/]+-[\w-]{8}\.\w+$/.test(path)) throw new Error(`No hash in the name of ${path}`);
  return 'immutable';
}

/**
 * @param {string} directory
 * @param {string} version
 * @param {string} commit
 * @param {string} [alone] The input of the workflow, as text: empty when a tag starts it.
 * @returns {Manifest}
 */
export function describe(directory, version, commit, alone = '') {
  if (!['', 'false', 'true'].includes(alone)) throw new Error(`Not a yes or a no: ${alone}`);
  const paths = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      if (!entry.isFile()) throw new Error(`Not a regular file: ${path}`);
      return relative(directory, path);
    })
    .sort();
  for (const path of ['index.html', 'sw.js', 'manifest.webmanifest']) {
    if (!paths.includes(path)) throw new Error(`No ${path} in ${directory}`);
  }
  const files = paths.map((path) => {
    const data = readFileSync(join(directory, path));
    return { path, size: data.length, sha256: sha256(data), cache: cacheClass(path) };
  });
  return { version, commit, ...(alone === 'true' && { alone: true }), files };
}

/**
 * `date` is in seconds. It is the same for every file, but it has to change with the version: many servers derive the
 * ETag from the date and the size, and two versions of index.html or sw.js often have the same size.
 * @param {string} directory
 * @param {string} output
 * @param {Manifest} manifest
 * @param {number} date
 */
export function pack(directory, output, manifest, date) {
  mkdirSync(output); // fails on an existing directory: nothing old can slip into the release
  const name = `stp-games-${manifest.version}`;
  execFileSync(
    'tar',
    [
      '--create', `--file=${output}/${name}.tar.gz`, '--use-compress-program=gzip -n -9', `--directory=${directory}`,
      '--format=ustar', `--mtime=@${date}`, '--owner=0', '--group=0', '--numeric-owner', '--mode=644',
      '--no-recursion', '--null', '--verbatim-files-from', '--files-from=-',
    ],
    { input: manifest.files.map(({ path }) => `${path}\0`).join(''), stdio: ['pipe', 'inherit', 'inherit'] },
  );
  writeFileSync(`${output}/${name}.manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  const sums = [`${name}.manifest.json`, `${name}.tar.gz`].map((file) => `${sha256(readFileSync(join(output, file)))}  ${file}\n`);
  writeFileSync(`${output}/SHA256SUMS`, sums.join(''));
}

if (process.argv[1] === import.meta.filename) {
  const root = join(import.meta.dirname, '..');
  /** @param {string[]} args */
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  // These files are copied as they are: one that looks hashed would be cached for a year.
  if (existsSync(join(root, 'public/assets'))) throw new Error('public/assets would mix with the hashed files of the build');
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const manifest = describe(join(root, 'dist'), version, git('rev-parse', 'HEAD'), process.env.ALONE);
  pack(join(root, 'dist'), join(root, 'release'), manifest, Number(git('show', '--no-patch', '--format=%ct', 'HEAD')));
}
