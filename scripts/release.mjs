// @ts-check
// Packs dist/ into release/, the files of one GitHub release: the archive, its manifest and their SHA-256 sums.
// Run `node scripts/release.mjs` after `npm run build`. It needs GNU tar. The same dist/ and commit give the same bytes.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * `immutable`: the name holds a content hash or belongs to the versioned voice bank. `no-cache`: the browser asks the server before each use.
 * @typedef {'immutable' | 'no-cache'} CacheClass
 * @typedef {{ version: string, commit: string, files: { path: string, size: number, sha256: string, cache: CacheClass }[] }} Manifest
 */

/** @param {Uint8Array} data */
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const voiceBank = 'assets/voice/ecris-et-hop/fr/v1';
const voiceManifest = `${voiceBank}/manifest.json`;
const clipName = /^[a-zA-Z0-9._~@-]+\.mp3$/;
const isVoiceFile = (/** @type {string} */ path) => path === voiceManifest
  || (path.startsWith(`${voiceBank}/`) && clipName.test(path.slice(voiceBank.length + 1)));

/** Public assets are copied verbatim by Vite. Only the versioned voice bank can share the hashed assets directory.
 * @param {string} directory
 */
export function checkPublicAssets(directory) {
  const assets = join(directory, 'assets');
  const stat = lstatSync(assets, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isDirectory()) throw new Error('public/assets must be a directory');
  for (const entry of readdirSync(assets, { recursive: true, withFileTypes: true })) {
    const path = relative(directory, join(entry.parentPath, entry.name));
    if (entry.isDirectory() ? path === voiceBank || voiceBank.startsWith(`${path}/`) : entry.isFile() && isVoiceFile(path)) continue;
    throw new Error(`public/${path} would mix with the hashed files of the build`);
  }
}

/**
 * Vite writes `assets/<name>-<hash>.<extension>` beside the voice bank.
 * @param {string} path
 * @returns {CacheClass}
 */
export function cacheClass(path) {
  if (!path.startsWith('assets/')) return 'no-cache';
  if (isVoiceFile(path)) return 'immutable';
  if (!/^assets\/[^/]+-[\w-]{8}\.\w+$/.test(path)) throw new Error(`No hash in the name of ${path}`);
  return 'immutable';
}

/**
 * @param {string} directory
 * @param {string} version
 * @param {string} commit
 * @returns {Manifest}
 */
export function describe(directory, version, commit) {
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
  return { version, commit, files };
}

/** @param {string} directory
 * @param {Manifest['files']} files
 */
export function checkVoiceBank(directory, files) {
  const { servedPath, clips } = JSON.parse(readFileSync(join(directory, voiceManifest), 'utf8'));
  if (servedPath !== voiceBank) throw new Error(`Wrong servedPath in ${voiceManifest}`);
  const names = clips.flatMap((/** @type {{ files: Record<string, string> }} */ clip) => Object.values(clip.files));
  if (!names.length || names.some((/** @type {string} */ name) => !clipName.test(name)) || new Set(names).size !== names.length) {
    throw new Error(`Invalid clip inventory in ${voiceManifest}`);
  }
  const expected = new Set([voiceManifest, ...names.map((/** @type {string} */ name) => `${voiceBank}/${name}`)]);
  for (const { path, size } of files.filter(({ path }) => path.startsWith(`${voiceBank}/`))) {
    if (!expected.delete(path) || size === 0) throw new Error(`Unexpected or empty voice file: ${path}`);
  }
  if (expected.size) throw new Error(`Missing voice files: ${[...expected].join(', ')}`);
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
  checkPublicAssets(join(root, 'public'));
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const manifest = describe(join(root, 'dist'), version, git('rev-parse', 'HEAD'));
  checkVoiceBank(join(root, 'dist'), manifest.files);
  pack(join(root, 'dist'), join(root, 'release'), manifest, Number(git('show', '--no-patch', '--format=%ct', 'HEAD')));
}
