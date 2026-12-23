import { expect, test } from 'vitest';
import { fits, type GameShape, PARALLEL, playSeconds } from './cost';
import { seedOf } from './seed';
import { FIXED, FIXED_3D, QUICK_SECONDS, requested, SAMPLE, sample, select, split } from './selection';

const ids = ['aligne-4', 'briques', 'cascade', 'paires', 'petit-saut', 'serpent'];
const large = [...ids, ...Array.from({ length: 194 }, (_, i) => `game-${i}`)].sort();
const commits = Array.from({ length: 2000 }, (_, i) => seedOf(String(i)).toString(16).padStart(8, '0').repeat(5));

test('a pull request plays its games and the fixed set', () => {
  const { games, reason } = select(ids, ['src/games/cascade/rules.ts', 'src/games/removed/index.ts', 'README.md'], commits[0]);
  expect(games).toEqual(['aligne-4', 'cascade', 'paires', 'serpent']);
  expect(reason).toBe('changed games: cascade; the fixed set');
});

test.each([
  'src/core/input.ts', 'src/gl/renderer.ts', 'src/gl3d/camera.ts', 'src/shell/App.tsx', 'src/main.tsx', 'e2e/driver.ts', 'index.html', 'package-lock.json',
])('a change of %s also plays a 3D view and a sample that is said', (file) => {
  const { games, reason } = select(large, ['src/games/cascade/view.ts', file], commits[0]);
  expect(games).toEqual(expect.arrayContaining([...FIXED, FIXED_3D, 'cascade']));
  expect(games).toHaveLength(FIXED.length + 2 + SAMPLE);
  expect(reason).toContain(`${SAMPLE} of the 195 others, drawn with the commit ${commits[0].slice(0, 10)}`);
});

test('a shared change plays the whole of a small catalogue', () => {
  const { games, reason } = select(ids, ['src/core/input.ts'], commits[0]);
  expect(games).toEqual(ids);
  expect(reason).toContain('all the others');
});

test('the sample is the same for a commit, turns with the commits and favours no game', () => {
  expect(sample(large, commits[0])).toEqual(sample([...large].reverse(), commits[0]));
  expect(sample(large, commits[0])).not.toEqual(sample(large, commits[1]));
  const drawn = new Map(large.map((id) => [id, 0]));
  for (const commit of commits) for (const id of sample(large, commit)) drawn.set(id, drawn.get(id)! + 1);
  // 2000 samples of 12 games among 200: 120 times each, with a standard deviation of 11.
  expect(Math.min(...drawn.values())).toBeGreaterThan(120 - 5 * 11);
  expect(Math.max(...drawn.values())).toBeLessThan(120 + 5 * 11);
});

test('the sample sees what its comment says', () => {
  const seen = (share: number) => Math.round(100 * (1 - (1 - share) ** SAMPLE));
  expect([seen(1 / 5), seen(1 / 10)]).toEqual([93, 72]);
});

test('without a comparison, every game is played', () => {
  expect(select(ids, null, commits[0]).games).toEqual(ids);
});

/** A catalogue where one game in five has a 3D view and one in three a script. */
const catalogue = (count: number): GameShape[] =>
  Array.from({ length: count }, (_, i) => ({ id: `game-${i}`, views: i % 5 === 0 ? 2 : 1, script: i % 3 === 0 }));

test.each([1, 2, 4, 59, 60, 61, 100, 200, 233, 800])('%d games: each one once, and no job past its limits', (count) => {
  const games = catalogue(count);
  const shards = split(games);
  const own = shards.map((shard) => shard.games.split(',').map((id) => games.find((game) => game.id === id)!));
  expect(own.flat().map(({ id }) => id).sort()).toEqual(games.map(({ id }) => id).sort());
  for (const [i, job] of own.entries()) {
    expect(fits(job), shards[i].games).toBe(true);
    expect(shards[i]).toMatchObject({ shard: i + 1, count: job.length, seconds: Math.ceil(playSeconds(job)) });
  }
  // Jobs that wait are only worth it once the others are full, and then they fill the places of the account.
  if (shards.length > PARALLEL) expect(shards.length % PARALLEL === 0 || shards.length === count).toBe(true);
  if (shards.length < PARALLEL) for (const job of shards) if (job.count > 1) expect(job.seconds).toBeLessThanOrEqual(QUICK_SECONDS);
});

test('a game that is long by itself does not multiply the jobs of the others', () => {
  const others = catalogue(8);
  const long: GameShape = { id: 'long', views: 2, script: true, long: 115 };
  expect(playSeconds([long])).toBeGreaterThan(QUICK_SECONDS);
  const shards = split([...others, long]);
  expect(shards.find(({ games }) => games === 'long')).toBeDefined();
  expect(shards.length).toBeLessThan(others.length);
});

test('the split stops where GitHub does, with a clear message', () => {
  expect(split([])).toEqual([]);
  expect(() => split(catalogue(3000))).toThrow('GitHub accepts 256');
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
