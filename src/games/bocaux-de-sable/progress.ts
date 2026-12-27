import { fixed, LEGACY, modes, readProgress, unionRanges, writeProgress } from '../../core/sandProgress';
import { legacySlot } from './levels';

const slot = (mode: number, level: number) => level === 1 ? LEGACY + mode : legacySlot(mode, level);

export function markWon(raw: string, mode: number, level: number): string {
  const { marks, extra } = readProgress(raw);
  if (level > fixed[mode]) {
    extra[mode] = unionRanges([...extra[mode], [level, level]]);
    return writeProgress({ marks, mode, extra });
  }
  const at = slot(mode, level);
  return writeProgress({ marks: marks.slice(0, at) + '1' + marks.slice(at + 1), mode, extra });
}

export function wonRungs(raw: string): string[] {
  const { marks, extra } = readProgress(raw);
  return modes.flatMap((mode, i) => {
    const keys: string[] = [];
    for (let n = 1; n <= fixed[i]; n++) if (marks[slot(i, n)] === '1') keys.push(`${mode}/${n}`);
    for (const [first, last] of extra[i]) for (let n = first; n <= last; n++) keys.push(`${mode}/${n}`);
    return keys;
  });
}

export function lastMode(raw: string): string | undefined {
  const { mode } = readProgress(raw);
  return mode === undefined ? undefined : modes[mode];
}
