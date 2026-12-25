// The side of the device, as the contract describes it. For the simulator and the windows only: the real one comes from the service.
import { isFinal } from './closing';
import type { Connect, Connection, Place, State } from './contract';
import { base64url, BROKEN, LARGEST, type Clock, type Data, type OpenWire, type Wire } from './wire';

/** Milliseconds. */
export const TIMES = {
  open: 5000, // for the first answer of an attempt
  ask: 5000, // of silence, before asking for a sign of life
  answer: 2500, // for this sign
  wait: 2000, // at most, between two attempts
  steady: 10_000, // a connection that lasted less counts as a failure
  take: 30_000, // what the player asked for lapses
};
const DEVICE = 16; // characters of its name, at the end of `life`
const LIFE = /^[\w-]{28}$/;

interface World {
  open: OpenWire;
  clock: Clock;
  /** In [0, 1): spreads the attempts. */
  random(): number;
  bytes(length: number): Uint8Array;
}

type Tell = Parameters<Connection['onState']>[0];

export function createConnect({ open, clock, random, bytes }: World): Connect {
  return (ticket, { rules, life: given, take = false }) => {
    let life = given !== undefined && LIFE.test(given) ? given : undefined; // a storage can give anything back
    const device = life?.slice(-DEVICE) ?? base64url(bytes(12));
    const began = clock.now();
    let state: State = 'opening';
    let place: Place | undefined;
    let failures = 0;
    /** The attempt that carries the messages, once the service has answered it. */
    let current: { wire: Wire; ask(): void } | null = null;
    let giveUp = () => {};
    let wake: (() => void) | null = null;
    const states = new Set<Tell>();
    const listeners = new Set<(message: Uint8Array) => void>();

    const turn = (next: State, end?: { code: number; reason: string }) => {
      if (state === next || state === 'closed') return;
      state = next;
      for (const tell of [...states]) tell(next, end);
    };
    const hello = () => JSON.stringify({
      ticket, rules, device,
      ...(take && !place && clock.now() - began < TIMES.take && { take: true }),
      ...(life !== undefined && { life }),
    });

    const attempt = () => {
      let over = false;
      let since: number | null = null;
      let heard = false; // since the last question
      let last = 0;
      let cancelWatch = () => {};
      const end = (code: number, reason: string) => {
        if (over) return;
        over = true;
        cancelLate();
        cancelWatch();
        current = null;
        wire.close();
        after(code, reason, since !== null && clock.now() - since >= TIMES.steady);
      };
      const ask = () => {
        cancelWatch();
        heard = false;
        wire.send('?');
        cancelWatch = clock.after(TIMES.answer, () => (heard ? watch() : end(BROKEN, 'silent')));
      };
      const watch = () => {
        cancelWatch = clock.after(last + TIMES.ask - clock.now(), () => (clock.now() - last >= TIMES.ask ? ask() : watch()));
      };
      const cancelLate = clock.after(TIMES.open, () => end(BROKEN, 'late'));
      const message = (data: Data) => {
        if (over) return;
        heard = true;
        last = clock.now();
        if (typeof data !== 'string') {
          for (const listen of [...listeners]) listen(data);
          return;
        }
        // The first text is our place. A text that we do not know is ignored.
        if (since !== null || !data.startsWith('{')) return;
        cancelLate();
        since = last;
        place = JSON.parse(data) as Place;
        life = place.life;
        current = { wire, ask };
        watch();
        turn('open');
      };
      const wire = open({ opened: () => { if (!over) wire.send(hello()); }, message, ended: end });
      giveUp = () => {
        over = true;
        cancelLate();
        cancelWatch();
        current = null;
        wire.close();
      };
    };

    const after = (code: number, reason: string, lasted: boolean) => {
      if (state === 'closed') return;
      if (isFinal(code)) {
        turn('closed', { code, reason });
        return;
      }
      failures = lasted ? 0 : failures + 1;
      const wait = Math.min(TIMES.wait, 50 * 2 ** failures) * (0.5 + random() / 2);
      const again = () => {
        cancel();
        wake = null;
        attempt();
      };
      const cancel = clock.after(wait, again);
      wake = again;
      giveUp = cancel;
      turn('lost', { code, reason });
    };

    attempt();
    return {
      get state() { return state; },
      get place() { return place; },
      onState(tell) {
        states.add(tell);
        return () => void states.delete(tell);
      },
      receive(listen) {
        listeners.add(listen);
        return () => void listeners.delete(listen);
      },
      send(message) {
        if (message.length > LARGEST) throw new RangeError(`${LARGEST} bytes at most`);
        if (state === 'open') current?.wire.send(message);
      },
      retry() {
        if (state === 'closed') return; // an attempt could still wait behind a cut
        failures = 0;
        if (wake) wake();
        else current?.ask(); // it looks open, and may be dead
      },
      close() {
        turn('closed', { code: 1000, reason: '' });
        giveUp();
      },
    };
  };
}
