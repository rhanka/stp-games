// What one device, or somebody who holds none, can ask of the service. The numbers are those of a few families.
import type { Clock } from '../../src/core/net/wire';

export const LIMITS = {
  headersMs: 5000,
  requestMs: 10_000, // with its body
  connections: 500, // in all, of any kind
  ofSession: 4, // rooms opened at once by one device: a page that is loaded again, and its old connection
  ofNobody: 50, // rooms opened at once without a device: each is closed at its first word, or after five seconds
  writes: 30, // of one device at once, then one more every `writeMs`
  writeMs: 2000,
  refusals: 30, // the same for a no and for what closes, on their own: no other write uses them up
  refusalMs: 2000,
  erasures: 10, // of one account on all their devices, and as many tries for their own erasure. On their own too, and few: each one tries the code of the parent. The accounts lock after five wrong ones
  erasureMs: 360_000,
  ofNobodies: 60, // writes of all whom the service cannot name, together, since no address is kept. Of these only a new device of a child comes to something, and the accounts let 100 wait: one burst does not fill them. What a first visit needs is not under it (`app.ts`)
  ofNobodiesMs: 1000,
};
const MANY = 1000;

/** Whether this one may write now. Each has a stock that fills again with time. */
export function createPace(clock: Clock, most: number, everyMs: number) {
  const stocks = new Map<string, { left: number; at: number }>();
  const now = (stock: { left: number; at: number }) => Math.min(most, stock.left + Math.max(0, clock.now() - stock.at) / everyMs);
  return (key: string): boolean => {
    if (stocks.size > MANY) for (const [one, stock] of stocks) if (now(stock) >= most) stocks.delete(one);
    const left = now(stocks.get(key) ?? { left: most, at: clock.now() });
    stocks.set(key, { left: left < 1 ? left : left - 1, at: clock.now() });
    return left >= 1;
  };
}

/** How many of this one are open now. Gives what to call when it closes, or null: too many. */
export function createCount(most: (key: string) => number) {
  const open = new Map<string, number>();
  return (key: string): (() => void) | null => {
    const count = open.get(key) ?? 0;
    if (count >= most(key)) return null;
    open.set(key, count + 1);
    return () => {
      const left = open.get(key)! - 1;
      if (left > 0) open.set(key, left);
      else open.delete(key);
    };
  };
}
