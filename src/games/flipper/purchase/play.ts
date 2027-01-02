import { signal } from '@preact/signals';

export const SKU = 'flipper_all_tables';
const METHOD = 'https://play.google.com/billing';
export const ENTITLEMENT_KEY = 'stp-games.flipper.play-entitlement.v1';
const FREE = new Set(['ile-au-tresor', 'vingt-mille-lieues']);

type Price = { value: string; currency: string };
type Goods = {
  getDetails(ids: string[]): Promise<{ itemId: string; price: Price }[]>;
  listPurchases(): Promise<{ itemId: string }[]>;
};

function withDeadline<T>(pending: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Google Play did not answer')), 12_000);
    pending.then(resolve, reject).finally(() => clearTimeout(timeout));
  });
}

export function isFlipperTwa(enabled: boolean, search: string, referrer: string, standalone: boolean): boolean {
  const params = new URLSearchParams(search);
  return enabled && standalone && params.get('app') === 'flipper' && params.get('billing') === 'play' &&
    /^android-app:\/\/ca\.senttech\.games\.flipper\/?$/.test(referrer);
}

export function createEntitlement(ask: () => Promise<Goods | undefined>, cache: Storage | undefined, online: () => boolean) {
  let cached = false;
  try { cached = cache?.getItem(ENTITLEMENT_KEY) === 'true'; } catch { /* Storage can be blocked. */ }
  const owned = signal(cached);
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
      try {
        if (hasPurchase) cache?.setItem(ENTITLEMENT_KEY, 'true');
        else cache?.removeItem(ENTITLEMENT_KEY);
      } catch { /* An in-memory result still works for this visit. */ }
      return true;
    }).catch(() => false).finally(() => { checking = undefined; });
    return checking;
  }
  return { owned, refresh };
}

function getCache() {
  try { return localStorage; } catch { return undefined; }
}

function ask() {
  const play = window as Window & { getDigitalGoodsService?(method: string): Promise<Goods> };
  return play.getDigitalGoodsService?.(METHOD) ?? Promise.resolve(undefined);
}

export const purchaseEnabled = import.meta.env.VITE_FLIPPER_PLAY_BILLING === '1' && typeof window !== 'undefined' &&
  isFlipperTwa(true, location.search, document.referrer, matchMedia('(display-mode: standalone)').matches);
const entitlement = purchaseEnabled ? createEntitlement(ask, getCache(), () => navigator.onLine) : undefined;

export const restoreTables = () => entitlement?.refresh() ?? Promise.resolve(false);
export function canPlayTable(table: string): boolean {
  return !entitlement || FREE.has(table) || entitlement.owned.value;
}

if (entitlement) {
  void restoreTables();
  window.addEventListener('online', restoreTables);
  window.addEventListener('pageshow', restoreTables);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void restoreTables();
  });
}

export async function playPrice(): Promise<Price | undefined> {
  if (!purchaseEnabled || !navigator.onLine || typeof PaymentRequest !== 'function') return;
  try {
    const items = await withDeadline(ask().then(store => store?.getDetails([SKU])));
    return items?.find(({ itemId, price }) => itemId === SKU && /^[A-Z]{3}$/.test(price.currency) &&
      Number.isFinite(Number(price.value)) && Number(price.value) > 0)?.price;
  } catch {
    return;
  }
}

export async function buyTables(price: Price): Promise<'owned' | 'pending' | 'cancelled' | 'unavailable'> {
  if (!purchaseEnabled || !navigator.onLine) return 'unavailable';
  try {
    const request = new PaymentRequest([{ supportedMethods: METHOD, data: { sku: SKU } }],
      { total: { label: 'Storybook Pinball', amount: price } });
    const response = await request.show();
    // Closing the sheet makes no claim about acknowledgement or entitlement.
    await response.complete('unknown');
    // A refresh begun before checkout completed may have seen the old ownership.
    await restoreTables();
    const checked = await restoreTables();
    return entitlement?.owned.peek() ? 'owned' : checked ? 'pending' : 'unavailable';
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'unavailable';
  }
}
