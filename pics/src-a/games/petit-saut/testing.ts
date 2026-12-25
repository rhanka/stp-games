/** Only for the tests. */
import type { GameModule } from '../../core/contract';
import { withParts } from '../../core/parts';
import game from './index';
import later from './later';
import { PATH } from './path';
import { progress } from './progress';
import { WORLDS } from './worlds';
import { addWorlds } from './worlds/known';

addWorlds(later);

/** The game with the worlds that the shell gives it. */
export const module: GameModule = withParts(game, (value) => WORLDS.find(({ id }) => id === value));

/** The device of someone who has walked the whole path: every world is open. */
export function openWorlds(): void {
  progress.erase();
  progress.add({ world: 'jardin', row: 0, lanterns: 0, prints: PATH[PATH.length - 1].at });
}
