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
const STRING_LATE_FLOOR = 0.17;
const LATE_TAP_GRACE = 0.08;

export function highway(notes: readonly Note[], level: typeof LEVELS[number], learn: boolean, judge: (note: Note, result: Judgment) => void, stringRules = false) {
  let clock = -APPROACH;
  let index = 0;
  let hits = 0;
  let misses = 0;
  let wrongs = 0;
  let missedString: Note | undefined;
  let holding: { owner: Press | null; until: number; rejoinBy: number | null } | null = null;
  const current = () => notes[index];
  const rejoining = () => holding?.owner === null && holding.rejoinBy === null;
  const stringLate = Math.max(level.late, STRING_LATE_FLOOR);
  const late = () => {
    if (!stringRules) return level.late;
    const next = notes[index + 1];
    // Give a late player up to three quarters of a short gap, leaving time for the next onset.
    return next ? Math.min(stringLate, (next.at - current().at) * 0.75) : stringLate;
  };
  const ready = (position = index) => {
    const note = notes[position];
    if (!note) return false;
    // The early window may not borrow more than half of the interval since the last note.
    const spacing = position ? (note.at - notes[position - 1].at) / 2 : Infinity;
    return clock >= note.at - (learn ? 0 : Math.min(spacing, level.early));
  };
  const resolve = (result: 'hit' | 'miss') => {
    const note = notes[index++];
    holding = null;
    missedString = stringRules && result === 'miss' ? note : undefined;
    if (result === 'hit') hits++;
    else misses++;
    judge(note, result);
  };
  const visible = (ahead: number) => {
    if (rejoining()) return clock;
    return learn && current() && !holding ? Math.min(clock + ahead, current().at) : clock + ahead;
  };
  return {
    get clock() { return clock; },
    get index() { return index; },
    get hits() { return hits; },
    get misses() { return misses; },
    get wrongs() { return wrongs; },
    get score() { return Math.max(0, hits - wrongs); },
    get rejoining() { return rejoining(); },
    get active() { return holding !== null; },
    get ready() { return ready(); },
    get waiting() { return learn && !holding && current()?.at === clock; },
    get current() { return current(); },
    visible,
    advance(seconds: number) {
      if (!current()) return;
      clock = visible(seconds);
      if (holding) {
        if (holding.owner === null && holding.rejoinBy !== null && clock >= holding.rejoinBy) {
          if (learn) {
            clock = current().at;
            holding = null;
            judge(current(), 'wrong');
          } else resolve('miss');
        } else if (holding.owner !== null && clock >= holding.until) resolve('hit');
      }
      while (!learn && !holding && current() && clock > current().at + late()) resolve('miss');
    },
    press(lane: number, owner: Press): Note | undefined {
      let note = current();
      if (!note) return;
      if (stringRules && !learn && !holding && lane !== note.lane
        && lane === notes[index + 1]?.lane && ready(index + 1)) {
        resolve('miss');
        note = current();
      }
      if (stringRules && lane !== note.lane) {
        if (!learn && missedString?.lane === lane && clock <= missedString.at + stringLate + LATE_TAP_GRACE) return;
        wrongs++;
        judge(note, 'wrong');
        return;
      }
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
        holding = { owner, until: note.at + note.hold, rejoinBy: null };
      } else {
        resolve('hit');
      }
      return note;
    },
    pause() {
      if (!holding) return;
      holding.owner = null;
      holding.rejoinBy = null;
    },
    release(owner: Press, cancelled: boolean, replacement?: Press) {
      if (!holding || holding.owner !== owner) return;
      if (replacement !== undefined) {
        holding.owner = replacement;
        return replacement;
      }
      if (!cancelled && holding.until - clock <= 0.08) {
        resolve('hit');
      } else {
        holding.owner = null;
        holding.rejoinBy = clock + (cancelled ? 0.3 : 0.1);
      }
      return undefined;
    },
  };
}
