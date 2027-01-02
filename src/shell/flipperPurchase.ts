import { signal } from '@preact/signals';
import type { RoundOptions } from '../core/contract';
import { deviceKey, localStore } from '../core/storage';

export const ENTITLEMENT_KEY = /* @__PURE__ */ deviceKey('flipper.play-entitlement.v1');

export function playEntitlementStorage(): Storage | undefined {
  try { return localStore(); } catch { return undefined; }
}

export function readPlayEntitlement(cache: Storage | undefined): boolean {
  try { return cache?.getItem(ENTITLEMENT_KEY) === 'true'; } catch { return false; }
}

export function isFlipperTwa(enabled: boolean, search: string, referrer: string, standalone: boolean): boolean {
  const params = new URLSearchParams(search);
  return enabled && standalone && params.get('app') === 'flipper' && params.get('billing') === 'play' &&
    /^android-app:\/\/ca\.senttech\.games\.flipper\/?$/.test(referrer);
}

export let purchaseEnabled = false;

export function takeFlipperPurchase(search: string): void {
  if (import.meta.env.VITE_FLIPPER_PLAY_BILLING !== '1' || typeof window === 'undefined') return;
  purchaseEnabled = isFlipperTwa(true, search, document.referrer, matchMedia('(display-mode: standalone)').matches);
  if (!purchaseEnabled) return;
  ownsTables.value = readPlayEntitlement(playEntitlementStorage());
  const connect = () => {
    void import('../games/flipper/purchase/play').catch(() => window.addEventListener('online', connect, { once: true }));
  };
  connect();
}

export const ownsTables = signal(false);
export const mayOpenPurchase = signal(false);

export function canPlayTable(table: string): boolean {
  return !purchaseEnabled || table === 'ile-au-tresor' || table === 'vingt-mille-lieues' || ownsTables.value;
}

export const canPlayFlipperRound = ({ table }: RoundOptions): boolean => canPlayTable(table);

/** Checkout UI is only needed when someone opens the parents' panel from a locked table. */
export const loadFlipperPurchase = import.meta.env.VITE_FLIPPER_PLAY_BILLING === '1'
  ? () => import('../games/flipper/purchase/ParentPurchase').then(({ ParentPurchase }) => ParentPurchase)
  : undefined;
