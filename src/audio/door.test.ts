import { expect, it } from 'vitest';

/** What leaves for the design system, as `door.ts` says it. */
const LEAVES = ['engine', 'samples', 'mixer', 'player', 'score', 'notes', 'synthesis', 'instruments', 'testing', 'apart.test', 'player.test', 'score.test'];
/** What the package will give to the files that stay. */
const GIVEN = ['engine', 'synthesis', 'notes', 'score', 'instruments', 'testing'];

const sources = import.meta.glob<string>(['./**/*.ts', '../core/random.ts'], { query: '?raw', import: 'default', eager: true });
/** The files that a source names, from the directory of the audio. */
const importsOf = (path: string) => [...sources[path].matchAll(/\b(?:from |import ?\(?)'([^']+)'/g)]
  .map(([, name]) => (path.startsWith('./worlds/') ? name.replace(/^\.\.\//, './') : name));
const ours = LEAVES.map((name) => `./${name}.ts`);

it('keeps the engine apart from the effects, the worlds and the rest of the site', () => {
  for (const path of ours) {
    const known = [...LEAVES.map((name) => `./${name}`), '../core/random', ...(path.endsWith('.test.ts') ? ['vitest'] : [])];
    for (const name of importsOf(path)) expect(known, path).toContain(name);
  }
  expect(importsOf('../core/random.ts')).toEqual([]);
});

it('takes from the engine only what its package gives', () => {
  const inside = LEAVES.filter((name) => !GIVEN.includes(name)).map((name) => `./${name}`);
  const staying = Object.keys(sources).filter((path) => path.startsWith('./') && !ours.includes(path));
  expect(staying).toContain('./worlds/stream.ts');
  for (const path of staying) for (const name of importsOf(path)) expect(inside, path).not.toContain(name);
});
