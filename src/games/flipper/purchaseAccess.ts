import { signal } from '@preact/signals';

export function isFlipperTwa(enabled: boolean, search: string, referrer: string, standalone: boolean): boolean {
  const params = new URLSearchParams(search);
  return enabled && standalone && params.get('app') === 'flipper' && params.get('billing') === 'play' &&
    /^android-app:\/\/ca\.senttech\.games\.flipper\/?$/.test(referrer);
}

export const purchaseEnabled = import.meta.env.VITE_FLIPPER_PLAY_BILLING === '1' && typeof window !== 'undefined' &&
  isFlipperTwa(true, location.search, document.referrer, matchMedia('(display-mode: standalone)').matches);

export const ownsTables = signal(false);

export function canPlayTable(table: string): boolean {
  return !purchaseEnabled || table === 'ile-au-tresor' || table === 'vingt-mille-lieues' || ownsTables.value;
}
