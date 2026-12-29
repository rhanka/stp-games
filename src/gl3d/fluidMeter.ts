// The engine comes from @sentropic/scene; the site keeps its own storage names and guard.
import { FluidMeter as EngineMeter, type Step } from '@sentropic/scene/fluidMeter';
import type { Level, Memory, Store } from '@sentropic/scene/quality';
import { memoryOf, QUALITY_KEY } from './quality';

export * from '@sentropic/scene/fluidMeter';

/** The entry of one game beside the learnt quality of the device. */
export const keyOf = (name: string) => `${QUALITY_KEY}.${name}`;

/** As before: a bare store, a `memory`, null, or nothing (the guarded page store). */
export class FluidMeter extends EngineMeter {
  constructor(name?: string, most?: Level, store?: Store | Memory | null, steps?: readonly Step[]) {
    super(name, most, memoryOf(store), steps);
  }
}
