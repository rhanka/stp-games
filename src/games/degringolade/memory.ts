/** The best time of each circuit and speed, and the race that made it: one entry on this device, no network. Without it, nothing is lost but the ghost. */
import { type KartId, KARTS, LAPS, type Level, type PilotId, PILOTS } from './state';

export const KEY = 'stp-games.degringolade';
const VERSION = 1;
/** Seconds between two marks of a trace. */
export const MARK = 0.2;
/** First character of a trace. A mark has three: decimetres since the last one, decimetres from the middle, decimetres over the road. */
const ZERO = 0x30;
const MIDDLE = 100;

export interface Best { readonly time: number; readonly kart: KartId; readonly pilot: PilotId; readonly trace: string }
export interface Mark { s: number; d: number; y: number }

/** A race of another length has its own best time. So has the race before the rival, whose stages and chevrons were others: its times stay as they are, and are only read. */
const keyOf = (circuit: string, level: Level, laps: number, before = false) => `${circuit}/${level}${laps === LAPS ? '' : `/${laps}`}${before ? '' : '+'}`;

/** Only what a race can have written: anything else is dropped, for one wrong field would stop every race after it. */
function isBest(value: unknown): value is Best {
  const { time, kart, pilot, trace } = (value ?? {}) as Partial<Best>;
  return typeof time === 'number' && time > 0 && time < 3600 && typeof kart === 'string' && Object.hasOwn(KARTS, kart) && PILOTS.includes(pilot as PilotId)
    && typeof trace === 'string' && trace.length % 3 === 0 && trace.length < 60_000 && !/[^\u0030-\u01c0]/.test(trace);
}

function readAll(): Record<string, Best> {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { version?: number; best?: Record<string, Best> } | null;
    return data?.version === VERSION && typeof data.best === 'object' && data.best ? Object.fromEntries(Object.entries(data.best).filter(([, best]) => isBest(best))) : {};
  } catch {
    return {};
  }
}

export function bestOf(circuit: string, level: Level, laps = LAPS, before = false): Best | null {
  return readAll()[keyOf(circuit, level, laps, before)] ?? null;
}

export function saveBest(circuit: string, level: Level, best: Best, laps = LAPS): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: VERSION, best: { ...readAll(), [keyOf(circuit, level, laps)]: best } }));
  } catch {
    // No room, or no storage: the race was run all the same.
  }
}

/** Writes a race down as it goes. */
export function createTrace() {
  let text = '';
  let last = 0;
  let next = 0;
  const put = (value: number, most: number) => (text += String.fromCharCode(ZERO + Math.max(0, Math.min(most, Math.round(value)))));
  return {
    get text() { return text; },
    step(time: number, { s, d, y }: Mark): void {
      if (time < next) return;
      next += MARK;
      const far = Math.max(0, Math.min(400, Math.round(s * 10) - last));
      last += far;
      put(far, 400);
      put(d * 10 + MIDDLE, 2 * MIDDLE);
      put(y * 10, 400);
    },
  };
}

/** Reads it back: one table, and at each frame the place between two marks. */
export function readTrace(text: string): (out: Mark, time: number) => boolean {
  const count = Math.floor(text.length / 3);
  const marks = new Float64Array(count * 3);
  let s = 0;
  for (let i = 0; i < count; i++) {
    s += text.charCodeAt(i * 3) - ZERO;
    marks[i * 3] = s / 10;
    marks[i * 3 + 1] = (text.charCodeAt(i * 3 + 1) - ZERO - MIDDLE) / 10;
    marks[i * 3 + 2] = (text.charCodeAt(i * 3 + 2) - ZERO) / 10;
  }
  return (out, time) => {
    const at = time / MARK;
    const i = Math.floor(at);
    if (i < 0 || i + 1 >= count) return false;
    const part = (k: number) => marks[i * 3 + k] + (marks[i * 3 + 3 + k] - marks[i * 3 + k]) * (at - i);
    out.s = part(0);
    out.d = part(1);
    out.y = part(2);
    return true;
  };
}
