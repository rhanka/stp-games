import { costOf } from '../../../gl3d/quality';
import { FluidMeter } from '@sentropic/scene/fluidMeter';
import type { SceneInit } from '../../../gl3d/scene';

const SLOW = 80;
const GAP = 500;
const WARM_FRAMES = 30;
const WARM_SLOW_MS = 1500;
const QUICK = 38;
const RECOVERY_MS = 3000;
const LEAST_RATIO = 0.375;
const FRAME_BUDGET = 34; // Two refreshes at 60 Hz, rounded up to whole milliseconds.
const MIN_SPACING = 33;
const MAX_SPACING = 250;
const SPARE_TURN = 16;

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

  add(interval: number, work?: number): 'resize' | 'measure' | undefined {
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
      const quick = interval < GAP && Math.min(work ?? interval, interval) <= QUICK;
      this.#quickTime = quick ? this.#quickTime + interval : 0;
      if (this.#retried || this.#quickTime < RECOVERY_MS) return;
      this.#retried = true;
      this.limited = false;
      this.warmUp();
      return 'resize';
    }

    const cost = costOf(interval, work);
    this.#slow = cost >= SLOW ? this.#slow + 1 : 0;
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
  readonly software: boolean;
  spacing = MIN_SPACING;

  constructor(init: SceneInit, software = false) {
    super('par-les-cornes', init.level, init.memory ?? null, [
      { level: 'medium', ratio: 1, cost: 1 },
      { level: 'low', ratio: 1, cost: 0.65, most: FRAME_BUDGET },
      { level: 'low', ratio: 0.95, cost: 0.58, most: FRAME_BUDGET },
      { level: 'low', ratio: 0.8, cost: 0.43, most: FRAME_BUDGET },
      { level: 'low', ratio: LEAST_RATIO, cost: 0.13 },
    ]);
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

  override begin() {
    const resized = this.resetRelief();
    return super.begin() || resized;
  }

  resetRelief() {
    // Give the first picture room to finish. Quick work shortens the spacing
    // and gets the same chance to recover as a mid-race drop.
    this.spacing = this.software ? MAX_SPACING : MIN_SPACING;
    return this.#relief.newRound(this.software);
  }

  rewarm() {
    this.spacing = MIN_SPACING;
    this.#relief.warmUp();
  }

  override add(interval: number, work?: number) {
    if (this.image === 'belle' || !Number.isFinite(interval) || interval < 0) return false;
    if (work !== undefined && (!Number.isFinite(work) || work < 0)) return false;
    // Without measured work, a turn that we deliberately skipped is not a slower frame.
    const cost = work ?? (interval > this.spacing + SPARE_TURN && interval < GAP ? interval : undefined);
    // Adding a whole turn to 25 ms misses the second refresh on a 60 Hz tablet.
    if (cost !== undefined) this.spacing = !this.software && cost <= 50 ? 30 : Math.min(MAX_SPACING, Math.max(MIN_SPACING, cost + SPARE_TURN));
    if (super.ratio === LEAST_RATIO) return work !== undefined && interval < GAP && super.add(work, work);
    const action = this.#relief.add(interval, work);
    if (action === 'resize') return true;
    if (action !== 'measure' || !super.add(interval, work)) return false;
    this.rewarm();
    return true;
  }
}
