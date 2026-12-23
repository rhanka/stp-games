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
/** From the lightest to the richest. */
const LEVELS: readonly Level[] = ['plain', 'low', 'medium', 'high'];

/** Pixels of the canvas, at most. */
const MOST_PIXELS = 1_100_000;

/** Device pixels per CSS pixel of a scene. Never under the ones of a plain screen: texts are drawn on the same canvas. */
export function pixelRatioFor({ pixelRatio }: Quality, cssWidth: number, cssHeight: number, device: number): number {
  const affordable = Math.min(pixelRatio, Math.sqrt(MOST_PIXELS / Math.max(1, cssWidth * cssHeight)));
  return Math.min(device, Math.max(affordable, 1));
}

export const QUALITY_KEY = 'stp-games.3d-quality';
const DAY = 24 * 3600 * 1000;
/** Of the first frames, which pay for the shaders, then of the frames whose average is the test of the device. */
const WARM_UP = 10;
const TRIAL = 30;
/** Milliseconds. Above the first one on average, or above the second one during `SLOW_FRAMES` frames, the device is too slow. */
const TRIAL_LIMIT = 19;
const SLOW = 20;
const SLOW_FRAMES = 45;
/** Both limits of the last level with lights: a phone that shows 30 images per second keeps them. */
const SLOW_WITHOUT = 40;
/** One frame longer than this is a pause, another tab or a hitch. Several in a row are a device far too slow, which must not wait for an average. */
const GAP = 100;
/** Milliseconds of such frames in a row that are enough to go down, and what one of them counts at most: so there are always two or more. */
const STRUGGLE = 500;
const MOST_OF_ONE = STRUGGLE / 2;
/** The average of a round that leaves room for more. */
const FAST = 17.5;
/** Frames that make an average worth keeping. */
const ENOUGH = 300;

interface Kept { level: Level; since: number; last: number | null }
type Store = Pick<Storage, 'getItem' | 'setItem'>;

const pageStore = (): Store | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // refused by the browser
  }
};

function read(store: Store | null, now: number): Kept {
  try {
    const kept = JSON.parse(store?.getItem(QUALITY_KEY) ?? 'null') as Partial<Kept> | null;
    if (kept && LEVELS.includes(kept.level!) && Number.isFinite(kept.since)) {
      return { level: kept.level!, since: Math.min(kept.since!, now), last: typeof kept.last === 'number' ? kept.last : null };
    }
  } catch {
    // Unreadable: as for a new device.
  }
  return { level: 'high', since: now, last: null };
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

/** The level of one opened view. It never goes up while the view is open. */
export class QualityMeter {
  private readonly store: Store | null;
  private readonly now: () => number;
  private readonly kept: Kept;
  private seen = 0;
  private sum = 0;
  private slow = 0;
  private struggle = 0;
  private total = 0;
  private frames = 0;

  constructor(store: Store | null = pageStore(), now: () => number = Date.now) {
    this.store = store;
    this.now = now;
    const kept = read(store, now());
    const next = LEVELS[LEVELS.indexOf(kept.level) + 1];
    const better = next !== undefined && kept.last !== null && kept.last < FAST && now() - kept.since >= DAY;
    this.kept = better ? { level: next, since: now(), last: null } : kept;
    if (better) this.save();
  }

  get level(): Level {
    return this.kept.level;
  }

  /**
   * Takes the milliseconds between two frames that were drawn, and those of the work of the first one when they are known. Returns true
   * when the level has just gone down.
   */
  add(interval: number, work?: number): boolean {
    if (!(interval > 0)) return false;
    const milliseconds = costOf(interval, work);
    if (milliseconds > GAP) {
      this.struggle += Math.min(milliseconds, MOST_OF_ONE);
      // Each level costs about half of the one above: at once to the one that can do, instead of one slow trial after the other.
      return this.struggle >= STRUGGLE && this.lower(milliseconds >= MOST_OF_ONE ? LEVELS.length : 2);
    }
    this.struggle = 0;
    const last = this.level === 'low';
    this.seen++;
    if (this.seen <= WARM_UP) return false;
    this.total += milliseconds;
    this.frames++;
    this.slow = milliseconds > (last ? SLOW_WITHOUT : SLOW) ? this.slow + 1 : 0;
    if (this.seen <= WARM_UP + TRIAL) this.sum += milliseconds;
    const failed = this.seen === WARM_UP + TRIAL && this.sum / TRIAL > (last ? SLOW_WITHOUT : TRIAL_LIMIT);
    return (failed || this.slow >= SLOW_FRAMES) && this.lower(1);
  }

  /** Goes down by some levels, as far as there are any. Returns false at the lowest one. */
  private lower(steps: number): boolean {
    const at = LEVELS.indexOf(this.level);
    this.slow = this.struggle = 0;
    if (at === 0) return false;
    Object.assign(this.kept, { level: LEVELS[Math.max(0, at - steps)], since: this.now(), last: null });
    this.seen = this.sum = this.total = this.frames = 0;
    this.save();
    return true;
  }

  /** At the end of the view: keeps how fast it was, for the next one. */
  end() {
    if (this.frames < ENOUGH) return;
    this.kept.last = this.total / this.frames;
    this.save();
  }

  private save() {
    try {
      this.store?.setItem(QUALITY_KEY, JSON.stringify(this.kept));
    } catch {
      // Full or refused: the device is measured again next time.
    }
  }
}
