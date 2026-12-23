/** The step of a game that needs 60 pictures per second, chosen in its first frames and kept for each game. */
import { costOf, type ImageChoice, type Level, type Meter, pageStore, QUALITY_KEY, type Store } from './quality';

/**
 * From the richest to the lightest: first the scenery is kept in a still picture, then the canvas loses pixels, then the lights go. `ratio`: share of
 * the pixels of the level on each side. `cost`: what a frame takes there, beside the first step; only its order of size counts.
 */
export const STEPS: readonly { level: Level; ratio: number; cost: number }[] = [
  { level: 'high', ratio: 1, cost: 1 },
  { level: 'medium', ratio: 1, cost: 0.42 },
  { level: 'medium', ratio: 0.8, cost: 0.32 },
  { level: 'low', ratio: 0.8, cost: 0.24 },
  { level: 'low', ratio: 0.62, cost: 0.17 },
  { level: 'plain', ratio: 0.62, cost: 0.12 },
];
const LAST = STEPS.length - 1;
const EASY = STEPS.findIndex(({ level }) => level === 'low');

/** Milliseconds: of a frame at 60 per second, with a little room, and what the next step should need. */
const SLOW = 19;
const WANTED = 15.5;
/** The first frames build the shaders and the still picture. */
const WARM_UP = 4;
const WARM_TIME = 400;
/** Frames of the first look at a step, then of the others. The longest one of them never counts: every device stumbles. */
const FIRST = 8;
const NEXT = 30;
/** Milliseconds that are enough for a look, when the frames are so long that they do not come. */
const LONG_LOOK = 600;
/** Frames of a round that prove a step, and their average that leaves room for the one above. */
const PROOF = 240;
const FAST = 17.2;
/** Rounds between two tries of the step above, at most. */
const MOST_WAIT = 32;

interface Kept {
  step: number;
  /** Rounds before the next try of the step above, then those that will follow it if it fails. */
  wait: number;
  next: number;
  /** The last round was fluid from its start to its end. */
  room: boolean;
}

export const keyOf = (name: string) => `${QUALITY_KEY}.${name}`;
const read = (store: Store | null, key: string) => {
  try {
    return JSON.parse(store?.getItem(key) ?? 'null') as Record<string, unknown> | null;
  } catch {
    return null;
  }
};
const stepOf = (level: unknown) => Math.max(0, STEPS.findIndex((step) => step.level === level));
/** For this visit, when the device refuses to store anything. */
const visit = new Map<string, Kept>();

export class FluidMeter implements Meter {
  image?: ImageChoice;
  private readonly key: string;
  private readonly kept: Kept;
  private at: number;
  /** The step above is tried in this round. */
  private trying = false;
  private seen = 0;
  private warm = 0;
  /** Of the look that goes on. */
  private count = 0;
  private sum = 0;
  private longest = 0;
  /** The work of these frames, where it is known: a frame of 20 ms waits for the second turn of the screen, and seems to take 33. */
  private worked = 0;
  private looks = 0;
  /** Of the round. */
  private frames = 0;
  private total = 0;

  /** `most`: the level of a round that goes on in a new view. */
  constructor(name = 'game', most?: Level, private readonly store: Store | null = pageStore()) {
    this.key = keyOf(name);
    const { step, wait, next, room } = read(store, this.key) ?? visit.get(this.key) ?? {};
    // At the first visit, what the other games have learnt of this device is a good start.
    this.kept = typeof step === 'number' && STEPS[step]
      ? { step, wait: Number(wait) || 0, next: Number(next) || 1, room: room === true }
      : { step: stepOf(read(store, QUALITY_KEY)?.level), wait: 0, next: 1, room: false };
    this.at = Math.max(this.kept.step, stepOf(most));
  }

  /** The place in `STEPS`. */
  get step(): number {
    return this.image === 'belle' ? 0 : this.image === 'fluide' ? Math.max(EASY, this.at) : this.at;
  }

  get level(): Level {
    return STEPS[this.step].level;
  }

  get ratio(): number {
    return STEPS[this.step].ratio;
  }

  begin(): boolean {
    const { kept, step } = this;
    this.end();
    this.at = kept.step;
    if (kept.wait > 0) kept.wait--;
    else if (kept.step > 0 && this.image !== 'belle' && this.step === kept.step && kept.room) {
      this.at = kept.step - 1;
      this.trying = true;
      // As if it had failed, until it is proved: a page closed in the middle of it does not try again at once.
      kept.next = Math.min(MOST_WAIT, kept.next * 2);
      kept.wait = kept.next;
    }
    kept.room = false;
    this.save();
    this.restart();
    return this.step !== step;
  }

  add(interval: number, work?: number): boolean {
    if (!(interval > 0) || this.image === 'belle') return false;
    const cost = costOf(interval, work);
    this.seen++;
    if (this.seen <= WARM_UP && this.warm < WARM_TIME) {
      this.warm += interval;
      return false;
    }
    this.frames++;
    this.total += cost;
    this.count++;
    this.sum += cost;
    this.longest = Math.max(this.longest, cost);
    this.worked += Math.min(interval, work ?? interval);
    const ripe = this.count >= (this.looks === 0 ? FIRST : NEXT) || (this.count > 2 && this.sum - this.longest >= LONG_LOOK);
    if (!ripe) return false;
    const mean = (this.sum - this.longest) / (this.count - 1);
    const worked = this.worked / this.count;
    this.looks++;
    this.count = this.sum = this.longest = this.worked = 0;
    if (mean <= SLOW) {
      if (this.trying && this.frames >= PROOF) this.pass();
      return false;
    }
    return this.lower(Math.min(mean, worked));
  }

  /** At once to the first step that can do, instead of one slow look after the other. */
  private lower(work: number): boolean {
    const { step } = this;
    if (step === LAST) return false;
    const { kept } = this;
    if (this.trying) {
      this.trying = false;
      this.at = kept.step;
    } else {
      const share = WANTED / work;
      let to = step + 1;
      while (to < LAST && STEPS[to].cost > STEPS[step].cost * share) to++;
      this.at = kept.step = to;
      kept.wait = kept.next;
      this.save();
    }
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
    if (this.frames >= PROOF) {
      if (this.trying) this.pass();
      this.kept.room = this.total / this.frames < FAST;
      this.save();
    }
    this.trying = false;
    this.at = Math.max(this.at, this.kept.step);
    this.frames = this.total = 0;
  }

  private restart() {
    this.seen = this.warm = this.count = this.sum = this.longest = this.worked = this.looks = this.frames = this.total = 0;
  }

  private save() {
    try {
      if (!this.store) throw new Error('no store');
      this.store.setItem(this.key, JSON.stringify(this.kept));
    } catch {
      visit.set(this.key, this.kept);
    }
  }
}
