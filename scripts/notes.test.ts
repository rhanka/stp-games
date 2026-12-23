import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readNotes } from './notes.mjs';

const root = join(import.meta.dirname, '..');
const releases = join(root, 'docs/releases');

let directory: string;
beforeEach(() => (directory = mkdtempSync(join(tmpdir(), 'stp-games-notes-'))));
afterEach(() => rmSync(directory, { recursive: true }));

const read = (text: string) => {
  writeFileSync(join(directory, '1.2.3.md'), text);
  return readNotes(directory, '1.2.3');
};

it('gives the three lines as they are', () => {
  const text = 'A new game: `$(id)` "quoted".\nOpen it.\nSaved data: no change.';
  expect(read(`${text}\n`)).toBe(text);
  expect(read(text)).toBe(text);
});

it.each(['', 'one\n', 'one\ntwo\n', 'one\ntwo\n\n', 'one\n\nthree\n', 'one\n  \nthree\n', 'one\ntwo\nthree\nfour\n', 'one\ntwo\nthree\n\n'])('refuses %j', (text) => {
  expect(() => read(text)).toThrow('three lines');
});

it('refuses a missing file, a control character and what is not a version', () => {
  expect(() => readNotes(directory, '1.2.4')).toThrow('docs/releases/1.2.4.md cannot be read');
  expect(() => read('one\r\ntwo\r\nthree\r\n')).toThrow('control character');
  expect(() => readNotes(directory, '../1.2.3')).toThrow('Not a version');
});

it('stops the workflow when the lines are missing, and writes nothing', () => {
  const output = join(directory, 'output');
  const run = (VERSION: string) => execFileSync('node', [join(root, 'scripts/notes.mjs')], { env: { ...process.env, VERSION, GITHUB_OUTPUT: output }, stdio: 'pipe' });
  expect(() => run('0.0.0')).toThrow();
  expect(existsSync(output)).toBe(false);
});

/** What waits for a version number: next-<id>.md for a new game or a directory of the shell, next-<name>.md for a change of games that are named in its first line. */
const waiting = (file: string) => /^next-(.+)\.md$/.exec(file)?.[1];

/** Titles of the games, as their texts write them. */
const titles = readdirSync(join(root, 'src/games')).flatMap((id) => {
  const file = join(root, 'src/games', id, 'texts.ts');
  return existsSync(file) ? /^ +title: '([^']+)'/m.exec(readFileSync(file, 'utf8'))?.slice(1) ?? [] : [];
});

it('the lines that wait for a version number are ready to take one, and are never released without it', () => {
  for (const file of readdirSync(releases)) {
    const name = waiting(file);
    if (!name) continue;
    expect(name, file).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    const lines = readFileSync(join(releases, file), 'utf8');
    expect(() => read(lines), file).not.toThrow();
    const [change] = lines.split('\n');
    expect(['src/games', 'src/shell'].some((home) => existsSync(join(root, home, name))) || titles.some((title) => change.includes(title)), file).toBe(true);
    expect(() => readNotes(releases, `next-${name}`), file).toThrow('Not a version');
  }
});

it('every version after 0.4.0 has its lines, before it reaches main', () => {
  const files = existsSync(releases) ? readdirSync(releases).filter((file) => !waiting(file)) : [];
  const versions = files.map((file) => /^(\d+\.\d+\.\d+)\.md$/.exec(file)?.[1] ?? file);
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  // Released by the workflow that did not read these files yet.
  if (version !== '0.4.0') versions.push(version);
  for (const each of versions) expect(() => readNotes(releases, each), each).not.toThrow();
});
