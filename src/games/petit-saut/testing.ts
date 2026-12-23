/** Only for the tests. */
import { PATH } from './path';
import { progress } from './progress';

/** The device of someone who has walked the whole path: every world is open. */
export function openWorlds(): void {
  progress.erase();
  progress.add({ world: 'jardin', row: 0, lanterns: 0, prints: PATH[PATH.length - 1].at });
}
