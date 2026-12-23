/**
 * What the hand feels, measured on the device of the player: the time from a touch to the picture that shows it, and the pictures per
 * second. Only with `?mesure` in the address. Nothing is kept, and nothing is sent.
 */
export const wantsMeasure = (search: string | undefined): boolean => new URLSearchParams(search ?? '').has('mesure');

/** Touches kept for the median, and milliseconds over which the pictures are counted. */
const TOUCHES = 60;
const SPAN = 1000;
/** A longer gap is a pause, not a slow picture. */
const GAP = 500;

export interface Measure {
  /** A touch reached the page: its own time, in milliseconds of the page. */
  touched(at: number): void;
  /** A picture has just been drawn. */
  drawn(): void;
  /** A picture of the browser begins: the one drawn before is now on the screen, or about to be. */
  shown(at: number): void;
  text(): string;
}

export function createMeasure(): Measure {
  let waiting: number | null = null;
  let onItsWay: number | null = null;
  const delays: number[] = [];
  let pictures: number[] = [];
  const whole = (value: number) => String(Math.round(value));
  return {
    touched(at) {
      waiting ??= at; // the first one of a picture waited the longest
    },
    drawn() {
      onItsWay ??= waiting;
      waiting = null;
    },
    shown(at) {
      if (pictures.length > 0 && at - pictures[pictures.length - 1] > GAP) pictures = [];
      pictures.push(at);
      pictures = pictures.filter((time) => at - time <= SPAN);
      if (onItsWay === null) return;
      delays.push(at - onItsWay);
      if (delays.length > TOUCHES) delays.shift();
      onItsWay = null;
    },
    text() {
      const span = pictures.length > 1 ? pictures[pictures.length - 1] - pictures[0] : 0;
      const rate = span > 0 ? `${whole(((pictures.length - 1) * 1000) / span)} images/s` : '– images/s';
      if (delays.length === 0) return `${rate} · toucher : –`;
      const sorted = [...delays].sort((a, b) => a - b);
      return `${rate} · toucher : ${whole(sorted[sorted.length >> 1])} ms, au pire ${whole(sorted[sorted.length - 1])} ms`;
    },
  };
}

/** Writes the measure over the page. `drawn` is to be called after each picture. */
export function showMeasure(canvas: HTMLElement, place: HTMLElement): { drawn(): void; dispose(): void } {
  const measure = createMeasure();
  const line = document.createElement('p');
  line.className = 'measure';
  line.setAttribute('aria-hidden', 'true');
  place.append(line);
  const listeners = new AbortController();
  const touch = (event: Event) => measure.touched(event.timeStamp);
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) canvas.addEventListener(type, touch, { signal: listeners.signal });
  let written = 0;
  let handle = 0;
  return {
    drawn() {
      measure.drawn();
      cancelAnimationFrame(handle);
      handle = requestAnimationFrame((now) => {
        measure.shown(now);
        if (now - written < 500) return;
        written = now;
        const { width, height } = canvas as HTMLCanvasElement;
        line.textContent = `${measure.text()} · ${width} × ${height}`;
      });
    },
    dispose() {
      cancelAnimationFrame(handle);
      listeners.abort();
      line.remove();
    },
  };
}
