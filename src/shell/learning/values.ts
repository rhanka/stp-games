// Reading damaged values, and the days of the device: shared by the educational mode and the time limits. No DOM.

export const MINUTE = 60;
/** Seconds in a day. */
export const DAY = 24 * 60 * MINUTE;
/** Days kept while the clock is behind them, the nearest ones first. */
export const MAX_LATER = 31;
/** Below this, in seconds, a new round is not worth starting. */
export const MIN_START = MINUTE;

export const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? { ...value } : {});
export const between = (value: unknown, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(value, 0), max) : 0;

export const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** The day on the clock of the device, as YYYY-MM-DD. */
export function dayOf(now: number): string {
  const date = new Date(now);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** This many minutes after midnight, on the day of `now` or `days` later. A night with a change of hour stays right. */
export function timeOf(now: number, minutes: number, days = 0): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 0, minutes).getTime();
}

/** The time on the clock, in minutes after midnight, rounded up: at that time, the wait is over. */
export function clockOf(time: number): number {
  const date = new Date(Math.ceil(time / 60_000) * 60_000);
  return date.getHours() * 60 + date.getMinutes();
}
