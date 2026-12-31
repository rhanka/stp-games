import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { appIds } from './apps';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'stp-games-apps-'));
  mkdirSync(join(root, 'android'), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const write = (text: string) => writeFileSync(join(root, 'android/games.json'), text);

it('reads the ids of the apps from the one data file', () => {
  write(JSON.stringify({ site: 'https://games.sent-tech.ca', games: [{ id: 'flipper' }, { id: 'la-barque-coincee' }] }));
  expect(appIds(root)).toEqual(['flipper', 'la-barque-coincee']);
});

it('refuses a missing, unreadable or malformed data file', () => {
  expect(() => appIds(root)).toThrow('missing');
  write('not json');
  expect(() => appIds(root)).toThrow('not valid JSON');
  write(JSON.stringify({ site: 'https://games.sent-tech.ca' }));
  expect(() => appIds(root)).toThrow('no games array');
  write(JSON.stringify({ games: [{ id: 'Flipper' }] }));
  expect(() => appIds(root)).toThrow('bad id');
  write(JSON.stringify({ games: [{ id: 'flipper' }, {}] }));
  expect(() => appIds(root)).toThrow('bad id');
});
