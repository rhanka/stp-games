import { expect, it } from 'vitest';
import { settingsFrom } from './settings';
import { memoryStore } from './trial/store';

const ON_LINE = { GAMES_S3_ENDPOINT: 'https://s3.test', GAMES_S3_REGION: 'here', GAMES_S3_BUCKET: 'games', GAMES_S3_KEY_ID: 'id', GAMES_S3_KEY: 'very secret', GAMES_ORIGIN: 'https://games.test', GAMES_FOLDER: '/data' };

it('takes each setting from its variable', () => {
  expect(settingsFrom({ ...ON_LINE, GAMES_WAY_BACK: 'monday' })).toMatchObject({ origin: 'https://games.test', port: 8080, host: '0.0.0.0', file: '/data/families.sqlite', wayBack: 'monday' });
  expect(settingsFrom({ ...ON_LINE, GAMES_PORT: '9000', GAMES_HOST: '127.0.0.1' })).toMatchObject({ port: 9000, host: '127.0.0.1' });
});

it('starts nothing on line when one is missing, and names it without a value', () => {
  for (const name of Object.keys(ON_LINE)) for (const value of ['', undefined]) expect(() => settingsFrom({ ...ON_LINE, [name]: value }), name).toThrow(new Error(`Missing: ${name}`));
  for (const origin of ['https://games.test/', 'http://games.test', 'http://127.0.0.1:4175']) expect(() => settingsFrom({ ...ON_LINE, GAMES_ORIGIN: origin })).toThrow(new Error('GAMES_ORIGIN is not an origin in https'));
  for (const port of ['x', '0', '70000']) expect(() => settingsFrom({ ...ON_LINE, GAMES_PORT: port })).toThrow(new Error('GAMES_PORT is not a port'));
});

it('listens to this machine alone when it is told to be here, whatever the variables say', () => {
  const store = memoryStore();
  expect(settingsFrom(ON_LINE, { folder: '/here', port: 4175, store: () => store })).toEqual({ origin: 'http://127.0.0.1:4175', port: 4175, host: '127.0.0.1', file: '/here/families.sqlite', wayBack: '', store });
});
