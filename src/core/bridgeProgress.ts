import { unionMarks } from './progressMarks';

const progressPrefix = 'v1:';
const progressRe = /^v1:([01]{60})(?:\+([1-9]\d*))?$/;
export const formatProgress = (bits: string, endless: number) => progressPrefix + bits + (endless > 0 ? '+' + endless : '');

/** Returns true when a stored progress string comes from a newer version. */
export const isNewerProgress = (raw: string) => Number(/^v(\d+):/.exec(raw)?.[1] ?? 0) > 1;

/** Returns the 60 completion marks for the current version (with or without endless count), or an empty string. */
export const readProgress = (raw: string) => progressRe.exec(raw)?.[1] ?? '';

/** Returns how many endless levels past 60 have been completed in the current version. */
export function readEndless(raw: string): number {
  const count = Number(progressRe.exec(raw)?.[2] ?? 0);
  return count <= 999_985 ? count : 0;
}

export function mergeBridgeProgress(first: string, second: string): string {
  const a = readProgress(first), b = readProgress(second);
  const bits = a && b ? unionMarks(a, b) : a || b;
  return bits ? formatProgress(bits, Math.max(readEndless(first), readEndless(second))) : '';
}
