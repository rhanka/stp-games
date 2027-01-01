// Two devices and the service on a network of its own, with its own clock and its own chance: no test waits, and the same seed gives the same run.
import { createRandom } from '../random';
import { createConnect } from './connection';
import type { Connect, RoomCode } from './contract';
import { createService, type Service } from './service';
import { createTickets, type Tickets } from './tickets';
import { BROKEN, type Clock, type Guest, type OpenWire } from './wire';

export const RULES = '5'.repeat(64);

export interface SimulatorInit {
  seed?: number;
  codes: Readonly<Record<string, RoomCode>>;
  /** Milliseconds in one direction. */
  delay?: number;
  /** Added to it, up to this. */
  variation?: number;
  /** Share of the messages that are lost once, and sent again. */
  loss?: number;
  /** As the service takes them. Without `read`, the tickets that the simulator has drawn. */
  read?: Tickets['read'];
  right?(ticket: string): number;
}

/** A page open on a device. */
export interface Page {
  readonly connect: Connect;
  readonly clock: Clock;
  /** The page goes, and all that it waits for. Its device may open another one. */
  unload(): void;
}

export interface Simulator {
  readonly clock: Clock;
  readonly service: Service;
  random(): number;
  draw(game: string, seats: number): string[];
  readonly read: Tickets['read'];
  page(device: string): Page;
  /** The connections of this device break, and both sides know it. */
  cut(device: string): void;
  /** Nothing passes any more, not even what is on its way, and nobody is told: each side notices by itself. */
  silence(device: string, ms: number): void;
  /** The process of the rules stops, and a new one starts from the last save after this time. */
  restart(ms?: number): void;
  /** Runs for this time, or until something is true. Says whether it is. */
  run(ms: number, until?: () => boolean): boolean;
}

export function createSimulator({ seed = 1, codes, delay = 40, variation = 10, loss = 0, read, right }: SimulatorInit): Simulator {
  const random = createRandom(seed);
  const bytes = (length: number) => Uint8Array.from({ length }, () => Math.floor(random() * 256));
  let time = 0;
  let order = 0;
  const queue: { when: number; order: number; run: (() => void) | null }[] = [];

  const clock: Clock = {
    now: () => time,
    after(ms, run) {
      const event = { when: time + Math.max(0, ms), order: order++, run: run as (() => void) | null };
      let at = queue.length;
      while (at > 0 && queue[at - 1].when > event.when) at--;
      queue.splice(at, 0, event);
      return () => { event.run = null; };
    },
  };

  const tickets = createTickets('simulator', clock.now, bytes);
  const service = createService({ codes, rules: RULES, read: read ?? tickets.read, right, clock, bytes });
  const silentUntil = new Map<string, number>();
  const silence = (device: string) => Math.max(time, silentUntil.get(device) ?? 0);
  const travel = () => delay + random() * variation;
  interface Open { readonly device: string; broken: boolean; readonly known: () => void; readonly told: () => void }
  const wires = new Set<Open>();

  /** One direction. A lost message is sent again after one and a quarter round trips, and holds back the next ones. */
  const direction = (device: string, open: { broken: boolean }) => {
    let last = 0;
    const line: (() => void)[] = []; // in the order in which they were sent
    const pass = () => {
      if (open.broken) return;
      const rest = silence(device) - time;
      if (rest > 0) clock.after(rest, pass);
      else line.shift()!();
    };
    return (arrive: () => void) => {
      let when = silence(device) + travel();
      while (random() < loss) when += Math.max(2.5 * delay, 10);
      last = Math.max(last, when);
      line.push(arrive);
      clock.after(last - time, pass);
    };
  };

  const openWire = (device: string): OpenWire => (events) => {
    let guest: Guest | null = null;
    let heard = true; // by the page
    const open: Open = {
      device,
      broken: false,
      known: () => guest?.ended(),
      told: () => { if (heard) events.ended(BROKEN, ''); },
    };
    wires.add(open);
    const up = direction(device, open);
    const down = direction(device, open);
    up(() => {
      guest = service.attach({
        send: (data) => down(() => { if (heard) events.message(data); }),
        close: (code, reason) => down(() => {
          wires.delete(open);
          if (heard) events.ended(code, reason);
        }),
      });
      down(() => { if (heard) events.opened(); });
    });
    return {
      send: (data) => up(() => guest?.message(data)),
      close() {
        if (!heard) return;
        heard = false;
        up(() => {
          wires.delete(open);
          guest?.ended();
        });
      },
    };
  };

  const breakWire = (open: Open) => {
    open.broken = true;
    wires.delete(open);
  };

  return {
    clock, service, random,
    draw: tickets.draw,
    read: tickets.read,
    page(device) {
      let there = true;
      const own: Clock = { now: clock.now, after: (ms, run) => clock.after(ms, () => { if (there) run(); }) };
      const opened = new Set<{ close(): void }>();
      const wire = openWire(device);
      return {
        clock: own,
        connect: createConnect({
          clock: own, random, bytes,
          open(events) {
            const one = wire(events);
            opened.add(one);
            return one;
          },
        }),
        unload() {
          there = false;
          for (const one of opened) one.close(); // heard only if the network lets it pass
        },
      };
    },
    cut(device) {
      for (const open of [...wires]) {
        if (open.device !== device) continue;
        breakWire(open);
        open.known();
        open.told();
      }
    },
    silence(device, ms) {
      silentUntil.set(device, Math.max(silence(device), time + ms));
      for (const open of wires) {
        if (open.device !== device) continue;
        clock.after(5000 + random() * 2000, () => {
          if (open.broken || !wires.has(open) || silence(device) === time) return;
          breakWire(open);
          open.known();
          clock.after(silence(device) - time + travel(), open.told); // unless the page has given up before
        });
      }
    },
    restart(ms = 200) {
      service.stopRules();
      clock.after(ms, service.startRules);
    },
    run(ms, until = () => false) {
      const stop = time + ms;
      while (!until()) {
        if (queue.length === 0 || queue[0].when > stop) {
          time = stop;
          return until();
        }
        const { when, run } = queue.shift()!;
        time = Math.max(time, when);
        run?.();
      }
      return true;
    },
  };
}
