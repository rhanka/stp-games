// The engine comes from @sentropic/scene; the site keeps its own storage names and guard.
import { FluidMeter as EngineMeter, STEPS, type Level, type Memory, type Store } from '@sentropic/scene/fluidMeter';
import { pageStore, QUALITY_KEY } from './quality';

export * from '@sentropic/scene/fluidMeter';

/** The entry of one game beside the learnt quality of the device. */
export const keyOf = (name: string) => `${QUALITY_KEY}.${name}`;

const memoryOf = (value: Store | Memory | null | undefined): Memory | null => {
  if (value === undefined) {
    const store = pageStore();
    return store ? { key: QUALITY_KEY, store } : null;
  }
  if (value === null) return null;
  return 'getItem' in value && 'setItem' in value ? { key: QUALITY_KEY, store: value } : value;
};

/** As before: a bare store, a `memory`, null, or nothing (the guarded page store). */
export class FluidMeter extends EngineMeter {
  constructor(name = 'game', most?: Level, store?: Store | Memory | null, steps = STEPS) {
    super(name, most, memoryOf(store), steps);
  }
}
