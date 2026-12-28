/** The step of a game that needs 60 pictures per second, chosen in its first frames and kept for each game. */
import { costOf, type ImageChoice, type Level, type Meter, pageStore, QUALITY_KEY, type Store } from './quality';

export interface Step {
  readonly level: Level;
  /** Share of the pixels on each side. */
  readonly ratio: number;
  /** What a frame takes there, beside the first step; only its order of size counts. */
  readonly cost: number;
  /** Milliseconds of a frame that are still good enough there, when the next step would lose too much. Default: 60 pictures per second. */
  readonly most?: number;
}

/** From the richest to the lightest: first the scenery is kept in a still picture, then the canvas loses pixels, then the lights go. */
export const STEPS: readonly Step[] = [
  { level: 'high', ratio: 1, cost: 1 },
  { level: 'medium', ratio: 1, cost: 0.42 },
  { level: 'medium', ratio: 0.8, cost: 0.32 },
  { level: 'low', ratio: 0.8, cost: 0.24 },
  { level: 'low', ratio: 0.62, cost: 0.17 },
  { level: 'plain', ratio: 0.62, cost: 0.12 },
];

/** Milliseconds between two turns of a screen: 60 per second, unless it was seen to be slower. */
const TURN = 1000 / 60;
/** The slowest screen that is believed: one that saves its battery. */
const LONGEST_TURN = 34;
/** In turns: a frame that keeps the pace, with a little room, and what the next step should need. */
const SLOW = 1.14;
const WANTED = 0.93;
/** The first frames build the shaders and the still picture. */
const WARM_UP = 4;
const WARM_TIME = 400;
/** Frames of the first look at a step, then of the others. The two longest ones of them never count: every device stumbles. */
const FIRST = 8;
const NEXT = 30;
/** Milliseconds that are enough for a look, when the frames are so long that they do not come. */
const LONG_LOOK = 600;
/** The same for the first look, which a round waits for: three frames can be enough. */
const FAR = 100;
/** Frames that prove a step during a round, those that are enough when it ends, and their average, in turns, that leaves room for a step above. */
const PROOF = 240;
const SHORT = 60;
const FAST = 1.032;
/** Rounds between two tries of the step above, at most. */
const MOST_WAIT = 32;

interface Kept {
  step: number;
  /** Rounds before the next try of the step above, then those that will follow it if it fails. */
  wait: number;
  next: number;
  /** The last round that was long enough was fluid. */
  room: boolean;
}

/** Turns of the screen that are watched. One that comes on time is enough to know its pace. */
const TURNS = 24;
let turn = TURN;
let watch = 0;

/**
 * Learns the pace of the screen while no frame is drawn: 50 turns per second on some of them, 30 when the device saves its battery. A device that
 * draws a picture for each turn cannot do better, whatever its step is. The shortest time counts: a busy page makes the others longer.
 */
export function watchScreen() {
  if (typeof requestAnimationFrame !== 'function') return;
  const mine = ++watch;
  let [last, count, shortest] = [0, 0, Infinity];
  const look = (now: number) => {
    if (mine !== watch) return;
    if (last > 0 && now - last > 4) {
      shortest = Math.min(shortest, now - last);
      count++;
    }
    last = now;
    if (count < TURNS) requestAnimationFrame(look);
    else turn = shortest > LONGEST_TURN ? TURN : Math.max(TURN, shortest);
  };
  requestAnimationFrame(look);
}
// The game is loaded on its first page, where nothing moves.
watchScreen();

export const keyOf = (name: string) => `${QUALITY_KEY}.${name}`;
const read = (store: Store | null, key: string) => {
  try {
    return JSON.parse(store?.getItem(key) ?? 'null') as Record<string, unknown> | null;
  } catch {
    return null;
  }
};
/** For this visit, when the device refuses to store anything. */
const visit = new Map<string, Kept>();

export class FluidMeter implements Meter {
  image?: ImageChoice;
  private readonly key: string;
  private readonly store: Store | null;
  private readonly steps: readonly Step[];
  private readonly kept: Kept;
  private at: number;
  /** The step above is tried in this round. */
  private trying = false;
  private before = { wait: 0, next: 1 };
  private seen = 0;
  private warm = 0;
  /** Of the look that goes on. */
  private count = 0;
  private sum = 0;
  private longest = 0;
  private second = 0;
  /** Frames in a row that came sooner than the screen was believed to turn. */
  private early = 0;
  /** The work of these frames, where it is known: a frame of 20 ms waits for the second turn of the screen, and seems to take 33. */
  private worked = 0;
  private looks = 0;
  /** The step is not a guess: it was kept by a round, or has been looked at in this one. */
  private known: boolean;
  busy = false;
  /** What a frame costs, when a lighter step must wait for the end of what is on its way. */
  private due = 0;
  /** Of the round. */
  private frames = 0;
  private total = 0;

  /** `most`: the level of a round that goes on in a new view. */
  constructor(name = 'game', most?: Level, store: Store | null = pageStore(), steps = STEPS) {
    this.store = store;
    this.steps = steps;
    this.key = keyOf(name);
    const { step, wait, next, room } = read(store, this.key) ?? visit.get(this.key) ?? {};
    const known = typeof step === 'number' && steps[step] !== undefined;
    this.known = known;
    this.kept = known
      ? { step, wait: Number(wait) || 0, next: Number(next) || 1, room: room === true }
      // A device that is slow in the other games starts light, and climbs after a fluid round. Below that, each game has reasons of its own.
      : { step: this.first(read(store, QUALITY_KEY)?.level), wait: 0, next: 1, room: false };
    this.at = Math.max(this.kept.step, this.first(most));
  }

  /** The richest step of a level. */
  private first(level: unknown): number {
    return Math.max(0, this.steps.findIndex((step) => step.level === level));
  }

  /** The place in `STEPS`. */
  get step(): number {
    return this.image === 'belle' ? 0 : this.image === 'fluide' ? Math.max(this.first('low'), this.at) : this.at;
  }

  get level(): Level {
    return this.steps[this.step].level;
  }

  get ratio(): number {
    return this.steps[this.step].ratio;
  }

  get settled(): boolean {
    return this.known || this.image === 'belle';
  }

  begin(): boolean {
    const { kept, step } = this;
    this.end();
    this.at = kept.step;
    // Half of the way at once, until a try fails: a step that comes from a bad moment is forgotten in a few rounds. Only a step that is seen is proved.
    const goal = Math.max(kept.next > 1 ? kept.step - 1 : kept.step >> 1, this.image === 'fluide' ? this.first('low') : 0);
    if (kept.wait > 0) kept.wait--;
    else if (goal < kept.step && this.image !== 'belle' && kept.room) {
      this.at = goal;
      this.trying = true;
      this.known = false;
      this.before = { wait: kept.wait, next: kept.next };
      // As if it had failed, until it is proved: a page closed in the middle of it does not try again at once.
      kept.next = Math.min(MOST_WAIT, kept.next * 2);
      kept.wait = kept.next;
    }
    // A guess is not kept: the next visit would take it for what this device has shown.
    if (this.known || this.trying) this.save();
    this.restart();
    return this.step !== step;
  }

  add(interval: number, work?: number): boolean {
    watch++; // the page is no longer at rest
    if (!(interval > 0) || this.image === 'belle') return false;
    this.early = interval < 0.75 * turn ? this.early + 1 : 0;
    if (this.early > 2) turn = TURN;
    const cost = costOf(interval, work);
    if (this.due > 0 && !this.busy) return this.lower(this.due);
    this.seen++;
    if (this.seen <= WARM_UP && this.warm < WARM_TIME) {
      this.warm += interval;
      return false;
    }
    this.frames++;
    this.total += cost;
    this.count++;
    this.sum += cost;
    this.second = Math.max(this.second, Math.min(this.longest, cost));
    this.longest = Math.max(this.longest, cost);
    this.worked += Math.min(interval, work ?? interval);
    const [most, long] = this.looks === 0 ? [FIRST, FAR] : [NEXT, LONG_LOOK];
    const rest = this.sum - this.longest - this.second;
    if (this.count < most && (this.count < 3 || rest < long)) return false;
    const mean = rest / (this.count - 2);
    this.looks++;
    this.known = true;
    this.due = mean > Math.max(SLOW * turn, this.steps[this.step].most ?? 0) ? Math.min(mean, this.worked / this.count) : 0;
    this.count = this.sum = this.longest = this.second = this.worked = 0;
    if (this.due > 0) return !this.busy && this.lower(this.due);
    if (this.trying && this.frames >= PROOF) this.pass();
    else if (this.looks < 2) this.save(); // no longer a guess
    return false;
  }

  /** At once to the first step that can do, instead of one slow look after the other. */
  private lower(work: number): boolean {
    this.due = 0;
    const { step, steps } = this;
    const last = steps.length - 1;
    if (step === last) return false;
    const { kept } = this;
    kept.room = false;
    if (this.trying) {
      this.trying = false;
      this.at = kept.step;
    } else {
      let to = step + 1;
      while (to < last && steps[to].cost > steps[step].cost * (Math.max(WANTED * turn, steps[to].most ?? 0) / work)) to++;
      this.at = kept.step = to;
      kept.wait = kept.next;
    }
    this.save();
    this.restart();
    return true;
  }

  /** The better step stays. */
  private pass() {
    this.trying = false;
    Object.assign(this.kept, { step: this.at, wait: 0, next: 1 });
    this.save();
  }

  end() {
    const { kept } = this;
    if (this.due > 0) this.lower(this.due); // for the next round
    if (this.frames >= SHORT) {
      const mean = this.total / this.frames;
      if (this.trying && mean <= SLOW * turn) this.pass();
      kept.room = mean < FAST * turn;
      this.save();
    } else if (this.trying) {
      Object.assign(kept, this.before); // too short to tell
      this.save();
    }
    if (this.frames > 0) watchScreen();
    this.trying = false;
    this.at = Math.max(this.at, this.kept.step);
    this.frames = this.total = 0;
  }

  /** Starts a fresh sample at the current step. */
  restart() {
    this.seen = this.warm = this.count = this.sum = this.longest = this.second = this.worked = this.looks = this.frames = this.total = 0;
  }

  private save() {
    try {
      // Without a store as well, this throws.
      this.store!.setItem(this.key, JSON.stringify(this.kept));
    } catch {
      visit.set(this.key, this.kept);
    }
  }
}
