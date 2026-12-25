import { start, type Pace, type State, type Tune } from './rules.ts';

/** Six studies of the spring. Capitals add a second voice below the melody.
 * The first two banks answer in small steps, the last one reaches the octave. */
const banks = [
  ['acdb', 'bcca', 'dcbb', 'abca', 'caba', 'babc', 'ccba', 'bcbb', 'baab', 'dada'],
  ['cbdda', 'bdadcb', 'dcbaa', 'abcda', 'cdcba', 'bacca', 'ddbcba', 'acdbca', 'dbcada', 'bcddca'],
  ['cdeca', 'eaebdc', 'dbeedc', 'ecbcea', 'bdCea', 'ceDdc', 'edCca', 'bcEdec', 'dCeDba', 'CbeDCa'],
  ['bbaa', 'dcd', 'cca', 'abbca', 'ddcab', 'cbdba', 'aecec', 'bdeca', 'dcebe', 'ebdcaa'],
  ['dbbaa', 'acbca', 'bdcad', 'cdcdb', 'daccda', 'cebbda', 'bbdeca', 'adebec', 'ecdbba', 'bdedca'],
  ['dffeda', 'efdcba', 'cefded', 'fedbea', 'bdefdd', 'fdecbaa', 'ceefdca', 'efcdbea', 'dfeccdbf', 'fdbceddf'],
];
export const tunes: Tune[] = banks.flatMap((bank, chapter) => bank.map((line, i) => ({
  stones: chapter < 2 || (chapter === 3 || chapter === 4) && i < 5 ? 4 : chapter === 5 ? 6 : 5,
  first: chapter === 0 || chapter === 3 ? 2 : 3,
  period: [84, 75, 75, 80, 72, 72 - i][chapter],
  reverse: chapter === 3 || chapter === 5 && [2, 3, 7, 9].includes(i),
  rotate: chapter === 4 || chapter === 5 && [4, 5, 8, 9].includes(i),
  rhythm: chapter === 5,
  beats: [...line].map(letter => {
    const top = 'abcdef'.indexOf(letter.toLowerCase());
    return letter === letter.toUpperCase() ? [top - 2, top] : [top];
  }),
})));

export const paces: Pace[] = ['slow', 'river', 'quick'];
export function save(level: number, s: State): string {
  return [1, level, paces.indexOf(s.pace), s.length, s.tune.rotate && s.phase === 'answer' ? (s.shift + s.tune.stones - 1) % s.tune.stones : s.shift, +s.slower, s.count, s.half ?? 9].join('.');
}
/** Play the call again on return, keeping the part already answered. A moving bank
 * finishes the same crossing, an answer returns to its current seats. */
export function resume(value: string): { level: number; state: State } | null {
  if (!/^1\.\d{1,2}\.[012]\.\d\.\d\.[01]\.\d\.\d$/.test(value)) return null;
  const [, level, pace, length, shift, slow, count, part] = value.split('.').map(Number);
  const tune = tunes[level];
  if (!tune || length < tune.first || length > tune.beats.length || shift >= tune.stones || count >= length) return null;
  const beat = tune.beats[tune.reverse ? length - count - 1 : count];
  if (part !== 9 && (beat.length !== 2 || !beat.includes(part))) return null;
  const state = { ...start(tune, paces[pace]), length, shift, slower: !!slow, count, half: part === 9 ? null : part };
  return { level, state };
}
