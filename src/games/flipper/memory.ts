// One versioned offline grant for the Play purchase, independent of saved rounds.
export const ENTITLEMENT_KEY = 'stp-games.flipper.play-entitlement.v1';

export function readPlayEntitlement(cache: Storage | undefined): boolean {
  try { return cache?.getItem(ENTITLEMENT_KEY) === 'true'; } catch { return false; }
}

export function keepPlayEntitlement(cache: Storage | undefined, owned: boolean): void {
  try {
    if (owned) cache?.setItem(ENTITLEMENT_KEY, 'true');
    else cache?.removeItem(ENTITLEMENT_KEY);
  } catch { /* An in-memory result still works for this visit. */ }
}
