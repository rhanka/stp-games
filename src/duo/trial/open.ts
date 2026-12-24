// Takes the place of ../open.ts in the trial alone: src/shell/build/trial.config.ts.
import { openTogether } from '../entry';

export const together = openTogether(() => import('./provider'));
