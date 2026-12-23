/** One power for each pilot. It is earned by slides, on the button of the gadget when the hands are empty. */
import { giveBoost, type Kart, LEVELS, note, type PilotId, type Race } from './state';
import { sign } from './maths';

/** What each stage of a slide adds: a power is ready at 1, so three or four times in a race. */
export const ENERGY = [0, 0.06, 0.11, 0.2] as const;
/** Seconds of the powers that last. */
const LASTS: Readonly<Partial<Record<PilotId, number>>> = { nox: 4, vesper: 6, bison: 5, croc: 1.6 };
const BASS = 24;
const BITE = 45;

export const isReady = (kart: Kart): boolean => kart.energy >= 1 && kart.gadget === null && kart.opening === 0 && kart.ride === 0;
/** Whether this one is under this power now. */
export const under = (kart: Kart, pilot: PilotId): boolean => kart.special > 0 && kart.pilot === pilot;

/** The nearest one ahead, within these metres, or -1. */
export function nextOf(race: Race, seat: number, within: number): number {
  let [best, gap] = [-1, within];
  for (let i = 0; i < race.karts.length; i++) {
    const far = race.karts[i].s - race.karts[seat].s;
    if (i !== seat && far > 0 && far < gap && race.karts[i].finish === null) [best, gap] = [i, far];
  }
  return best;
}

export function usePower(race: Race, seat: number): void {
  const kart = race.karts[seat];
  const { pilot } = kart;
  kart.energy = 0;
  kart.special = LASTS[pilot] ?? 0;
  note(race, 'power', seat, pilot);
  if (pilot === 'moka') {
    // Whatever the one ahead holds; with empty hands there, something for the road.
    const other = nextOf(race, seat, 120);
    const taken = other < 0 ? null : race.karts[other].gadget;
    kart.gadget = taken ?? 'canette';
    kart.count = 1;
    if (taken) race.karts[other].gadget = null;
  } else if (pilot === 'suie') {
    // Over the pack.
    giveBoost(race, seat, 'can');
    kart.slide = kart.charge = 0;
    kart.air = true;
    kart.vy = 15;
    kart.safe = Math.max(kart.safe, 1.4);
  } else if (pilot === 'remi') {
    for (const other of race.karts) {
      if (other === kart || Math.abs(other.s - kart.s) > BASS || other.safe > 0 || under(other, 'nox')) continue;
      other.slip = 0.9;
      other.slide = other.charge = other.boost = 0;
      other.vd += (sign(other.d - kart.d) || 1) * 3;
    }
    giveBoost(race, seat, 'one');
  } else if (pilot === 'croc') {
    const other = nextOf(race, seat, BITE);
    if (other >= 0) race.karts[other].vs *= 0.78;
    kart.vs = Math.max(kart.vs, LEVELS[race.level].top * 1.5);
    giveBoost(race, seat, 'three');
  } else if (pilot === 'bison') giveBoost(race, seat, 'two');
}
