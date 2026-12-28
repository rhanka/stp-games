export interface Note {
  readonly pitch: number;
  readonly lane: number;
  readonly at: number;
  readonly hold: number;
  readonly label: string;
}

export const APPROACH = 2.15;
export const LEVELS = [
  { speed: 0.72, early: 0.23, late: 0.25 },
  { speed: 0.90, early: 0.17, late: 0.19 },
  { speed: 1.08, early: 0.12, late: 0.14 },
] as const;

export type Judgment = 'hit' | 'miss' | 'wrong';
export type Press = number | 'keys';

export function highway(notes: readonly Note[], level: typeof LEVELS[number], learn: boolean, judge: (note: Note, result: Judgment) => void) {
  let clock = -APPROACH;
  let index = 0;
  let hits = 0;
  let misses = 0;
  let holding: { owner: Press | null; until: number; rejoinBy: number } | null = null;
  const current = () => notes[index];
  const ready = () => {
    const note = current();
    if (!note) return false;
    // The early window may not borrow more than half of the interval since the last note.
    const spacing = index ? (note.at - notes[index - 1].at) / 2 : Infinity;
    return clock >= note.at - (learn ? 0 : Math.min(spacing, level.early));
  };
  const resolve = (result: 'hit' | 'miss') => {
    const note = notes[index++];
    holding = null;
    if (result === 'hit') hits++;
    else misses++;
    judge(note, result);
  };
  const visible = (ahead: number) => learn && current() && !holding
    ? Math.min(clock + ahead, current().at)
    : clock + ahead;
  return {
    get clock() { return clock; },
    get index() { return index; },
    get hits() { return hits; },
    get misses() { return misses; },
    get active() { return holding !== null; },
    get ready() { return ready(); },
    get waiting() { return learn && !holding && current()?.at === clock; },
    get current() { return current(); },
    visible,
    advance(seconds: number) {
      if (!current()) return;
      clock = visible(seconds);
      if (holding) {
        if (holding.owner === null && clock >= holding.rejoinBy) resolve('miss');
        else if (holding.owner !== null && clock >= holding.until) resolve('hit');
      }
      while (!learn && !holding && current() && clock > current().at + level.late) resolve('miss');
    },
    press(lane: number, owner: Press): Note | undefined {
      const note = current();
      if (!note) return;
      if (holding) {
        if (lane === note.lane && holding.owner === null) {
          holding.owner = owner;
          return note;
        }
        return;
      }
      if (!ready()) return;
      if (lane !== note.lane) {
        judge(note, 'wrong');
        return;
      }
      if (note.hold) {
        holding = { owner, until: note.at + note.hold, rejoinBy: 0 };
      } else {
        resolve('hit');
      }
      return note;
    },
    release(owner: Press, cancelled: boolean) {
      if (!holding || holding.owner !== owner) return;
      if (!cancelled && holding.until - clock <= 0.08) {
        resolve('hit');
      } else {
        holding.owner = null;
        holding.rejoinBy = clock + (cancelled ? 0.3 : 0.1);
      }
    },
  };
}
