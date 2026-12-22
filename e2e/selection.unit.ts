import { expect, test } from 'vitest';
import { seedOf } from './seed';
import { idsIn3D } from './catalogue';
import { FIXED, FIXED_3D, GAMES_PER_SHARD, MAX_SHARDS, requested, select, split } from './selection';

const ids = ['aligne-4', 'briques', 'cascade', 'paires', 'serpent'];

test('a pull request plays its games and the fixed set', () => {
  const { games, reason } = select(ids, ['src/games/cascade/rules.ts', 'src/games/removed/index.ts', 'README.md']);
  expect(games).toEqual(['aligne-4', 'cascade', 'paires', 'serpent']);
  expect(reason).toContain('changed games: cascade;');
  expect(reason).not.toContain('Shared files');
});

test('a shared change is said, and plays the fixed set', () => {
  const { games, reason } = select(ids, ['src/core/input.ts']);
  expect(games).toEqual([...FIXED].sort());
  expect(reason).toContain('Shared files changed');
});

test('a change of a renderer or of the checks also plays a 3D view', () => {
  const all = [...ids, FIXED_3D];
  for (const file of ['src/gl3d/camera.ts', 'src/gl/renderer.ts', 'e2e/driver.ts']) expect(select(all, [file]).games, file).toContain(FIXED_3D);
  for (const file of ['src/core/input.ts', 'src/games/cascade/view.ts']) expect(select(all, [file]).games, file).not.toContain(FIXED_3D);
  expect(idsIn3D).toContain(FIXED_3D);
});

test('the games with a 3D view are spread over the jobs', () => {
  const games = Array.from({ length: 200 }, (_, i) => `game-${i}`);
  const solid = games.filter((_, i) => i % 5 === 0); // dealt out in turn without care, they would all go to four jobs
  const shards = split(games, solid);
  expect(shards.flatMap((shard) => shard.games.split(',')).sort()).toEqual([...games].sort());
  for (const shard of shards) {
    expect(shard.count).toBe(10);
    expect(shard.games.split(',').filter((id) => solid.includes(id))).toHaveLength(2);
  }
});

test('without a comparison, every game is played', () => {
  expect(select(ids, null).games).toEqual(ids);
});

test('the jobs hold every game once, evenly, within the limit', () => {
  for (const count of [1, 2, 4, 59, 60, 61, 200, 233]) {
    const games = Array.from({ length: count }, (_, i) => `game-${i}`);
    const shards = split(games);
    expect(shards.flatMap((shard) => shard.games.split(',')).sort()).toEqual([...games].sort());
    expect(shards.length).toBeLessThanOrEqual(MAX_SHARDS);
    const sizes = shards.map((shard) => shard.count);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    if (count <= MAX_SHARDS * GAMES_PER_SHARD) expect(Math.max(...sizes)).toBeLessThanOrEqual(GAMES_PER_SHARD);
  }
  expect(split(Array.from({ length: 200 }, (_, i) => `game-${i}`)).every((shard) => shard.count === 10)).toBe(true);
});

test('games asked for by name', () => {
  expect(requested('', ids)).toBeNull();
  expect(requested(' serpent, briques ', ids)).toEqual(['briques', 'serpent']);
  expect(() => requested('nope', ids)).toThrow('Unknown game: nope');
});

test('a seed is stable, differs between tests and can be chosen', () => {
  expect(seedOf('phone › serpent')).toBe(seedOf('phone › serpent'));
  expect(seedOf('phone › serpent')).not.toBe(seedOf('desktop › serpent'));
  expect(seedOf('phone › serpent', '42')).toBe(42);
  expect(() => seedOf('phone › serpent', 'abc')).toThrow('32-bit');
});
