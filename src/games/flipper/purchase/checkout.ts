import { signal } from '@preact/signals';
import { ownsTables, purchaseEnabled } from '../../../shell/flipperPurchase';
import { ask, METHOD, restoreTables, SKU, withDeadline, type Price } from './play';

export const checkoutNeedsCheck = signal(true);
let paying = false;
let paymentAttempt = 0;

export async function recheckCheckout(): Promise<boolean> {
  if (paying) return false;
  const attempt = paymentAttempt;
  checkoutNeedsCheck.value = true;
  const checked = await restoreTables();
  if (!checked || paying || attempt !== paymentAttempt) return false;
  checkoutNeedsCheck.value = false;
  return true;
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
  if (!purchaseEnabled || !navigator.onLine || paying || checkoutNeedsCheck.peek() || ownsTables.peek()) return 'unavailable';
  paying = true;
  paymentAttempt++;
  checkoutNeedsCheck.value = true;
  try {
    const request = new PaymentRequest([{ supportedMethods: METHOD, data: { sku: SKU } }],
      { total: { label: 'Storybook Pinball', amount: price } });
    const response = await request.show();
    // Closing the sheet makes no claim about acknowledgement or entitlement.
    await response.complete('unknown').catch(() => undefined);
    // A refresh begun before checkout completed may have seen the old ownership.
    await restoreTables();
    await restoreTables();
    return ownsTables.peek() ? 'owned' : 'pending';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      checkoutNeedsCheck.value = false;
      return 'cancelled';
    }
    return 'unavailable';
  } finally {
    paying = false;
  }
}
