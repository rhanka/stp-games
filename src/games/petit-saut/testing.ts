/** Only for the tests. */
import { furniture } from './art/furniture';
import later from './later';
import { PATH } from './path';
import { progress } from './progress';

furniture.art = later;

/** The device of someone who has walked the whole path: every world is open. */
export function openWorlds(): void {
  progress.erase();
  progress.add({ world: 'jardin', row: 0, lanterns: 0, prints: PATH[PATH.length - 1].at });
}
