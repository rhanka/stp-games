// The engine comes from @sentropic/scene; the site keeps its own storage names and guard.
import { QualityMeter as EngineMeter, type Level, type Memory, type Store } from '@sentropic/scene/quality';
import { deviceKey, localStore } from '../core/storage';

export * from '@sentropic/scene/quality';
export type { Memory, Store };

/** Where the learnt quality of the device is kept, one entry for the device. */
export const QUALITY_KEY = deviceKey('3d-quality');

/** The browser's own storage, or null when it refuses it. */
export const pageStore = (): Store | null => {
  try {
    return localStore() ?? null;
  } catch {
    return null; // refused by the browser
  }
};

/** A bare store, a `memory`, null, or nothing (the guarded page store), as a `memory`. */
export const memoryOf = (value: Store | Memory | null | undefined): Memory | null => {
  if (value === undefined) {
    const store = pageStore();
    return store ? { key: QUALITY_KEY, store } : null;
  }
  if (value === null) return null;
  return 'getItem' in value && 'setItem' in value ? { key: QUALITY_KEY, store: value } : value;
};

/** As before: a bare store, a `memory`, null, or nothing (the guarded page store). */
export class QualityMeter extends EngineMeter {
  constructor(store?: Store | Memory | null, now?: () => number, most?: Level) {
    super(memoryOf(store), now, most);
  }
}
