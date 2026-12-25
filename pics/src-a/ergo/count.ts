/**
 * A small counter over a game, to be photographed: `?debug=images` in the address. Images per second, level and size of the picture, then the longest
 * frame of the last seconds. Types only are imported: see ergo.ts.
 */
import type { Level } from '../gl3d/quality';

export interface CountedSource {
  prototype: { frame(...args: never[]): unknown };
}
interface Size { width: number; height: number }
/** `small`: the picture of a scene that has fewer pixels than its canvas (src/gl3d/scaled.ts). */
interface Seen { level?: Level; canvas?: Size; scene?: { small?: Size | null } | null }

/** Milliseconds between two readings, and those that the longest frame is taken from. */
const EVERY = 500;
const LOOK_BACK = 5000;
/** A gap that long is a pause, not a frame. */
const PAUSE = 1000;

/** In the language of the page. */
const WORDS = { fr: ['images/s', 'plus longue', 'scène'], en: ['pictures/s', 'longest', 'scene'] } as const;

/** Numbers of the frames drawn until now, in milliseconds. */
export function createCount() {
  const times: number[] = [];
  return {
    add(now: number) {
      if (times.length > 0 && now - times[times.length - 1] > PAUSE) times.length = 0;
      times.push(now);
      while (now - times[0] > LOOK_BACK) times.shift();
    },
    read(now: number) {
      const last = times.filter((time) => now - time <= PAUSE);
      const longest = times.reduce((most, time, i) => (i ? Math.max(most, time - times[i - 1]) : most), 0);
      const span = last.length > 1 ? last[last.length - 1] - last[0] : 0;
      return { perSecond: span > 0 ? Math.round(((last.length - 1) * 1000) / span) : 0, longest: Math.round(longest) };
    },
  };
}

export function startCount(source: CountedSource): void {
  const count = createCount();
  const box = document.createElement('output');
  box.style.cssText = 'position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:9999;padding:3px 8px;border-radius:6px;'
    + 'background:#000c;color:#fff;font:600 14px/1.35 monospace;white-space:pre;text-align:center;pointer-events:none';
  document.body.append(box);
  let seen: Seen | null = null;
  const { prototype } = source;
  const { frame } = prototype;
  prototype.frame = function (this: Seen, ...args: never[]) {
    seen = this;
    count.add(performance.now());
    return frame.apply(this as never, args);
  };
  setInterval(() => {
    if (!seen?.canvas) return;
    const { perSecond, longest } = count.read(performance.now());
    const { width, height } = seen.canvas;
    const page = document.querySelector('.stage canvas')?.getBoundingClientRect();
    const ratio = page && page.width > 0 ? ` (x${(width / page.width).toFixed(2)})` : '';
    const small = seen.scene?.small;
    const [rate, worst, scene] = WORDS[document.documentElement.lang === 'en' ? 'en' : 'fr'];
    box.textContent = `${perSecond} ${rate}   ${worst} ${longest} ms\n${seen.level ?? '2D'}   ${width} x ${height}${ratio}${small && small.width < width ? `, ${scene} ${small.width} x ${small.height}` : ''}`;
  }, EVERY);
}
