import { deviceKey, localStore } from '../core/storage';
/** How much light a device can afford, chosen by the time that its frames really take. */

export type Level = 'high' | 'medium' | 'low' | 'plain';

export interface Quality {
  /** Whether the shaders of the lights and of the materials are used. Without them, each shape has its plain colour under a soft light. */
  lit: boolean;
  /** Comparisons with the shadow map; 0: no map, soft discs instead. */
  taps: 0 | 4 | 8;
  /** Looks at the height map. */
  reads: 0 | 1 | 2;
  /** Whether the grain has its fine part, and whether glossy things reflect the window. */
  fine: boolean;
  window: boolean;
  /** Device pixels per CSS pixel, at most. */
  pixelRatio: number;
}

export const QUALITIES: Readonly<Record<Level, Quality>> = {
  high: { lit: true, taps: 8, reads: 2, fine: true, window: true, pixelRatio: 2 },
  medium: { lit: true, taps: 4, reads: 1, fine: true, window: true, pixelRatio: 1.5 },
  low: { lit: true, taps: 0, reads: 0, fine: false, window: false, pixelRatio: 1.25 },
  /** For a device without a graphics card, where every lit pixel is worked out by the processor. */
  plain: { lit: false, taps: 0, reads: 0, fine: false, window: false, pixelRatio: 1.25 },
};
/** What the player asks for: what the device can hold, the richest picture, or a light one. */
export type ImageChoice = 'auto' | 'belle' | 'fluide';
/** Chooses the level of a view from the times of its frames. */
export interface Meter {
  readonly level: Level;
  /** Undefined: `auto`. */
  image?: ImageChoice;
  /** At the start of a round. Both return true when the level has changed. */
  begin(): boolean;
  add(interval: number, work?: number): boolean;
  /** At the end of a round, or of the view. */
  end(): void;
}

/** From the lightest to the richest. */
export const LEVELS: readonly Level[] = ['plain', 'low', 'medium', 'high'];

/** Pixels of the canvas, at most. */
export const MOST_PIXELS = 1_100_000;

/** Device pixels per CSS pixel of a scene. Never under the ones of a plain screen: texts are drawn on the same canvas. */
export function pixelRatioFor({ pixelRatio }: Quality, cssWidth: number, cssHeight: number, device: number): number {
  const affordable = Math.min(pixelRatio, Math.sqrt(MOST_PIXELS / Math.max(1, cssWidth * cssHeight)));
  return Math.min(device, Math.max(affordable, 1));
}

export const QUALITY_KEY = deviceKey('3d-quality');
const DAY = 24 * 3600 * 1000;
/** Of the first frames, which pay for the shaders, then of the frames whose average is the test of the device. */
const WARM_UP = 10;
const TRIAL = 30;
/** Milliseconds. Above the first one on average, or above the second one during `SLOW_FRAMES` frames, the device is too slow. */
const TRIAL_LIMIT = 19;
const SLOW = 20;
const SLOW_FRAMES = 45;
/** Both limits of `low`, the last level with lights, instead of 19 and 20: a phone that shows 30 images per second keeps them. */
const SLOW_WITHOUT = 40;
/**
 * A frame longer than this is long. The first one of a row never counts: it builds the shaders, or follows a pause or a hidden page. The
 * next ones are a device far too slow, which must not wait for an average.
 */
const GAP = 100;
/** Milliseconds of long frames that count, in one row, that are enough to go down by two levels, or to the last one when they are longer than `FAR`. */
const STRUGGLE = 1500;
const FAR = 250;
/** The same for a level that is only tried: it must leave the player alone within a second or two. */
const TRIAL_STRUGGLE = 1000;
/** Milliseconds of frames after the first ones that are enough to judge a trial, when they come before the `TRIAL` frames. */
const TRIAL_TIME = 1000;
/** The average of a round that leaves room for more. */
const FAST = 17.5;
/** Frames that make an average worth keeping: two seconds. */
const ENOUGH = 120;
/** Each time there are that many, the frames of before count for half: the end of a round tells more about the next one than its start. */
const RECENT = 2 * ENOUGH;
/** Rounds without a trial after the second fall. */
const WAIT = 5;
/** Rounds in a row that the best level, or one found by a trial, must hold before the falls are forgotten. */
const HOLD = 3;

interface Kept {
  /** Of the next round, unless it tries a better one. */
  level: Level;
  /** Time of the last fall. */
  since: number;
  /** Average of the last round at this level. */
  last: number | null;
  /** The level before a fall, until it has been tried again. */
  best: Level | null;
  /** Rounds with a fall that are not forgotten, trials included. The next trial waits for the next round, for `WAIT` rounds, then for a day. */
  falls: number;
  /** How many of these rounds are left. */
  wait: number;
  /** Rounds that the best level, or one found by a trial, has held since the last fall. */
  held: number;
}
const NEW: Kept = { level: 'high', since: 0, last: null, best: null, falls: 0, wait: 0, held: 0 };
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const pageStore = (): Store | null => {
  try {
    return localStore() ?? null;
  } catch {
    return null; // refused by the browser
  }
};

function read(store: Store | null, now: number): Kept {
  try {
    const kept = JSON.parse(store?.getItem(QUALITY_KEY) ?? 'null') as Partial<Kept> | null;
    if (kept && LEVELS.includes(kept.level!) && Number.isFinite(kept.since)) {
      const { level, since, best = null, falls, wait = 0, held = 0 } = kept as Kept;
      const last = typeof kept.last === 'number' ? kept.last : null;
      if (Number.isFinite(falls)) return { level, since: Math.min(since, now), last, best: LEVELS.includes(best!) ? best : null, falls, wait, held };
      // Stored by 0.6.0 to 0.9.0, which kept a slow moment for days: as if the device had just fallen from the best level.
      return { ...NEW, level, since: now, last, ...(level !== 'high' && { best: 'high', falls: 1 }) };
    }
  } catch {
    // Unreadable: as for a new device.
  }
  return { ...NEW, since: now };
}

/** A phone that saves its battery holds its frames at 30 per second. One that needs no more than this for a frame would keep up with 60. */
const LIGHT_WORK = 14;

/**
 * What a frame cost: the time since the last one, or the time of its `work` when the device had finished long before and only waited.
 * After a pause too, only the work counts. Without a measure of it, a long wait counts as slow.
 */
export const costOf = (interval: number, work: number | undefined): number =>
  work !== undefined && (work <= LIGHT_WORK || interval > GAP) && work < interval ? work : interval;

/** Milliseconds between two looks at a frame that the graphics card draws. */
const LOOK_EVERY = 3;
/** Frames that come faster have nothing to explain. */
const LONG = 18;

/** Measures how long the page and the graphics card really work on a frame. It watches only when the frames come slowly. */
export class WorkClock {
  private readonly gl: WebGL2RenderingContext;
  private start = 0;
  private fence: WebGLSync | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private work: number | undefined;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
  }

  /** Milliseconds of the work of the last frame that was watched, once it is known. */
  get last(): number | undefined {
    return this.work;
  }

  /** At the start of a frame, `interval` after the last one. */
  begin(now: number) {
    this.forget();
    this.start = now;
  }

  /** Once everything of the frame has been sent. `interval` is 0 for the first frame after a still picture: the next one can be long. */
  end(interval: number) {
    if (interval > 0 && interval <= LONG) return;
    const { gl } = this;
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    // A browser tells the end of the work between two tasks only.
    const look = () => {
      if (!this.fence) return;
      const state = gl.clientWaitSync(this.fence, gl.SYNC_FLUSH_COMMANDS_BIT, 0);
      if (state === gl.TIMEOUT_EXPIRED) {
        this.timer = setTimeout(look, LOOK_EVERY);
        return;
      }
      const work = performance.now() - this.start;
      this.forget();
      if (state !== gl.WAIT_FAILED) this.work = work;
    };
    this.timer = setTimeout(look, LOOK_EVERY);
  }

  /** A frame that is not finished when the next one begins has no measure: it took all the time there was. */
  forget() {
    clearTimeout(this.timer);
    if (this.fence) this.gl.deleteSync(this.fence);
    this.fence = null;
    this.work = undefined;
  }
}

/**
 * The level of one opened view. It goes up only when a round begins: after a fluid round, the next one tries the level that the device had
 * before a recent fall, or else the one above. A trial that fails goes back at once, and the next one waits longer. A level that comes from
 * a few long frames is for this round only, until the device proves slow there too, or falls again in the next one: a good device that had
 * a bad start finds its level again.
 */
export class QualityMeter implements Meter {
  image?: ImageChoice;
  private readonly store: Store | null;
  private readonly now: () => number;
  private kept: Kept;
  private current: Level;
  /** During a trial, what to come back to: the state before it, and whether the better level has lasted long enough to be kept. */
  private trial: { before: Kept; passed: boolean } | null = null;
  /** The fall of this round is already counted. */
  private fell = false;
  private seen = 0;
  private sum = 0;
  private slow = 0;
  /** Long frames in a row, and the milliseconds of those that count. */
  private row = 0;
  private struggle = 0;
  /** Whether the level may be kept for the next round, and until then, how many more slow frames than others it had. */
  private sure = true;
  private late = 0;
  private total = 0;
  private frames = 0;

  /** `most` is the level of a round that goes on in a new view: it stays the best one of this view, until `begin`. */
  constructor(store: Store | null = pageStore(), now: () => number = Date.now, most: Level = 'high') {
    this.store = store;
    this.now = now;
    this.kept = read(store, now());
    this.current = LEVELS[Math.min(LEVELS.indexOf(most), LEVELS.indexOf(this.kept.level))];
    this.sure = this.current === this.kept.level;
  }

  get level(): Level {
    const { image } = this;
    return image === 'belle' ? 'high' : image === 'fluide' && LEVELS.indexOf(this.current) > 1 ? 'low' : this.current;
  }

  /** At the start of a round, before its first frame. Returns true when the level is no longer the one of the view. */
  begin(): boolean {
    this.end();
    if (this.image && this.image !== 'auto') return false; // the player has chosen
    const { kept } = this;
    const shown = this.current;
    this.current = kept.level;
    this.trial = null;
    this.fell = false;
    this.sure = true;
    this.restart();
    const { level, since, last, falls, wait, held } = kept;
    const recent = this.now() - since < DAY;
    const due = held > 0 || falls < 2 || (falls === 2 ? wait === 0 : !recent);
    if (due && level !== 'high' && last !== null && last < FAST) {
      this.trial = { before: { ...kept }, passed: false };
      this.current = (recent && kept.best) || LEVELS[LEVELS.indexOf(level) + 1];
      // Counted as a fall until it passes: a page closed in the middle of it does not try again at once.
      Object.assign(kept, { since: this.now(), best: null, falls: falls + 1, wait: WAIT, held: 0 });
      this.save();
    } else if (wait > 0) {
      kept.wait--;
      this.save();
    }
    return this.current !== shown;
  }

  /**
   * Takes the milliseconds between two frames that were drawn, and those of the work of the first one when they are known. Returns true
   * when the level has just gone down.
   */
  add(interval: number, work?: number): boolean {
    if (!(interval > 0) || this.level !== this.current) return false;
    const milliseconds = costOf(interval, work);
    if (!this.sure) {
      this.late = Math.max(0, this.late + (milliseconds > SLOW ? 1 : -1));
      if (this.late >= TRIAL) {
        this.sure = true;
        this.keepFall();
      }
    }
    if (milliseconds > GAP) {
      if (this.row++ > 0) this.struggle += milliseconds;
      if (this.struggle < (this.trial?.passed === false ? TRIAL_STRUGGLE : STRUGGLE)) return false;
      // Each level costs about half of the one above: at once to the one that can do, instead of one slow trial after the other.
      // No start has that many long frames: such a row is a proof by itself.
      return this.lower(milliseconds > FAR ? LEVELS.length : 2, this.row > WARM_UP);
    }
    this.row = this.struggle = 0;
    const last = this.current === 'low';
    this.seen++;
    if (this.seen <= WARM_UP) return false;
    this.total += milliseconds;
    this.frames++;
    this.slow = milliseconds > (last ? SLOW_WITHOUT : SLOW) ? this.slow + 1 : 0;
    const judged = this.seen - WARM_UP;
    if (judged <= TRIAL) {
      this.sum += milliseconds;
      const ripe = judged === TRIAL || (this.trial?.passed === false && this.sum >= TRIAL_TIME);
      if (ripe && this.sum / judged > (last ? SLOW_WITHOUT : TRIAL_LIMIT)) return this.lower(1);
    }
    if (this.slow >= SLOW_FRAMES) return this.lower(1);
    if (this.frames === RECENT) {
      this.total /= 2;
      this.frames /= 2;
    }
    if (judged === ENOUGH) this.note(); // the page can be closed without a word
    return false;
  }

  /** Goes down by some levels, as far as there are any, or back from a trial. Returns false at the lowest one. */
  private lower(steps: number, sure = this.sure): boolean {
    const at = LEVELS.indexOf(this.current);
    this.slow = this.row = this.struggle = 0;
    if (at === 0) return false;
    this.restart();
    if (this.trial) {
      const { level, last } = this.trial.before;
      this.current = level;
      Object.assign(this.kept, { level, last, held: 0 });
      this.trial = null;
      this.fell = true;
      this.save();
      return true;
    }
    this.current = LEVELS[Math.max(0, at - steps)];
    this.sure = sure || (!this.fell && this.kept.falls > 0);
    this.keepFall();
    return true;
  }

  /** Counts one fall for the round. When it is sure, the next round starts at the level of this one. */
  private keepFall() {
    const { kept } = this;
    if (this.sure) Object.assign(kept, { best: kept.best ?? kept.level, level: this.current, last: null });
    Object.assign(kept, { since: this.now(), held: 0, wait: WAIT, falls: kept.falls + (this.fell ? 0 : 1) });
    this.fell = true;
    this.save();
  }

  private restart() {
    this.seen = this.sum = this.slow = this.row = this.struggle = this.total = this.frames = this.late = 0;
  }

  /** Keeps how fast the level is, and the level itself when it was only tried. */
  private note() {
    if (this.frames < ENOUGH || !this.sure) return;
    const { kept, trial } = this;
    kept.last = this.total / this.frames;
    if (trial && !trial.passed) {
      trial.passed = true;
      kept.level = this.current;
      kept.held = 1;
    }
    this.save();
  }

  /** At the end of the round, or of the view: keeps how fast it was, for the next one. Without effect a second time. */
  end() {
    this.note();
    const { kept, trial } = this;
    if (trial && !trial.passed) {
      this.kept = trial.before; // too short to tell
      this.save();
    } else if (trial) {
      kept.falls = trial.before.falls;
      this.save();
    } else if (!this.fell && this.frames >= ENOUGH && kept.falls > 0 && (kept.held > 0 || kept.level === 'high')) {
      if (++kept.held >= HOLD) Object.assign(kept, { falls: 0, wait: 0, held: 0 });
      this.save();
    }
    this.trial = null;
    this.restart();
  }

  private save() {
    try {
      this.store?.setItem(QUALITY_KEY, JSON.stringify(this.kept));
    } catch {
      // Full or refused: the device is measured again next time.
    }
  }
}
