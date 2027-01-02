import { signal } from '@preact/signals';
import type { RoundOptions } from '../core/contract';

export function isFlipperTwa(enabled: boolean, search: string, referrer: string, standalone: boolean): boolean {
  const params = new URLSearchParams(search);
  return enabled && standalone && params.get('app') === 'flipper' && params.get('billing') === 'play' &&
    /^android-app:\/\/ca\.senttech\.games\.flipper\/?$/.test(referrer);
}

export let purchaseEnabled = false;

export function takeFlipperPurchase(search: string): void {
  purchaseEnabled = import.meta.env.VITE_FLIPPER_PLAY_BILLING === '1' && typeof window !== 'undefined' &&
    isFlipperTwa(true, search, document.referrer, matchMedia('(display-mode: standalone)').matches);
}

export const ownsTables = signal(false);

export function canPlayTable(table: string): boolean {
  return !purchaseEnabled || table === 'ile-au-tresor' || table === 'vingt-mille-lieues' || ownsTables.value;
}

export const canPlayFlipperRound = ({ table }: RoundOptions): boolean => canPlayTable(table);

/** Checkout UI is only needed when someone opens the parents' panel from a locked table. */
export const loadFlipperPurchase = () => import('../games/flipper/purchase/ParentPurchase').then(({ ParentPurchase }) => ParentPurchase);
