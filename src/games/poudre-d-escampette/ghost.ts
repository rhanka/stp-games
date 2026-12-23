/** The best run, that comes back: ten places a second, three signs each. */
import type { Rider } from './rules';
import type { Slope } from './slope';

const EVERY = 6;
const FROM = 40;
const RANGE = 85;
const sign = (value: number) => String.fromCharCode(FROM + Math.min(RANGE, Math.max(0, Math.round(value))));

export function createTrace(slope: Slope) {
  const signs: string[] = [];
  let [last, steps] = [0, 0];
  return {
    step({ x, s, y }: Rider) {
      if (steps++ % EVERY) return;
      const ahead = sign((s - last) * 16);
      last += (ahead.charCodeAt(0) - FROM) / 16;
      signs.push(ahead + sign((x - slope.centre(last)) * 1.4 + RANGE / 2) + sign((y - slope.ground(x, s)) * 9));
    },
    text: () => signs.join(''),
  };
}

export interface Ghost { x: number; s: number; y: number; done: boolean; step(): void }
export function createGhost(slope: Slope, text: string): Ghost {
  const at = (i: number) => text.charCodeAt(i) - FROM;
  let [from, to, steps] = [0, 0, 0];
  const count = Math.floor(text.length / 3);
  const place = (i: number, s: number): readonly [number, number] => [slope.centre(s) + (at(i * 3 + 1) - RANGE / 2) / 1.4, at(i * 3 + 2) / 9];
  let [a, b] = [place(0, 0), place(0, 0)];
  const ghost: Ghost = {
    x: a[0], s: 0, y: 0, done: count < 2,
    step() {
      if (ghost.done) return;
      const i = Math.floor(steps / EVERY);
      if (steps % EVERY === 0) {
        if (i + 1 >= count) {
          ghost.done = true;
          return;
        }
        from = to;
        a = b;
        to += at(i * 3 + 3) / 16;
        b = place(i + 1, to);
      }
      const t = (steps % EVERY) / EVERY;
      steps++;
      ghost.s = from + (to - from) * t;
      ghost.x = a[0] + (b[0] - a[0]) * t;
      ghost.y = slope.ground(ghost.x, ghost.s) + a[1] + (b[1] - a[1]) * t;
    },
  };
  return ghost;
}
