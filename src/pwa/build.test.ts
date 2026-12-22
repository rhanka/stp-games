// The real build, in memory: the shape of the files depends on the bundler, so a made-up list of files cannot show that it is right.
import { build, type Rolldown } from 'vite';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { type Bundle, checkBudgets, findCore, findLater, findPacks, type GameWeight, transferSize } from './packs';

const games: GameWeight[] = Object.keys(import.meta.glob('../games/*/index.ts')).map((path) => ({ id: path.split('/')[2] }));

type Output = Rolldown.RolldownOutput['output'][number];
async function bundle(output: Rolldown.OutputOptions = {}): Promise<Record<string, Output>> {
  const result = await build({ logLevel: 'silent', build: { write: false, rolldownOptions: { output } } }) as Rolldown.RolldownOutput;
  return Object.fromEntries(result.output.map((file) => [file.fileName, file]));
}
const plan = (files: Record<string, Output>) => files as unknown as Bundle;

beforeAll(() => vi.stubEnv('NODE_ENV', 'production')); // otherwise the build is one for development
afterAll(() => vi.unstubAllEnvs());

it('gives each game a file of its own, within the limits, and none to the page', { timeout: 60_000 }, async () => {
  const files = await bundle();
  const packs = findPacks(plan(files), games);
  expect(packs.size).toBeGreaterThan(10);
  const owners = new Map<string, string[]>();
  for (const [id, list] of packs) for (const path of list) owners.set(path, [...(owners.get(path) ?? []), id]);
  for (const { id } of games) expect([...owners.values()].filter((ids) => ids.length === 1 && ids[0] === id), id).not.toEqual([]);
  const core = findCore(plan(files));
  expect([...owners.keys()].filter((path) => core.has(path))).toEqual([]);

  // A limit that is exceeded throws. A game that says it is large has a higher one: the build itself checks it.
  const sizes = new Map(Object.values(files).map((file) => {
    const content = file.type === 'chunk' ? file.code : file.source;
    return [file.fileName, transferSize(file.fileName, typeof content === 'string' ? new TextEncoder().encode(content) : content)] as const;
  }));
  checkBudgets([...core].reduce((sum, path) => sum + sizes.get(path)!, 0), games, packs, sizes, findLater(plan(files), packs));
});

it('refuses a build that puts two games in the same file', { timeout: 60_000 }, async () => {
  const [a, b] = games.map(({ id }) => id);
  const files = await bundle({ codeSplitting: { groups: [{ name: 'together', test: new RegExp(`/src/games/(${a}|${b})/`) }] } });
  expect(() => findPacks(plan(files), games)).toThrow(`several games: ${a}, ${b}`);
});
