import type { RoundOptions } from '../../core/contract';

export const SPRINT = {
  mode: 'sprint', circuit: 'paris', aspect: 'paris', vitesse: 'nuit', tours: '1',
  aide: 'oui', conduite: 'pouce', bolide: 'lame', pilote: 'nox',
} as const;

export const SPRINT_SEAT = 1;

export const SPRINT_GRID = [{ kart: 'lame', pilot: 'bison' }, { kart: 'lame', pilot: 'nox' }] as const;

// The shell creates the round synchronously, with its own options object and seed.
// Carry the return address and rematch seed in memory for that round alone.
type Visit = { classic: RoundOptions; entry: string; seed?: number };
export const sprintVisits = new WeakMap<RoundOptions, Visit>();
let starting: Visit | undefined;

export function startSprint(visit: Visit, start: () => boolean) {
  starting = visit;
  try {
    return start();
  } finally {
    starting = undefined;
  }
}

export function sprintSeed(options: RoundOptions, seed: number) {
  if (!starting) return seed;
  sprintVisits.set(options, starting);
  return starting.seed ??= seed;
}
