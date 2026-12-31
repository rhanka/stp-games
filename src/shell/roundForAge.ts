import type { Age } from '../core/ages';
import type { GameModule } from '../core/contract';

/** A round for another age band stays in the profile until that band is chosen. */
export function roundForAge<T extends { options: Readonly<Record<string, string>> }>(module: GameModule, age: Age | undefined, round?: T): T | undefined {
  return round && module.acceptsRound?.(age, round.options) !== false ? round : undefined;
}
