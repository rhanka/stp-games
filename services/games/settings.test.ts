import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { listIn, settingsFrom } from './settings';
import { memoryStore } from './trial/store';

const folder = mkdtempSync(join(tmpdir(), 'games-'));
afterAll(() => rmSync(folder, { recursive: true }));
const LIST = join(folder, 'list');
const [ONE, TWO] = ['1', '2'].map((sign) => sign.repeat(43));
writeFileSync(LIST, `${ONE}\n${TWO}\n`);
const ON_LINE = { GAMES_S3_ENDPOINT: 'https://s3.test', GAMES_S3_REGION: 'here', GAMES_S3_BUCKET: 'games', GAMES_S3_KEY_ID: 'id', GAMES_S3_KEY: 'very secret', GAMES_ORIGIN: 'https://games.test', GAMES_FOLDER: '/data', GAMES_STOP_LIST: LIST };

it('takes each setting from its variable', () => {
  expect(settingsFrom({ ...ON_LINE, GAMES_WAY_BACK: 'monday' })).toMatchObject({ origin: 'https://games.test', port: 8080, host: '0.0.0.0', file: '/data/families.sqlite', wayBack: 'monday', trace: 365 });
  expect(settingsFrom({ ...ON_LINE, GAMES_TRACE_DAYS: '30' }).trace).toBe(30);
  expect(settingsFrom({ ...ON_LINE, GAMES_PORT: '9000', GAMES_HOST: '127.0.0.1' })).toMatchObject({ port: 9000, host: '127.0.0.1' });
});

it('starts nothing on line when one is missing, and names it without a value', () => {
  for (const name of Object.keys(ON_LINE)) for (const value of ['', undefined]) expect(() => settingsFrom({ ...ON_LINE, [name]: value }), name).toThrow(new Error(`Missing: ${name}`));
  for (const origin of ['https://games.test/', 'http://games.test', 'http://127.0.0.1:4175']) expect(() => settingsFrom({ ...ON_LINE, GAMES_ORIGIN: origin })).toThrow(new Error('GAMES_ORIGIN is not an origin in https'));
  for (const days of ['x', '0', '1.5', '366']) expect(() => settingsFrom({ ...ON_LINE, GAMES_TRACE_DAYS: days })).toThrow(new Error('GAMES_TRACE_DAYS is not a number of days, 365 at most'));
  for (const port of ['x', '0', '70000']) expect(() => settingsFrom({ ...ON_LINE, GAMES_PORT: port })).toThrow(new Error('GAMES_PORT is not a port'));
});

it('listens to this machine alone when it is told to be here, whatever the variables say', () => {
  const store = memoryStore();
  const listed = () => [];
  expect(settingsFrom(ON_LINE, { folder: '/here', port: 4175, listed, store: () => store })).toEqual({ origin: 'http://127.0.0.1:4175', port: 4175, host: '127.0.0.1', file: '/here/families.sqlite', wayBack: '', trace: 365, listed, store });
});

it('reads the list of those who can stop play at each question, and says nothing of what is in it', () => {
  const file = join(folder, 'other');
  const wrong = ['', ONE, `${ONE}\n${ONE}`, `${ONE}\nsomebody@mail.test`, `${ONE},${TWO}`, `nobody\n${ONE}\n${TWO}`, `${ONE}\nnobody`, 'nobody\nnobody', `${ONE}\n${TWO}x`, `${ONE}\n${TWO}\n`.repeat(114)];
  for (const text of wrong) {
    writeFileSync(file, text);
    expect(() => listIn(file), text).toThrow(new Error('GAMES_STOP_LIST is not a file with two different ids or more'));
  }
  expect(() => listIn(join(folder, 'none'))).toThrow('GAMES_STOP_LIST');
  writeFileSync(file, 'nobody\n');
  const listed = listIn(file);
  expect(listed()).toEqual([]);
  writeFileSync(file, `\n${ONE}\r\n${TWO}\n${ONE}\n`);
  expect(listed()).toEqual([ONE, TWO]);
  for (const text of wrong) {
    writeFileSync(file, text);
    expect(listed(), text).toEqual([]);
  }
  rmSync(file);
  expect(listed()).toEqual([]);
});
