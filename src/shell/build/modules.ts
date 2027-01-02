// Every game with its code and all its parts, for the build and for the tests. Never in the page, which loads them one by one: ../games.ts.
import type { GameModule } from '../../core/contract';
import { prepareChoices, withParts } from '../../core/parts';
import { lookOf } from './looks';

// What a game loads later is in memory too: no round of a test waits for it.
import.meta.glob('../../games/*/later.ts', { eager: true });

const parts = import.meta.glob('../../games/*/parts/*.ts', { import: 'default', eager: true });
const games = import.meta.glob<GameModule>('../../games/*/index.ts', { import: 'default', eager: true });

for (const [path, module] of Object.entries(games)) {
  await prepareChoices(module, name => parts[path.replace('/index.ts', '/parts/' + name + '.ts')]);
}

/** By the name of their directory, with their look, as the page has them once its card is there. */
export const modules: Readonly<Record<string, GameModule>> = Object.fromEntries(Object.entries(games).map(([path, module]) => {
  const id = path.split('/').at(-2)!;
  return [id, withParts({ ...module, meta: { ...module.meta, look: lookOf(id) } }, (value) => parts[`../../games/${id}/parts/${value}.ts`])];
}));
/** The parts that exist, as `<game>/<value>`. */
export const partNames: readonly string[] = Object.keys(parts).map((path) => path.replace(/^.*\/games\/([^/]+)\/parts\/(.*)\.ts$/, '$1/$2'));
