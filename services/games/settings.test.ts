import { expect, it } from 'vitest';
import { settingsFrom } from './settings';
import { memoryStore } from './trial/store';

const BUCKET = { GAMES_S3_ENDPOINT: 'https://s3.test', GAMES_S3_REGION: 'here', GAMES_S3_BUCKET: 'games', GAMES_S3_KEY_ID: 'id', GAMES_S3_KEY: 'very secret' };
const ON_LINE = { ...BUCKET, GAMES_ORIGIN: 'https://games.test', GAMES_FOLDER: '/data', GAMES_HOST: '0.0.0.0' };
const store = memoryStore();
const local = { folder: '/here', origin: 'http://127.0.0.1:4175', port: 4175, store: () => store };

it('takes each setting from its variable', () => {
  expect(settingsFrom({ ...ON_LINE, GAMES_WAY_BACK: 'monday' })).toMatchObject({ origin: 'https://games.test', port: 8080, host: '0.0.0.0', file: '/data/families.sqlite', wayBack: 'monday' });
  expect(settingsFrom({}, local)).toEqual({ origin: local.origin, port: 4175, host: '127.0.0.1', file: '/here/families.sqlite', wayBack: '', store });
});

it('names what is missing, and never a value', () => {
  for (const name of Object.keys(ON_LINE).filter((one) => one !== 'GAMES_HOST')) expect(() => settingsFrom({ ...ON_LINE, [name]: '' }), name).toThrow(new Error(`Missing: ${name}`));
  expect(() => settingsFrom({ GAMES_S3_KEY: 'very secret' }, local)).toThrow(new Error('Missing: GAMES_S3_ENDPOINT')); // copies that nobody would look for in a folder
  expect(() => settingsFrom({ ...ON_LINE, GAMES_ORIGIN: 'https://games.test/' })).toThrow(new Error('GAMES_ORIGIN is not an origin'));
  expect(() => settingsFrom({ ...ON_LINE, GAMES_PORT: 'x' })).toThrow(new Error('GAMES_PORT is not a port'));
});
