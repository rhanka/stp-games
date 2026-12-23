// Reads what changed between two commits, for plan.ts and proof.ts. Node and git only.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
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
