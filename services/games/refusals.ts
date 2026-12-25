// A no or an erasure that the base could not write: its volume is full, read only or broken. The round must not go on, and what was refused must never come back.
import type { Clock } from '../../src/core/net/wire';
import { AGAIN } from './copies';

interface RefusalsInit {
  clock: Clock;
  /** Writes, in one place that outlives the program, that the next start has to ask every agreement again. False: no place takes it. */
  doubt(): Promise<boolean>;
  /** Withdraws every yes and every device in the base, and ends the doubt. Throws as long as the base takes nothing. */
  withdraw(): void;
  /** `isShut` has changed: the rounds look at their agreements. */
  changed(): void;
  tell(event: 'a no is not kept' | 'every yes withdrawn'): void;
}

/**
 * From the first one that is not written, `isShut`: no agreement is in force and no yes is taken, for anybody. As soon as the base takes a write, everything is withdrawn, and only then
 * it opens again. What was asked is kept nowhere: tried again later, it could meet a session that is closed since, and it holds a cookie, or the code of a parent.
 */
export function createRefusals({ clock, doubt, withdraw, changed, tell }: RefusalsInit) {
  let isShut = false;
  let isStopped = false;
  let isKept = false;
  let cancel = () => {};
  const plan = () => {
    cancel();
    if (!isStopped) cancel = clock.after(AGAIN, () => void again());
  };
  const again = async () => {
    try {
      withdraw();
      isShut = false;
      tell('every yes withdrawn');
    } catch { /* not yet */ }
    if (!isShut) return changed();
    if (!isKept) isKept = await doubt();
    if (isShut) plan();
  };
  return {
    isShut: () => isShut,
    /** Whether it is now written somewhere that it was asked. */
    async failed(): Promise<boolean> {
      if (!isShut) {
        isShut = true;
        isKept = false;
        plan(); // the first one alone: many of them would put it off for ever
      }
      changed();
      if (!isKept) isKept = await doubt();
      if (!isKept) tell('a no is not kept');
      return isKept;
    },
    stop() {
      isStopped = true;
      cancel();
    },
  };
}
