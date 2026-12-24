// What the browser checks have to know of one game, in its own directory: `src/games/<id>/checks.json`. A game that has nothing to say has no such file.
// Data only, so that plan.ts reads it without any dependency. catalogue.ts makes the tables of all the games.
import { existsSync, readFileSync } from 'node:fs';
import type { DefectKind } from '../src/ergo/check';
import type { KnownDefects } from '../src/ergo/summary';
import { COST } from './cost.ts';

export interface Checks {
  /** Its full round, when it lasts longer than COST.check.script: seconds, opening included, and where the number comes from. */
  round?: { seconds: number; from: string };
  /** Its 3D view is kept in a still picture on a slow device (src/gl3d/fluid.ts): the seconds of the look at every step, and where the number comes from. */
  kept?: { seconds: number; from: string };
  /** Its defects seen by the ergonomics checker and accepted for now, by check: docs/ERGONOMICS.md. */
  known?: KnownDefects[string];
}

/** The compiler checks that none is missing. */
const KINDS: Record<DefectKind, true> = {
  covered: true, crossing: true, overlap: true, padding: true, outside: true, small: true, contrast: true, duplicate: true, cut: true, target: true, shrink: true,
  offscreen: true, 'shape-contrast': true, 'canvas-target': true,
};

/** Refuses what it does not know: a word misspelt must not be ignored in silence. */
export function parseChecks(text: string, file: string): Checks {
  const need = (condition: boolean, what: string) => {
    if (!condition) throw new Error(`${file}: ${what}`);
  };
  const isObject = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value);
  const checks: Checks = JSON.parse(text);
  need(isObject(checks), 'not an object');
  const { round, kept, known, ...others } = checks;
  need(Object.keys(others).length === 0, `unknown entry ${Object.keys(others)[0]}`);
  if (round !== undefined) {
    need(isObject(round) && Object.keys(round).sort().join() === 'from,seconds', 'round needs seconds and from, and nothing else');
    need(Number.isInteger(round.seconds) && round.seconds > COST.check.script, `a round of ${COST.check.script} s or less is the usual one: leave it out`);
    need(typeof round.from === 'string' && round.from.length > 10, 'say where the seconds of the round come from');
  }
  if (kept !== undefined) {
    need(isObject(kept) && Object.keys(kept).sort().join() === 'from,seconds', 'kept needs seconds and from, and nothing else');
    need(Number.isInteger(kept.seconds) && kept.seconds > 0, 'the seconds of kept are a whole number');
    need(typeof kept.from === 'string' && kept.from.length > 10, 'say where the seconds of kept come from');
  }
  if (known !== undefined) {
    need(isObject(known), 'known is not an object');
    for (const [kind, words] of Object.entries(known)) {
      need(Object.hasOwn(KINDS, kind), `unknown check ${kind}`);
      need(typeof words === 'string' && words.length > 10, `say what the known defect ${kind} is`);
    }
  }
  return checks;
}

export const readChecks = (file: string): Checks => (existsSync(file) ? parseChecks(readFileSync(file, 'utf8'), file) : {});
