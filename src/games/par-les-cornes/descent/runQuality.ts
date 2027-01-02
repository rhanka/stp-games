import { costOf } from '../../../gl3d/quality';

const SLOW = 80;
const GAP = 500;
const WARM_FRAMES = 30;
const WARM_SLOW_MS = 1500;
const QUICK = 38;
const RECOVERY_MS = 3000;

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

  newRound() {
    const changed = this.limited;
    this.limited = this.#retried = false;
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
