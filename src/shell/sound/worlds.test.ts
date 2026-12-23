import { expect, it } from 'vitest';
import { WORLDS } from '../../audio/worlds/testing';
import { modules } from '../build/modules';
import { worldOf } from './worlds';
import source from './worlds.ts?raw';

it('gives a game a music that exists, and none to a game that is not listed', () => {
  const ids = Object.keys(import.meta.glob('../../games/*/index.ts')).map((path) => path.split('/').at(-2)!);
  const listed = ids.filter((id) => worldOf(id));
  expect(listed).toEqual(expect.arrayContaining(['dames', 'echecs', 'flipper', 'petit-saut']));
  for (const id of listed) expect(WORLDS[worldOf(id)!].id).toBe(worldOf(id));
  for (const id of ['nowhere', 'constructor']) expect(worldOf(id)).toBeUndefined();
});

it('gives a place its own music when it has a line, and the music of the game when it has none', () => {
  expect(worldOf('petit-saut', 'marche')).toBe('fanfare');
  for (const place of [undefined, 'jardin', 'nowhere', 'constructor']) expect(worldOf('petit-saut', place)).toBe(worldOf('petit-saut'));
  expect(worldOf('nowhere', 'marche')).toBeUndefined();
});

it('names only games and places that exist, in lines that all have a music', () => {
  const lines = [...source.matchAll(/^ {2}'?([a-z0-9-]+)(?:\/([a-z0-9-]+))?'?: '([a-z-]+)'/gm)];
  expect(lines.length).toBeGreaterThan(20);
  for (const [line, id, place, music] of lines) {
    const options = Object.values(modules[id]?.meta.options ?? {}).flatMap(({ choices }) => choices.map(({ value }) => value));
    expect(modules[id], line).toBeDefined();
    if (place) expect(options, line).toContain(place);
    expect(WORLDS, line).toHaveProperty(music);
  }
});
