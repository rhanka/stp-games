// A no that the base could not write: its volume is full, read only or broken. The round must not go on, and nobody has to say the no again.
import type { Clock } from '../../src/core/net/wire';
import { AGAIN } from './copies';

const MANY = 200;

interface RefusalsInit {
  clock: Clock;
  /** From now on, whatever stops the program, its next start asks every agreement again. */
  doubt(): void;
  /** Ends the doubt. Throws as long as the base takes nothing. */
  trust(): void;
  /** The rounds look at their agreements. */
  changed(): void;
}

/**
 * From the first no that is not written, `isShut`: no agreement is in force and no yes is taken, for anybody, since nobody knows which others are missing. It lasts until each of
 * them is written, or refused by the accounts for another reason. They are in memory alone: `doubt` stands for them if the program stops.
 */
export function createRefusals({ clock, doubt, trust, changed }: RefusalsInit) {
  const waiting = new Map<string, () => Response | Promise<Response>>();
  let isShut = false;
  let isStopped = false;
  let cancel = () => {};
  /** Only an error says that it is not written. */
  const isDone = async (ask: () => Response | Promise<Response>) => {
    try {
      return (await ask()).status < 500;
    } catch {
      return false;
    }
  };
  const again = async () => {
    for (const [name, ask] of [...waiting]) if (await isDone(ask)) waiting.delete(name);
    try {
      if (waiting.size === 0) {
        trust();
        isShut = false;
        return;
      }
    } catch { /* not yet */ }
    plan();
  };
  const plan = () => {
    cancel();
    if (!isStopped) cancel = clock.after(AGAIN, () => void again());
  };
  return {
    isShut: () => isShut,
    /** `name` is null for what cannot be kept, and has to be asked again. Null: it is not written. */
    async send(name: string | null, ask: () => Response | Promise<Response>): Promise<Response | null> {
      let response: Response | undefined;
      if (await isDone(async () => (response = await ask()))) {
        if (name !== null) waiting.delete(name);
        return response!;
      }
      if (name !== null && waiting.size < MANY) waiting.set(name, ask);
      if (!isShut) {
        isShut = true;
        doubt();
        plan();
      }
      changed();
      return null;
    },
    stop() {
      isStopped = true;
      cancel();
    },
  };
}
