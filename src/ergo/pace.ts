/** The pace of a round, from the turns of the screen: numbers only, no page. See docs/ERGONOMICS.md. */

/** What was running during a gap. */
export type Cause = 'opening' | 'round' | 'level' | 'models' | 'shaders' | 'still' | 'card' | 'sound' | 'worker' | 'file' | 'lost';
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
/** The times between two pictures are counted by tenths of a millisecond, the last count is for all the longer ones: a round can last for hours. */
const TENTHS = 10_000;
/** The changes of level that are kept, beside their number and the first level. */
const CHANGES = 4;
/** Instead of a time: the page is hidden. */
const HIDDEN = -1;
/** Of the rules, and the longest time that one turn of the loop gives them: src/core/loop.ts. */
const STEP = 1000 / 60;
const BACKLOG = 100;

interface Turn {
  time: number;
  /** When the page really began it: later than `time` after a gap, for the browser gives the turn of the screen that it has missed. */
  begun: number;
  /** The round is played: its loop has asked for a picture, or whether the card can take one. */
  live: boolean;
  drew: boolean;
  /** The first turn of a round. */
  first: boolean;
  /** Of the page in this turn, then of the drawing alone. */
  work: number;
  draw: number;
  causes: Set<Cause>;
}

export function createPace() {
  let turn: Turn | null = null;
  /** The last turn with a picture, and what has run since its beginning. */
  let last: { time: number; begun: number } | null = null;
  let page = 0;
  let causes = new Set<Cause>();
  let before: number | null = null;
  /** When the player has asked for a round that has no picture yet. */
  let asked: number | null = null;

  let start = 0;
  let gaps: Gap[] = [];
  const intervals = new Uint32Array(TENTHS + 1);
  let count = 0;
  let recent: [time: number, ms: number][] = [];
  let over = GAPS.map(() => 0);
  let work = { sum: 0, most: 0, draw: 0, steps: 0 };
  let levels: { at: number; level: string }[] = [];
  let changes = 0;
  /** Without a picture because the context of the canvas is lost: how many times, and when the last one began. */
  let lost = { times: 0, ms: 0, since: null as number | null };
  /** The last tasks that the browser calls long, for those that are not in a turn. */
  const tasks: [start: number, ms: number][] = [];

  const push = (from: number, ms: number, opening: boolean) => {
    GAPS.forEach((limit, i) => (over[i] += Number(ms > limit)));
    recent.push([from + ms, ms]);
    if (ms <= GAPS[0] || (gaps.length === KEPT && ms <= gaps[KEPT - 1].ms)) return;
    gaps.push({ at: Math.max(0, from - start) / 1000, ms, page, causes: [...(opening ? ['opening' as const] : []), ...causes] });
    gaps = gaps.sort((a, b) => b.ms - a.ms).slice(0, KEPT);
  };

  const stopLost = () => {
    if (turn && lost.since !== null && lost.since !== HIDDEN) lost.ms += turn.time - lost.since;
  };
  const join = (more: Iterable<Cause>) => {
    for (const cause of more) causes.add(cause);
  };
  /** Reads a turn that is over. */
  const close = ({ time, begun, live, drew, first, ...rest }: Turn) => {
    if (!live) {
      last = null;
      // While a round is on its way, all that runs is for its first picture. In a pause, only the last turn is.
      if (asked === null) {
        page = 0;
        causes = new Set();
      }
      page += rest.work;
      join(rest.causes);
      before = begun;
      return;
    }
    if (drew) {
      if (last !== null) {
        // A gap is what the player has seen. Without one, the turns of the screen are more regular than the page.
        // The turn that follows a gap comes at once, and its time makes up for all that was missed: it is not a second gap.
        const [shown, planned] = [begun - last.begun, time - last.time];
        const ms = shown > GAPS[0] || planned > GAPS[0] ? shown : planned;
        push(last.begun, ms, false);
        intervals[Math.min(TENTHS, Math.round(ms * 10))]++;
        count++;
        work.steps += Math.min(ms, BACKLOG) / STEP;
      } else {
        const from = first ? asked ?? before : before;
        if (from !== null && begun - from > GAPS[0]) push(from, begun - from, first);
      }
      asked = null;
      work.sum += rest.work;
      work.most = Math.max(work.most, rest.work);
      work.draw += rest.draw;
      last = { time, begun };
      page = 0;
      causes = new Set();
    } else if (!rest.causes.has('lost')) causes.add('card'); // the loop has left this picture out
    before = begun;
    page += rest.work;
    join(rest.causes);
  };
  /** The time between two pictures under which a share of them is. */
  const under = (share: number) => {
    let left = Math.floor(count * share);
    for (let i = 0; i < TENTHS; i++) if ((left -= intervals[i]) < 0) return i / 10;
    return TENTHS / 10;
  };

  const pace = {
    /** A turn of the screen. Several callbacks can have the same one. */
    turn(time: number, begun = time) {
      if (turn?.time === time) return;
      if (turn) close(turn);
      turn = { time, begun, live: false, drew: false, first: false, work: 0, draw: 0, causes: new Set() };
      while (recent.length > 0 && time - recent[0][0] > LOOK_BACK) recent.shift();
    },
    live() {
      if (turn) turn.live = true;
    },
    drew(ms: number) {
      if (!turn) return;
      turn.live = turn.drew = true;
      turn.draw += ms;
      stopLost();
      lost.since = null;
    },
    /** No picture: the context of the canvas is lost. */
    lost() {
      if (!turn) return;
      turn.live = true;
      turn.causes.add('lost');
      if (lost.since === null) lost.times++;
      if (lost.since === null || lost.since === HIDDEN) lost.since = turn.time;
    },
    /** The player has pressed a button. The last time before the first picture is when the round was asked for. */
    ask(time: number) {
      if (turn?.live) return;
      asked = time;
      page = 0;
      causes = new Set();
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
      if (levels.length > 0) {
        pace.note('level');
        changes++;
      }
      if (levels.length > CHANGES) levels.splice(1, 1);
      levels.push({ at: Math.max(0, (turn?.time ?? start) - start) / 1000, level });
    },
    task(from: number, ms: number) {
      tasks.push([from, ms]);
      if (tasks.length > 300) tasks.shift();
    },
    /** The page was hidden: no gap goes over it. */
    away() {
      // Still lost, but nobody looks at it.
      if (lost.since !== null) {
        stopLost();
        lost.since = HIDDEN;
      }
      turn = last = before = asked = null;
    },
    round() {
      start = asked ?? turn?.begun ?? start;
      if (turn) turn.first = true;
      last = before = null;
      if (asked === null) {
        page = 0;
        causes = new Set();
      }
      gaps = [];
      recent = [];
      intervals.fill(0);
      count = changes = 0;
      lost = { times: 0, ms: 0, since: null };
      over = GAPS.map(() => 0);
      work = { sum: 0, most: 0, draw: 0, steps: 0 };
      levels = [];
    },
    now() {
      const time = turn?.time ?? 0;
      return {
        perSecond: recent.filter(([end]) => time - end < 1000).length,
        // The one that goes on counts as well.
        longest: recent.reduce((most, [, ms]) => Math.max(most, ms), last !== null && turn?.live ? turn.begun - last.begun : 0),
      };
    },
    read() {
      const pictures = Math.max(1, count);
      const inTasks = (from: number, to: number) => tasks.reduce((sum, [begin, ms]) => sum + Math.max(0, Math.min(to, begin + ms) - Math.max(from, begin)), 0);
      return {
        seconds: Math.max(0, (turn?.time ?? start) - start) / 1000,
        pictures: count,
        perSecond: count > 0 ? { middle: 1000 / under(0.5), worst: 1000 / under(0.95) } : null,
        over,
        gaps: gaps.map((gap): Gap => {
          const from = start + gap.at * 1000;
          return { ...gap, page: Math.min(gap.ms, Math.max(gap.page, inTasks(from, from + gap.ms))) };
        }),
        work: { mean: work.sum / pictures, most: work.most },
        /** What is not the drawing, for each step of the rules. */
        step: work.steps > 0 ? Math.max(0, work.sum - work.draw) / work.steps : 0,
        levels,
        changes,
        lost: { times: lost.times, seconds: (lost.ms + (lost.since === null || lost.since === HIDDEN ? 0 : (turn?.time ?? lost.since) - lost.since)) / 1000 },
      };
    },
  };
  return pace;
}
export type Pace = ReturnType<typeof createPace>;
