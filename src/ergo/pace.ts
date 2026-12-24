/** The pace of a round, from the turns of the screen: numbers only, no page. See docs/ERGONOMICS.md. */

/** What was running during a gap. */
export type Cause = 'opening' | 'round' | 'level' | 'models' | 'shaders' | 'still' | 'card' | 'sound' | 'worker' | 'file';
export interface Gap {
  /** Seconds since the round began. */
  at: number;
  ms: number;
  /** Of these milliseconds, those where the page was at work. The rest is the graphics card, or the device. */
  page: number;
  causes: readonly Cause[];
}

/** Milliseconds between two pictures from which a gap is counted. */
export const GAPS = [50, 100, 250] as const;
/** The longest gaps that are kept. */
const KEPT = 3;
const LOOK_BACK = 10_000;
/** A long round has fewer pictures than that: 20 minutes. */
const MOST = 72_000;
/** Of the rules, and the longest time that one turn of the loop gives them: src/core/loop.ts. */
const STEP = 1000 / 60;
const BACKLOG = 100;

interface Turn {
  time: number;
  /** The round is played: its loop has asked for a picture, or whether the card can take one. */
  live: boolean;
  drew: boolean;
  /** Of the page in this turn, then of the drawing alone. */
  work: number;
  draw: number;
  causes: Set<Cause>;
}

/** The value under which a share of a sorted list is. */
const at = (sorted: ArrayLike<number>, share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];

export function createPace() {
  let turn: Turn | null = null;
  /** The last turn with a picture, and what has run since its beginning. */
  let last: number | null = null;
  let page = 0;
  let causes = new Set<Cause>();
  let before: number | null = null;

  let start = 0;
  let gaps: Gap[] = [];
  const intervals = new Float32Array(MOST);
  let count = 0;
  let recent: [time: number, ms: number][] = [];
  let over = GAPS.map(() => 0);
  let work = { sum: 0, most: 0, draw: 0, steps: 0 };
  let levels: { at: number; level: string }[] = [];
  /** The last tasks that the browser calls long, for those that are not in a turn. */
  const tasks: [start: number, ms: number][] = [];

  const push = (from: number, ms: number, opening: boolean) => {
    GAPS.forEach((limit, i) => (over[i] += Number(ms > limit)));
    recent.push([from + ms, ms]);
    if (ms <= GAPS[0] || (gaps.length === KEPT && ms <= gaps[KEPT - 1].ms)) return;
    gaps.push({ at: Math.max(0, from - start) / 1000, ms, page, causes: [...(opening ? ['opening' as const] : []), ...causes] });
    gaps = gaps.sort((a, b) => b.ms - a.ms).slice(0, KEPT);
  };

  /** Reads a turn that is over. */
  const close = ({ time, live, drew, ...rest }: Turn) => {
    if (!live) {
      last = null;
      page = rest.work;
      causes = rest.causes;
      before = time;
      return;
    }
    if (drew) {
      if (last !== null) {
        const ms = time - last;
        push(last, ms, false);
        if (count < MOST) intervals[count++] = ms;
        work.steps += Math.min(ms, BACKLOG) / STEP;
      } else if (before !== null && time - before > GAPS[0]) push(before, time - before, true);
      work.sum += rest.work;
      work.most = Math.max(work.most, rest.work);
      work.draw += rest.draw;
      last = time;
      page = 0;
      causes = new Set();
    } else causes.add('card'); // the loop has left this picture out
    before = time;
    page += rest.work;
    for (const cause of rest.causes) causes.add(cause);
  };

  const pace = {
    /** A turn of the screen. Several callbacks can have the same one. */
    turn(time: number) {
      if (turn?.time === time) return;
      if (turn) close(turn);
      turn = { time, live: false, drew: false, work: 0, draw: 0, causes: new Set() };
      while (recent.length > 0 && time - recent[0][0] > LOOK_BACK) recent.shift();
    },
    live() {
      if (turn) turn.live = true;
    },
    drew(ms: number) {
      if (!turn) return;
      turn.live = turn.drew = true;
      turn.draw += ms;
    },
    worked(ms: number) {
      if (turn) turn.work += ms;
    },
    note(cause: Cause) {
      turn?.causes.add(cause);
    },
    /** The level of the drawing, by its name. */
    level(level: string) {
      if (levels.at(-1)?.level === level) return;
      if (levels.length > 0) pace.note('level');
      levels.push({ at: Math.max(0, (turn?.time ?? start) - start) / 1000, level });
    },
    task(from: number, ms: number) {
      tasks.push([from, ms]);
      if (tasks.length > 300) tasks.shift();
    },
    /** The page was hidden: no gap goes over it. */
    away() {
      turn = last = before = null;
    },
    round() {
      start = turn?.time ?? start;
      gaps = [];
      recent = [];
      count = 0;
      over = GAPS.map(() => 0);
      work = { sum: 0, most: 0, draw: 0, steps: 0 };
      levels = [];
    },
    now() {
      const time = turn?.time ?? 0;
      return {
        perSecond: recent.filter(([end]) => time - end < 1000).length,
        longest: recent.reduce((most, [, ms]) => Math.max(most, ms), 0),
      };
    },
    read() {
      const sorted = intervals.slice(0, count).sort();
      const pictures = Math.max(1, count);
      const inTasks = (from: number, to: number) => tasks.reduce((sum, [begin, ms]) => sum + Math.max(0, Math.min(to, begin + ms) - Math.max(from, begin)), 0);
      return {
        seconds: Math.max(0, (turn?.time ?? start) - start) / 1000,
        pictures: count,
        perSecond: count > 0 ? { middle: 1000 / at(sorted, 0.5), worst: 1000 / at(sorted, 0.95) } : null,
        over,
        gaps: gaps.map((gap): Gap => {
          const from = start + gap.at * 1000;
          return { ...gap, page: Math.min(gap.ms, Math.max(gap.page, inTasks(from, from + gap.ms))) };
        }),
        work: { mean: work.sum / pictures, most: work.most },
        /** What is not the drawing, for each step of the rules. */
        step: work.steps > 0 ? Math.max(0, work.sum - work.draw) / work.steps : 0,
        levels,
      };
    },
  };
  return pace;
}
export type Pace = ReturnType<typeof createPace>;
