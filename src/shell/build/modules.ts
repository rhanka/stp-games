// Every game with its code and all its parts, for the build and for the tests. Never in the page, which loads them one by one: ../games.ts.
import type { GameModule } from '../../core/contract';
import { withParts } from '../../core/parts';

const parts = import.meta.glob('../../games/*/parts/*.ts', { import: 'default', eager: true });
const games = import.meta.glob<GameModule>('../../games/*/index.ts', { import: 'default', eager: true });

/** By the name of their directory. */
export const modules: Readonly<Record<string, GameModule>> = Object.fromEntries(Object.entries(games).map(([path, module]) => {
  const id = path.split('/').at(-2)!;
  return [id, withParts(module, (value) => parts[`../../games/${id}/parts/${value}.ts`])];
}));
/** The parts that exist, as `<game>/<value>`. */
export const partNames: readonly string[] = Object.keys(parts).map((path) => path.replace(/^.*\/games\/([^/]+)\/parts\/(.*)\.ts$/, '$1/$2'));
