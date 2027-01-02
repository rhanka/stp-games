import { costOf } from '../../../gl3d/quality';
import { FluidMeter } from '@sentropic/scene/fluidMeter';
import type { SceneInit } from '../../../gl3d/scene';

const SLOW = 80;
const GAP = 500;
const WARM_FRAMES = 30;
const WARM_SLOW_MS = 1500;
const QUICK = 38;
const RECOVERY_MS = 5000;
const LEAST_RATIO = 0.375;
const MIN_SPACING = 33;
const MAX_SPACING = 250;

// Sample every animation callback, including the ones where a busy GPU skips the draw.
// Use the median to exclude hitches and keep the fastest stable cadence of this round.
class Display {
  #last = 0;
  #samples: number[] = [];
  #known = false;
  hz = 60;

  get turn() { return 1000 / this.hz; }
  get budget() { return Math.floor(this.hz / 30) * this.turn; }
  get limit() { return this.budget + Math.max(2.5, this.turn * .14); }

  tick(now: number) {
    const elapsed = now - this.#last;
    this.#last = now;
    if (elapsed < 5 || elapsed > 42) return;
    this.#samples.push(elapsed);
    if (this.#samples.length < 12) return;
    const sorted = this.#samples.sort((a, b) => a - b);
    const period = (sorted[5] + sorted[6]) / 2;
    const hz = [30, 50, 60, 90, 120].reduce((best, rate) =>
      Math.abs(period - 1000 / rate) < Math.abs(period - 1000 / best) ? rate : best);
    this.hz = this.#known ? Math.max(this.hz, hz) : hz;
    this.#known = true;
    this.#samples.length = 0;
  }

  reset() {
    this.hz = 60;
    this.#last = 0;
    this.#known = false;
    this.#samples.length = 0;
  }
}

/** Temporary resolution relief, independent of the quality the shared meter keeps. */
export class RunQuality {
  limited = false;
  #retried = false;
  #afterGap = false;
  #warm = 0;
  #slow = 0;
  #slowTime = 0;
  #quickTime = 0;

  warmUp() {
    this.#warm = this.#slow = this.#slowTime = this.#quickTime = 0;
    this.#afterGap = false;
  }

  newRound(startLight = false) {
    const changed = this.limited !== startLight;
    this.limited = startLight;
    this.#retried = false;
    this.warmUp();
    return changed;
  }

  add(interval: number, work?: number, slow = SLOW, quickLimit = QUICK): 'resize' | 'measure' | undefined {
    // A pause without a work measurement looks like one long frame. If long
    // intervals keep arriving, count them so a seconds-per-frame device can adapt.
    if (interval >= GAP && !this.#afterGap && !(work !== undefined && work >= SLOW)) {
      this.#afterGap = true;
      this.#slow = this.#slowTime = this.#quickTime = 0;
      return;
    }
    this.#afterGap = interval >= GAP;
    if (this.limited) {
      // The render loop deliberately leaves time between these pictures.
      const quick = interval < GAP && Math.min(work ?? interval, interval) <= quickLimit;
      this.#quickTime = quick ? this.#quickTime + interval : 0;
      if (this.#retried || this.#quickTime < RECOVERY_MS) return;
      this.#retried = true;
      this.limited = false;
      this.warmUp();
      return 'resize';
    }

    const cost = costOf(interval, work);
    this.#slow = cost >= slow ? this.#slow + 1 : 0;
    this.#slowTime = this.#slow > 0 ? this.#slowTime + cost : 0;
    if (this.#warm < WARM_FRAMES && this.#slowTime < WARM_SLOW_MS) {
      if (++this.#warm === WARM_FRAMES) this.#slow = this.#slowTime = 0;
      return;
    }
    if (this.#slow < 2) return this.#warm >= WARM_FRAMES ? 'measure' : undefined;
    this.limited = true;
    return 'resize';
  }
}

/** The ski's sampling and pacing policy, around the meter's usual quality steps. */
export class RunMeter extends FluidMeter {
  #relief = new RunQuality();
  readonly #display: Display;
  #lines = 720;
  #frames = 0;
  #total = 0;
  #peak = 0;
  #spareMs = 0;
  #climb: 'ready' | 'raised' | 'blocked' = 'ready';
  readonly software: boolean;
  spacing = MIN_SPACING;

  constructor(init: SceneInit, software = false) {
    // Preserve the five published hint indices. The emergency resolutions are
    // measured anew in each race and never written into the shared quality record.
    const display = new Display();
    super('par-les-cornes', init.level, init.memory ?? null, [
      { level: 'medium', ratio: 1, cost: 1, get most() { return display.limit; } },
      { level: 'medium', ratio: .84, cost: .72, get most() { return display.limit; } },
      { level: 'low', ratio: .95, cost: .58, get most() { return display.limit; } },
      { level: 'low', ratio: .8, cost: .43, get most() { return display.limit; } },
      { level: 'low', ratio: LEAST_RATIO, cost: 0.13 },
    ]);
    this.#display = display;
    this.software = software;
    this.resetRelief();
  }

  override get level() {
    return this.atFloor ? 'low' : super.level;
  }

  override get ratio() {
    return this.image !== 'belle' && this.#relief.limited ? LEAST_RATIO : super.ratio;
  }

  get atFloor() { return this.ratio === LEAST_RATIO; }
  get lines() { return this.#lines; }
  get refreshHz() { return this.#display.hz; }
  get budget() { return this.#display.budget; }
  refresh(now: number) { this.#display.tick(now); }

  override begin() {
    this.#climb = 'ready';
    this.#display.reset();
    const resized = this.resetRelief();
    return super.begin() || resized;
  }

  resetRelief() {
    // Give the first picture room to finish. Quick work shortens the spacing
    // and gets the same chance to recover as a mid-race drop.
    this.spacing = this.software ? MAX_SPACING : MIN_SPACING;
    this.#clearWindow();
    const start = this.software ? 480 : 720;
    const resized = this.#lines !== start;
    this.#lines = start;
    return this.#relief.newRound(this.software) || resized;
  }

  rewarm() {
    this.spacing = MIN_SPACING;
    this.#clearWindow();
    this.#relief.warmUp();
  }

  #clearWindow() {
    this.#frames = this.#total = this.#peak = this.#spareMs = 0;
  }

  get #canClimb() { return !this.busy && this.#climb !== 'blocked'; }

  // A failed climb costs two canvas allocations. Don't try again until the next race.
  #changed(up: boolean) {
    if (up) this.#climb = 'raised';
    else if (this.#climb === 'raised') this.#climb = 'blocked';
    this.#clearWindow();
    this.#relief.warmUp();
    return true;
  }

  /** Give up pixels quickly. Restore them only when the extra area fits with 15% to spare. */
  #resize(interval: number, work?: number) {
    const cost = costOf(interval, work);
    // Exclude one hitch from each quarter-second sample. Alternating late and
    // punctual frames still count against the budget.
    this.#frames++;
    this.#total += cost;
    this.#peak = Math.max(cost, this.#peak);
    let late = false;
    if (this.#frames >= 3 && this.#total >= 250) {
      late = this.#total - this.#peak > (this.#frames - 1) * this.#display.limit;
      this.#frames = this.#total = this.#peak = 0;
    }
    const next = this.#lines + 120;
    const spare = this.#canClimb && interval < GAP && (work ?? interval) * (next / this.#lines) ** 2 < .85 * this.budget;
    this.#spareMs = spare ? this.#spareMs + interval : 0;
    if (this.#lines > 480 && late) this.#lines -= 120;
    else if (this.#lines < 720 && this.#spareMs >= RECOVERY_MS) this.#lines = next;
    else return false;
    return this.#changed(this.#lines === next);
  }

  override add(interval: number, work?: number) {
    if (this.image === 'belle' || !Number.isFinite(interval) || interval < 0) return false;
    if (work !== undefined && (!Number.isFinite(work) || work < 0)) return false;
    const cost = work ?? (interval < GAP ? interval : undefined);
    if (cost !== undefined) this.spacing = cost >= MAX_SPACING ? MAX_SPACING : this.budget - this.#display.turn * .2;
    // Without a fence, let the next callbacks reveal spare time instead of
    // measuring our own 30 Hz pacing forever.
    if (work === undefined && this.#lines < 720 && interval <= this.#display.limit) this.spacing = 0;
    if (this.atFloor && this.#resize(interval, work)) return true;
    if (super.ratio === LEAST_RATIO) return this.#lines === 720 && work !== undefined && interval < GAP && super.add(work, work);
    if (this.#relief.limited && (this.#lines < 720 || !this.#canClimb)) return false;
    const action = this.#relief.add(interval, work, 1.5 * this.budget, .5 * this.budget);
    if (action === 'resize') return this.#changed(!this.#relief.limited);
    if (action !== 'measure' || !super.add(interval, work)) return false;
    this.spacing = MIN_SPACING;
    return this.#changed(false);
  }
}
