// What one device, or somebody who holds none, can ask of the service. The numbers are those of a few families.
import type { Clock } from '../../src/core/net/wire';

export const LIMITS = {
  headersMs: 5000,
  requestMs: 10_000, // with its body
  connections: 500, // in all, of any kind
  ofSession: 4, // rooms opened at once by one device: a page that is loaded again, and its old connection
  ofNobody: 50, // rooms opened at once without a device: each is closed at its first word, or after five seconds
  reads: 30,
  readMs: 250,
  ingress: 300, // shared by the listener, which only accepts loopback
  ingressMs: 10,
  anonymous: 30,
  anonymousMs: 100,
  writes: 30, // of one device at once, then one more every `writeMs`
  writeMs: 2000,
  refusals: 30, // the same for a no and for what closes, on their own: no other write uses them up
  refusalMs: 2000,
  erasures: 10, // on their own too, and few: each one tries the code of the parent. The accounts lock after five wrong ones
  erasureMs: 360_000,
};
const MANY = 1000;

/** Whether this one may make a request now. Each has a stock that fills again with time. */
export function createPace(clock: Pick<Clock, 'now'>, most: number, everyMs: number) {
  const stocks = new Map<string, { left: number; at: number }>();
  const now = (stock: { left: number; at: number }) => Math.min(most, stock.left + (clock.now() - stock.at) / everyMs);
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
