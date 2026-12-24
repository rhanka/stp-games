// The lists of recorded sentences that the site publishes, with their files.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import type { Recordings } from '../../voice/speech';
import { RECORDED, speechOf } from './speech';

const PLACE = { hold: () => null, release: () => {} };
const FOLDER = 'public/voice';
afterEach(() => { vi.unstubAllGlobals(); });

it('asks for a list only for a game that has one, and survives a device that refuses its speech', async () => {
  const fetched = vi.fn(async (_: string) => { throw new Error('No network'); });
  vi.stubGlobal('fetch', fetched);
  vi.stubGlobal('window', { get speechSynthesis() { throw new Error('Refused'); } });
  expect(speechOf('dames', PLACE)).toBeUndefined();
  expect(fetched).not.toHaveBeenCalled();
  expect(speechOf('ecris-et-hop', PLACE)?.getVoices()).toEqual([]);
  expect(fetched.mock.calls.map(([path]) => path)).toEqual(['./voice/lists/ecris-et-hop.fr.json']);
});

it('has a list for each game and language that asks for one, and every file under the name of its content', () => {
  const lists = Object.entries(RECORDED).flatMap(([game, languages]) => languages.map((language) => `${game}.${language}.json`));
  expect(readdirSync(`${FOLDER}/lists`).sort()).toEqual(lists.sort());
  const named = new Set<string>();
  for (const list of lists) {
    const { version, voices } = JSON.parse(readFileSync(`${FOLDER}/lists/${list}`, 'utf8')) as Recordings;
    expect(version).toBe(1);
    for (const name of Object.values(voices).flatMap((voice) => Object.values(voice))) named.add(`${name}.mp3`);
  }
  expect(readdirSync(FOLDER).filter((name) => name !== 'lists').sort()).toEqual([...named].sort());
  for (const name of named) {
    expect(existsSync(`${FOLDER}/${name}`)).toBe(true);
    expect(name).toBe(`${createHash('sha256').update(readFileSync(`${FOLDER}/${name}`)).digest('hex').slice(0, 16)}.mp3`);
  }
});
