import { ownsTables, purchaseEnabled } from '../../../shell/flipperPurchase';
import { ask, METHOD, restoreTables, SKU, withDeadline, type Price } from './play';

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
    await response.complete('unknown').catch(() => undefined);
    // A refresh begun before checkout completed may have seen the old ownership.
    await restoreTables();
    const checked = await restoreTables();
    return ownsTables.peek() ? 'owned' : checked ? 'pending' : 'unavailable';
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'unavailable';
  }
}
