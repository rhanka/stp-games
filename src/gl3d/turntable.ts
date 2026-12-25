import type { ShowcaseSpec } from '../core/contract';

const START = 32 * Math.PI / 180;

/** Time in milliseconds, distance in CSS pixels. A quick swipe goes to a neighbour. A slower drag inspects this item. */
export class TurntableRig {
  angle = START;
  private speed = 0;
  private drag?: { start: number; x: number; time: number; last: number };
  private spin: number;

  constructor(spec: ShowcaseSpec) {
    this.spin = spec.spinRadPerSec ?? 0.45;
  }

  down(x: number, time: number) {
    this.drag = { start: x, x, time, last: time };
    this.speed = 0;
  }

  move(x: number, time: number) {
    const d = this.drag;
    if (!d) return;
    const turn = (x - d.x) * 0.014;
    this.angle += turn;
    if (turn) this.speed = Math.max(-4, Math.min(4, turn * 1000 / Math.max(8, time - d.last)));
    d.x = x;
    d.last = time;
  }

  release(x: number, time: number): number {
    const d = this.drag;
    if (!d) return 0;
    if (time - d.last > 80) this.speed = 0;
    this.move(x, time);
    this.drag = undefined;
    return time - d.time < 260 && Math.abs(x - d.start) >= 44 ? Math.sign(d.start - x) : 0;
  }

  reset() {
    this.angle = START;
    this.drag = undefined;
    this.speed = 0;
  }

  step(seconds: number, reduced: boolean) {
    if (this.drag || reduced) return;
    this.angle += (this.spin + this.speed) * seconds;
    this.speed *= Math.exp(-6 * seconds);
  }
}
