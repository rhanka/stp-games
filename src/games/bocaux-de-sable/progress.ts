import { fixed, legacySlot, modes } from './levels';

const LEGACY = 75;
const flags = (raw: string, size: number) => raw.replace(/[^01]/gu, '0').slice(0, size).padEnd(size, '0');
type Range = [first: number, last: number];
interface Progress { marks: string[]; mode?: number; extra: Range[][] }

function readProgress(raw: string): Progress {
  const [bits, mode, ...extra] = raw.startsWith('v1:') ? raw.slice(3).split('/') : [raw];
  return {
    marks: [...flags(bits, mode === undefined ? LEGACY : LEGACY + modes.length).padEnd(LEGACY + modes.length, '0')],
    mode: /^[0-2]$/.test(mode ?? '') ? Number(mode) : undefined,
    extra: modes.map((_, i) => (extra[i] ?? '').split(',').flatMap((range): Range[] => {
      const match = /^(\d{1,7})(?:-(\d{1,7}))?$/.exec(range);
      if (!match) return [];
      const first = Number(match[1]), last = Number(match[2] ?? first);
      return first > fixed[i] && first <= last && last <= 1_000_000 ? [[first, last]] : [];
    })),
  };
}

const slot = (mode: number, level: number) => level === 1 ? LEGACY + mode : legacySlot(mode, level);

export function markWon(raw: string, mode: number, level: number): string {
  const { marks, extra } = readProgress(raw);
  if (level <= fixed[mode]) marks[slot(mode, level)] = '1';
  else {
    const merged: Range[] = [];
    for (const range of [...extra[mode], [level, level] as Range].sort(([a], [b]) => a - b)) {
      const previous = merged.at(-1);
      if (previous && range[0] <= previous[1] + 1) previous[1] = Math.max(previous[1], range[1]);
      else merged.push(range);
    }
    extra[mode] = merged;
  }
  return ['v1:' + marks.join(''), mode, ...extra.map(ranges =>
    ranges.map(([first, last]) => first === last ? String(first) : `${first}-${last}`).join(','))].join('/');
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
