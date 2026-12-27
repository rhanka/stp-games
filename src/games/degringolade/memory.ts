/** The best time of each circuit and speed, and the race that made it: one entry on this device, no network. Without it, nothing is lost but the ghost. */
import { profileKey, profileStore } from '../../core/storage';
import { type KartId, KARTS, LAPS, type Level, type PilotId, PILOTS } from './state';

export const KEY = profileKey('degringolade');
const VERSION = 1;
/** Seconds between two marks of a trace. */
export const MARK = 0.2;
/** First character of a trace. A mark has three: decimetres since the last one, decimetres from the middle, decimetres over the road. */
export const ZERO = 0x30;
export const MIDDLE = 100;

export interface Best { readonly time: number; readonly kart: KartId; readonly pilot: PilotId; readonly trace: string }
export interface Mark { s: number; d: number; y: number }

/** Two lists that never meet: the races without help, which all those of before were, and the races with it. */
const LISTS = { alone: '', helped: '+aide' };
export type List = keyof typeof LISTS;
/** A race of another length has its own best time. */
const keyOf = (circuit: string, level: Level, laps: number, list: List) => `${circuit}/${level}${laps === LAPS ? '' : `/${laps}`}${LISTS[list]}`;

/** Only what a race can have written: anything else is dropped, for one wrong field would stop every race after it. */
function isBest(value: unknown): value is Best {
  const { time, kart, pilot, trace } = (value ?? {}) as Partial<Best>;
  return typeof time === 'number' && time > 0 && time < 3600 && typeof kart === 'string' && Object.hasOwn(KARTS, kart) && PILOTS.includes(pilot as PilotId)
    && typeof trace === 'string' && trace.length % 3 === 0 && trace.length < 60_000 && !/[^\u0030-\u01c0]/.test(trace);
}

function readAll(): Record<string, Best> {
  try {
    const data = JSON.parse(profileStore().getItem(KEY) ?? 'null') as { version?: number; best?: Record<string, Best> } | null;
    return data?.version === VERSION && typeof data.best === 'object' && data.best ? Object.fromEntries(Object.entries(data.best).filter(([, best]) => isBest(best))) : {};
  } catch {
    return {};
  }
}

export function bestOf(circuit: string, level: Level, laps = LAPS, list: List = 'alone'): Best | null {
  return readAll()[keyOf(circuit, level, laps, list)] ?? null;
}

export function saveBest(circuit: string, level: Level, best: Best, laps = LAPS, list: List = 'alone'): void {
  try {
    profileStore().setItem(KEY, JSON.stringify({ version: VERSION, best: { ...readAll(), [keyOf(circuit, level, laps, list)]: best } }));
  } catch {
    // No room, or no storage: the race was run all the same.
  }
}

/** How the player drives, in an entry of its own: a page of before, when it writes a time, drops all that it does not know beside the times. */
export const CHOICES = profileKey('degringolade.choices');
const CHOICES_VERSION = 1;
export type Choice = 'conduite' | 'aide';

function readChoices(): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(profileStore().getItem(CHOICES) ?? 'null');
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? { ...data } : {};
  } catch {
    return {};
  }
}

/** The choice of the last race when it is one of `known`, else the first of them. A damaged one takes neither the other choice nor a time with it. */
export function choiceOf(id: Choice, known: readonly string[]): string {
  const { version, [id]: kept } = readChoices();
  return known.find((value) => version === CHOICES_VERSION && value === kept) ?? known[0];
}

/** Leaves the fields that it does not know as they are. */
export function keepChoices(choices: Readonly<Record<Choice, string>>): void {
  try {
    profileStore().setItem(CHOICES, JSON.stringify({ ...readChoices(), version: CHOICES_VERSION, ...choices }));
  } catch {
    // No room, or no storage: they last for the visit.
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
