import { expect, it, vi } from 'vitest';
import { isFlipperTwa } from '../../../shell/flipperPurchase';
import { ENTITLEMENT_KEY } from '../memory';
import { READY } from '../tables/ready';
import { createEntitlement, SKU } from './play';

const query = '?app=flipper&billing=play';
const referrer = 'android-app://ca.senttech.games.flipper/';

it('limits billing to the opted-in standalone Flipper launcher', () => {
  expect(isFlipperTwa(true, query, referrer, true)).toBe(true);
  expect(isFlipperTwa(false, query, referrer, true)).toBe(false);
  expect(isFlipperTwa(true, '?app=flipper', referrer, true)).toBe(false);
  expect(isFlipperTwa(true, query, '', true)).toBe(false);
  expect(isFlipperTwa(true, query, referrer, false)).toBe(false);
  expect(isFlipperTwa(true, query, 'android-app://ca.senttech.games.barque/', true)).toBe(false);
  expect(isFlipperTwa(true, query, 'android-app://ca.senttech.games.flipper.other/', true)).toBe(false);
  expect(READY).toHaveLength(10);
});

function store() {
  const items = new Map<string, string>();
  return {
    get length() { return items.size; },
    clear: () => items.clear(),
    key: (i: number) => [...items.keys()][i] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => { items.set(key, value); },
    removeItem: (key: string) => { items.delete(key); },
  };
}

it('restores ownership, keeps it on a cold offline launch, and clears it on a conclusive query', async () => {
  const cache = store();
  let online = true;
  const listPurchases = vi.fn().mockResolvedValue([{ itemId: SKU }]);
  const ask = () => Promise.resolve({ getDetails: async () => [], listPurchases });
  const first = createEntitlement(ask, cache, () => online);
  expect(first.owned.value).toBe(false);
  expect(await first.refresh()).toBe(true);
  expect(first.owned.value).toBe(true);
  expect(cache.getItem(ENTITLEMENT_KEY)).toBe('true');
  online = false;
  const cold = createEntitlement(ask, cache, () => online);
  expect(await cold.refresh()).toBe(false);
  expect(cold.owned.value).toBe(true);
  expect(listPurchases).toHaveBeenCalledTimes(1);
  online = true;
  listPurchases.mockRejectedValueOnce(new Error('service missing'));
  expect(await cold.refresh()).toBe(false);
  expect(cold.owned.value).toBe(true);
  listPurchases.mockResolvedValueOnce([{ itemId: 'other_product' }]);
  expect(await cold.refresh()).toBe(true);
  expect(cold.owned.value).toBe(false);
  expect(cache.getItem(ENTITLEMENT_KEY)).toBeNull();
});

it('coalesces ownership checks and leaves the cache alone when Play does not answer', async () => {
  vi.useFakeTimers();
  try {
    const cache = store();
    cache.setItem(ENTITLEMENT_KEY, 'true');
    const ask = vi.fn(() => new Promise<never>(() => undefined));
    const check = createEntitlement(ask, cache, () => true);
    const first = check.refresh();
    expect(check.refresh()).toBe(first);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await first).toBe(false);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(check.owned.value).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
