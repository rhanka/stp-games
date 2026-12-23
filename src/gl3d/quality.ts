/** How much light a device can afford, chosen by the time that its frames really take. */

export type Level = 'high' | 'medium' | 'low';

export interface Quality {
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
  high: { taps: 8, reads: 2, fine: true, window: true, pixelRatio: 2 },
  medium: { taps: 4, reads: 1, fine: true, window: true, pixelRatio: 1.5 },
  low: { taps: 0, reads: 0, fine: false, window: false, pixelRatio: 1.25 },
};
const LEVELS: readonly Level[] = ['low', 'medium', 'high'];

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
/** Longer than this, the game was not running: a pause, another tab. */
const GAP = 100;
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

/** The level of one opened view. It never goes up while the view is open. */
export class QualityMeter {
  private readonly store: Store | null;
  private readonly now: () => number;
  private readonly kept: Kept;
  private seen = 0;
  private sum = 0;
  private slow = 0;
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

  /** Takes the milliseconds between two frames that were drawn. Returns true when the level has just gone down. */
  add(milliseconds: number): boolean {
    if (!(milliseconds > 0) || milliseconds > GAP) return false;
    this.seen++;
    if (this.seen <= WARM_UP) return false;
    this.total += milliseconds;
    this.frames++;
    this.slow = milliseconds > SLOW ? this.slow + 1 : 0;
    if (this.seen <= WARM_UP + TRIAL) this.sum += milliseconds;
    const failed = this.seen === WARM_UP + TRIAL && this.sum / TRIAL > TRIAL_LIMIT;
    if (!failed && this.slow < SLOW_FRAMES) return false;
    const lower = LEVELS[LEVELS.indexOf(this.level) - 1];
    this.slow = 0;
    if (lower === undefined) return false;
    Object.assign(this.kept, { level: lower, since: this.now(), last: null });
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
