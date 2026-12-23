import { names } from '../names';

/**
 * The stories that players can choose, by the value of the option: for each one, a file of the same name in `parts/`, which brings the rest, and
 * its name in `names.ts`. The first one comes with the game. A table comes in when its scenery is done: docs/PINBALL_BUILD.md.
 */
export const READY: readonly { readonly value: string; readonly label: string }[] = Object.entries(names).map(([value, label]) => ({ value, label }));
