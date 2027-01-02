// One versioned offline grant for the Play purchase, independent of saved rounds.
import { ENTITLEMENT_KEY } from '../../shell/flipperPurchase';

export function keepPlayEntitlement(cache: Storage | undefined, owned: boolean): void {
  try {
    if (owned) cache?.setItem(ENTITLEMENT_KEY, 'true');
    else cache?.removeItem(ENTITLEMENT_KEY);
  } catch { /* An in-memory result still works for this visit. */ }
}
