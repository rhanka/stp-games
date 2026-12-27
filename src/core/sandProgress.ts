import { unionMarks } from './progressMarks';

export const modes = ['plage', 'hauts', 'secrets'] as const;

// The three introductions were added ahead of the original 15, 30 and 30 puzzles.
export const fixed = [16, 31, 31] as const;

export const LEGACY = 75;
const total = LEGACY + modes.length;
const flags = (raw: string, size: number) => raw.replace(/[^01]/gu, '0').slice(0, size);
type Range = [first: number, last: number];
interface Progress { marks: string; mode?: number; extra: Range[][] }

export function readProgress(raw: string): Progress {
  const [bits, mode, ...extra] = raw.startsWith('v1:') ? raw.slice(3).split('/') : [raw];
  return {
    marks: flags(bits, mode === undefined ? LEGACY : total).padEnd(total, '0'),
    mode: /^[0-2]$/.test(mode ?? '') ? Number(mode) : undefined,
    extra: modes.map((_, i) => (extra[i] ?? '').split(',').flatMap((range): Range[] => {
      const match = /^(\d{1,7})(?:-(\d{1,7}))?$/.exec(range);
      if (!match) return [];
      const first = Number(match[1]), last = Number(match[2] ?? first);
      return first > fixed[i] && first <= last && last <= 1_000_000 ? [[first, last]] : [];
    })),
  };
}

export function unionRanges(ranges: Range[]): Range[] {
  const merged: Range[] = [];
  for (const [first, last] of ranges.sort(([a], [b]) => a - b)) {
    const previous = merged.at(-1);
    if (previous && first <= previous[1] + 1) previous[1] = Math.max(previous[1], last);
    else merged.push([first, last]);
  }
  return merged;
}

export function writeProgress({ marks, mode, extra }: Progress): string {
  if (mode === undefined && !marks.slice(LEGACY).includes('1') && !extra.some(ranges => ranges.length)) return marks.slice(0, LEGACY);
  return ['v1:' + marks, mode ?? '', ...extra.map(ranges =>
    ranges.map(([first, last]) => first === last ? String(first) : `${first}-${last}`).join(','))].join('/');
}

/** Slots are in the original chapter order, before the three mode introductions. */
export const legacySandProgress = (raw: string) => flags(raw.startsWith('v1:') ? raw.slice(3).split('/', 1)[0] : raw, LEGACY).padEnd(LEGACY, '0');

export function mergeSandProgress(first: string, second: string): string {
  const a = readProgress(first), b = readProgress(second);
  return writeProgress({
    marks: unionMarks(a.marks, b.marks),
    mode: b.mode ?? a.mode,
    extra: a.extra.map((ranges, i) => unionRanges([...ranges, ...b.extra[i]])),
  });
}
