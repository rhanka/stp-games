import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cacheClass, checkPublicAssets, checkVoiceBank, describe as describeFiles, pack } from './release.mjs';
import { servedPath } from '../src/voice/hop';

const commit = '0123456789abcdef0123456789abcdef01234567';
const files: Record<string, string> = {
  'index.html': 'page',
  'sw.js': 'worker',
  'manifest.webmanifest': '{}',
  'icons/icon.svg': '<svg/>',
  'assets/index-B1a_-9zQ.js': 'code',
  'assets/index-abcdEF12.css': 'style',
};

let root: string;
beforeEach(() => (root = mkdtempSync(join(tmpdir(), 'stp-games-release-'))));
afterEach(() => rmSync(root, { recursive: true }));

function write(directory: string, paths: string[], date: number, mode: number) {
  for (const path of paths) {
    const file = join(root, directory, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, files[path]);
    utimesSync(file, date, date);
    chmodSync(file, mode);
  }
  return join(root, directory);
}

it('gives a long cache to hashed files and the versioned voice bank', () => {
  expect(cacheClass('assets/index-B1a_-9zQ.js')).toBe('immutable');
  expect(cacheClass(`${servedPath}/manifest.json`)).toBe('immutable');
  expect(cacheClass(`${servedPath}/lea.~@_123-FR.mp3`)).toBe('immutable');
  for (const path of ['index.html', 'sw.js', 'manifest.webmanifest', 'icons/icon-512.png', 'icons/icon-abcdefgh.png']) {
    expect(cacheClass(path)).toBe('no-cache');
  }
  expect(() => cacheClass('assets/index.js')).toThrow('No hash');
});

it('allows only the versioned bank under public/assets', () => {
  const directory = join(root, 'public');
  const bank = join(directory, servedPath);
  mkdirSync(bank, { recursive: true });
  writeFileSync(join(bank, 'clip.mp3'), 'speech');
  writeFileSync(join(bank, 'manifest.json'), '{}');
  expect(() => checkPublicAssets(directory)).not.toThrow();
  for (const path of ['assets/index-B1a_-9zQ.js', 'assets/voice/elsewhere.mp3', `${servedPath}/Léa.mp3`, `${servedPath}/notes.txt`]) {
    const file = join(directory, path);
    writeFileSync(file, 'unexpected');
    expect(() => checkPublicAssets(directory)).toThrow(`public/${path}`);
    rmSync(file);
  }
  const link = join(bank, 'linked.mp3');
  symlinkSync(join(bank, 'clip.mp3'), link);
  expect(() => checkPublicAssets(directory)).toThrow('linked.mp3');
  rmSync(join(directory, 'assets'), { recursive: true });
  symlinkSync(join(root, 'absent'), join(directory, 'assets'));
  expect(() => checkPublicAssets(directory)).toThrow('public/assets must be a directory');
});

it('requires the exact voice inventory in the packaged build', () => {
  const directory = write('dist', Object.keys(files), 1, 0o644);
  const bank = join(directory, servedPath);
  mkdirSync(bank, { recursive: true });
  writeFileSync(join(bank, 'manifest.json'), JSON.stringify({ servedPath, clips: [{ files: { lea: 'clip.mp3' } }] }));
  const check = () => checkVoiceBank(directory, describeFiles(directory, '1.2.3', commit).files);
  expect(check).toThrow('Missing voice files');
  writeFileSync(join(bank, 'clip.mp3'), 'speech');
  expect(check).not.toThrow();
  writeFileSync(join(bank, 'extra.mp3'), 'extra');
  expect(check).toThrow('Unexpected or empty voice file');
});

it('lists every file, sorted, with its size and hash', () => {
  const manifest = describeFiles(write('dist', Object.keys(files), 1, 0o644), '1.2.3', commit);
  expect(manifest).toMatchObject({ version: '1.2.3', commit });
  expect(manifest.files.map(({ path }) => path)).toEqual(Object.keys(files).sort());
  expect(manifest.files.find(({ path }) => path === 'manifest.webmanifest')).toEqual({
    path: 'manifest.webmanifest', size: 2, sha256: '44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a', cache: 'no-cache',
  });
});

it('refuses an incomplete build and anything but regular files', () => {
  expect(() => describeFiles(write('partial', ['index.html', 'sw.js'], 1, 0o644), '1.2.3', commit)).toThrow('manifest.webmanifest');
  const linked = write('linked', Object.keys(files), 1, 0o644);
  symlinkSync('/etc/hostname', join(linked, 'link'));
  expect(() => describeFiles(linked, '1.2.3', commit)).toThrow('Not a regular file');
});

const gnuTar = execFileSync('tar', ['--version'], { encoding: 'utf8' }).includes('GNU tar');
it.skipIf(!gnuTar)('gives the same bytes whatever the order, the dates and the modes on disk', () => {
  const paths = Object.keys(files);
  const make = (name: string, directory: string) => {
    pack(directory, join(root, name), describeFiles(directory, '1.2.3', commit), 1_700_000_000);
    return join(root, name);
  };
  const first = make('first', write('a', paths, 1000, 0o644));
  const second = make('second', write('b', paths.toReversed(), 2000, 0o600));
  for (const file of ['stp-games-1.2.3.tar.gz', 'stp-games-1.2.3.manifest.json', 'SHA256SUMS']) {
    expect(readFileSync(join(second, file)).equals(readFileSync(join(first, file))), file).toBe(true);
  }

  execFileSync('sha256sum', ['--check', '--status', 'SHA256SUMS'], { cwd: first });
  const list = execFileSync('tar', ['--utc', '--numeric-owner', '-tvzf', resolve(first, 'stp-games-1.2.3.tar.gz')], { encoding: 'utf8' });
  const lines = list.trim().split('\n').map((line) => line.split(/\s+/));
  expect(lines.map((line) => line[5])).toEqual(paths.toSorted());
  for (const [mode, owner, , day, time] of lines) expect([mode, owner, day, time]).toEqual(['-rw-r--r--', '0/0', '2023-11-14', '22:13']);

  expect(() => make('first', join(root, 'a'))).toThrow('EEXIST');
});
