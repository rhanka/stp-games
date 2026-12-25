/** One beat is a set of one or two stone IDs. Time is in fixed steps of the core (60 per second). */
export interface Tune {
  stones: number;
  beats: readonly (readonly number[])[];
  first: number;
  period: number;
  reverse: boolean;
  rotate: boolean;
  rhythm: boolean;
}
export type Pace = 'slow' | 'river' | 'quick';
export interface State {
  tune: Tune;
  pace: Pace;
  length: number;
  phase: 'listen' | 'move' | 'answer' | 'won';
  time: number;
  /** Seats are numbered clockwise, starting at the far left. */
  shift: number;
  count: number;
  half: number | null;
  slower: boolean;
}

export const LEAD = 42;
export const MOVE = 42;
export const start = (tune: Tune, pace: Pace): State => ({
  tune, pace, length: tune.first, phase: 'listen', time: -LEAD, shift: 0, count: 0, half: null, slower: false,
});
export function period(s: State): number {
  const base = s.pace === 'slow' ? 120 : s.pace === 'quick' ? 60 : s.tune.period;
  return s.slower ? Math.ceil(base * 1.4) : base;
}
export const seat = (s: State, id: number) => (id + s.shift) % s.tune.stones;
export const answer = (s: State, i: number) => s.tune.beats[s.tune.reverse ? s.length - i - 1 : i];
export const hint = (s: State) => s.phase === 'answer' ? answer(s, s.count).filter(id => id !== s.half) : [];
export const timed = (s: State) => s.phase === 'answer' && s.tune.rhythm && s.count > 0;
export const windowOf = (s: State) => Math.floor(period(s) * 0.35);
export const onBeat = (s: State) => !timed(s) || Math.abs(s.time - period(s)) <= windowOf(s);
export const singing = (s: State) => s.phase === 'listen' && s.time >= 0 ? s.tune.beats[Math.floor(s.time / period(s))] : [];

export function tick(s: State): State {
  const time = s.time + 1;
  if (s.phase === 'listen' && time >= period(s) * s.length)
    return { ...s, time: 0, phase: s.tune.rotate ? 'move' : 'answer' };
  if (s.phase === 'move' && time >= MOVE)
    return { ...s, time: 0, phase: 'answer', shift: (s.shift + 1) % s.tune.stones };
  if (timed(s) && time > period(s) + windowOf(s)) return replay(s, true);
  return s.phase === 'won' || (s.phase === 'answer' && !timed(s)) ? s : { ...s, time };
}

export function replay(s: State, slower = s.slower, keep = false): State {
  if (s.phase !== 'answer') return s;
  const shift = keep && s.tune.rotate ? (s.shift + s.tune.stones - 1) % s.tune.stones : s.shift;
  return { ...s, phase: 'listen', time: -LEAD, slower, shift, half: keep ? s.half : null, count: keep ? s.count : 0 };
}
export function undo(s: State): State {
  if (s.phase !== 'answer') return s;
  return { ...s, time: 0, half: null, count: s.half === null ? Math.max(0, s.count - 1) : s.count };
}
/** The first touch sets the pulse. A chord can also be rolled with one finger, in either order. */
export function play(s: State, id: number): State {
  if (s.phase !== 'answer' || !Number.isInteger(id) || id < 0 || id >= s.tune.stones) return s;
  const next = hint(s);
  if (!next.includes(id)) {
    const repeated = s.half === id || (s.half === null && s.count > 0 && answer(s, s.count - 1).includes(id));
    return repeated ? s : replay(s, true);
  }
  if (!onBeat(s)) return s.time < period(s) - windowOf(s) ? s : replay(s, true);
  if (next.length > 1) return { ...s, half: id };
  const count = s.count + 1;
  const after = { ...s, count, half: null, time: 0 };
  if (count < s.length) return after;
  if (count === s.tune.beats.length) return { ...after, phase: 'won' };
  return { ...replay(after, s.slower), length: s.length + 1 };
}
