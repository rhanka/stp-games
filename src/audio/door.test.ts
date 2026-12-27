import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

/** What leaves for the design system, as `door.ts` says it. */
const LEAVES = ['engine', 'samples', 'mixer', 'player', 'score', 'notes', 'synthesis', 'instruments', 'testing', 'random', 'apart.test', 'player.test', 'score.test'];
/** What the package will give to the files that stay. */
const GIVEN = ['engine', 'synthesis', 'notes', 'score', 'instruments', 'testing'];

const sources = import.meta.glob<string>('./**/*.ts', { query: '?raw', import: 'default', eager: true });
/** The files that a source names, from the directory of the audio. */
const importsOf = (path: string) => [...sources[path].matchAll(/\b(?:from |import ?\(?)'([^']+)'/g)]
  .map(([, name]) => (path.startsWith('./worlds/') ? name.replace(/^\.\.\//, './') : name).replace(/\.js$/, ''));
const ours = LEAVES.map((name) => `./${name}.ts`);

it('keeps the engine apart from the effects, the worlds and the rest of the site', () => {
  for (const path of ours) {
    const known = [...LEAVES.map((name) => `./${name}`), ...(path.endsWith('.test.ts') ? ['vitest'] : [])];
    for (const name of importsOf(path)) expect(known, path).toContain(name);
  }
});

/** The vendored sources in filename order. Relative to `@sentropic/sound` 0.1.1, only `engine.ts` and `mixer.ts`
 * add `connectEffect` so the sampled piano shares the effects volume, compressor and ceiling. */
const VENDORED = '8679f61ca18ed966e8e317fc00679c12cfc108976f77fa8d65b950650758dbf5';

it('pins the vendored package sources with the local effects connection', () => {
  const hash = createHash('sha256');
  for (const path of ours.filter((path) => !path.endsWith('.test.ts')).sort()) hash.update(sources[path]);
  expect(hash.digest('hex'), 'change the package first, then copy its files here').toBe(VENDORED);
});

it('takes from the engine only what its package gives', () => {
  const inside = LEAVES.filter((name) => !GIVEN.includes(name)).map((name) => `./${name}`);
  const staying = Object.keys(sources).filter((path) => path.startsWith('./') && !ours.includes(path));
  expect(staying).toContain('./worlds/stream.ts');
  for (const path of staying) for (const name of importsOf(path)) expect(inside, path).not.toContain(name);
});
