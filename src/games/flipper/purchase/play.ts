import { signal } from '@preact/signals';
import { mayOpenPurchase, ownsTables, purchaseEnabled, readPlayEntitlement } from '../../../shell/flipperPurchase';
import { learning } from '../../../shell/learning/store';
import { keepPlayEntitlement } from '../memory';

export const SKU = 'flipper_all_tables';
export const METHOD = 'https://play.google.com/billing';

export type Price = { value: string; currency: string };
type Goods = {
  getDetails(ids: string[]): Promise<{ itemId: string; price: Price }[]>;
  listPurchases(): Promise<{ itemId: string }[]>;
};

export function withDeadline<T>(pending: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Google Play did not answer')), 12_000);
    pending.then(resolve, reject).finally(() => clearTimeout(timeout));
  });
}

export function createEntitlement(ask: () => Promise<Goods | undefined>, cache: Storage | undefined,
  online: () => boolean, owned = signal(false)) {
  owned.value = readPlayEntitlement(cache);
  let checking: Promise<boolean> | undefined;
  function refresh(): Promise<boolean> {
    if (!online()) return Promise.resolve(false);
    if (checking) return checking;
    checking = Promise.resolve().then(async () => {
      const purchases = await withDeadline(ask().then(store => store?.listPurchases()));
      if (!purchases || !online()) return false;
      // The native service only exposes completed, acknowledged purchases.
      const hasPurchase = purchases.some(({ itemId }) => itemId === SKU);
      owned.value = hasPurchase;
      keepPlayEntitlement(cache, hasPurchase);
      return true;
    }).catch(() => false).finally(() => { checking = undefined; });
    return checking;
  }
  return { owned, refresh };
}

function getCache() {
  try { return localStorage; } catch { return undefined; }
}

export function ask() {
  const play = window as Window & { getDigitalGoodsService?(method: string): Promise<Goods> };
  return play.getDigitalGoodsService?.(METHOD) ?? Promise.resolve(undefined);
}

const entitlement = import.meta.env.VITE_FLIPPER_PLAY_BILLING === '1' && purchaseEnabled ? createEntitlement(ask, getCache(), () => navigator.onLine, ownsTables) : undefined;

export const restoreTables = () => entitlement?.refresh() ?? Promise.resolve(false);

if (entitlement) {
  const codeAtLaunch = learning.state.peek().settings.code;
  mayOpenPurchase.value = codeAtLaunch !== null;
  learning.state.subscribe(({ settings }) => {
    if (settings.code !== codeAtLaunch) mayOpenPurchase.value = false;
  });
  void restoreTables();
  window.addEventListener('online', restoreTables);
  window.addEventListener('pageshow', restoreTables);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void restoreTables();
  });
}
