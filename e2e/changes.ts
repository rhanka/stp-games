// Reads what changed between two commits, for plan.ts, units.ts and proof.ts. Node and git only.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { CODE, type Graph, graphOf, isListed, listFiles, readText, together } from './graph.ts';
import { type Change, VERSIONED } from './selection.ts';

const git = (...args: string[]) => execFileSync('git', args, { cwd: join(import.meta.dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });

/** Null when there is nothing to compare with, or when git cannot do it. A renamed file counts as one removed and one added. */
export function changesOf(base: string | undefined, head = 'HEAD'): Change[] | null {
  if (!base || /^0+$/.test(base)) return null;
  try {
    return git('diff', '--name-only', '--no-renames', '-z', '--end-of-options', base, head).split('\0').filter(Boolean).map((file) =>
      (VERSIONED.includes(file) ? { file, before: git('show', `${base}:${file}`), after: git('show', `${head}:${file}`) } : { file }));
  } catch {
    console.log(`No comparison with ${base}`);
    return null;
  }
}

export interface Compared {
  /** Null when there is nothing to compare with. */
  changes: Change[] | null;
  /** Who uses which file, before the changes or after them. */
  graph: Graph;
}

/** What changed since `base` in the commit that is checked out. A file that was removed is used by nobody any more: its users are read in `base`. */
export function compare(base: string | undefined): Compared {
  const now = graphOf(listFiles(), readText);
  const changes = changesOf(base);
  if (!changes) return { changes, graph: now };
  try {
    const files = git('ls-tree', '-r', '-z', '--name-only', '--full-tree', '--end-of-options', base!).split('\0').filter(isListed);
    const changed = new Set(changes.map(({ file }) => file));
    return { changes, graph: together(now, graphOf(files, (file) => (changed.has(file) && CODE.test(file) ? git('show', `${base}:${file}`) : readText(file)))) };
  } catch {
    console.log(`The files of ${base} cannot be read`);
    return { changes: null, graph: now };
  }
}
