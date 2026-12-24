// The simulator of the service in one window of a browser, and the devices in others: BroadcastChannel carries what a network would. No server at all.
import { createConnect } from './connection';
import type { Connect } from './contract';
import type { Service } from './service';
import { base64url, BROKEN, type Clock, type Data, type Guest } from './wire';

/** Milliseconds. A window that closes tells nobody. */
const BEAT = 1000;
const DEAD = 5000;

export type Channel = Pick<BroadcastChannel, 'postMessage' | 'addEventListener' | 'removeEventListener'>;

type Up = { readonly to: 'service'; readonly link: string; readonly kind: 'open' | 'beat' | 'close' } | { readonly to: 'service'; readonly link: string; readonly kind: 'data'; readonly data: Data };
type Down = { readonly to: string } & ({ readonly kind: 'opened' } | { readonly kind: 'data'; readonly data: Data } | { readonly kind: 'ended'; readonly code: number; readonly reason: string });

export const pageClock: Clock = {
  now: Date.now,
  after(ms, run) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};
export const randomBytes = (length: number): Uint8Array => crypto.getRandomValues(new Uint8Array(length));

export interface Referee {
  /** The connection of this seat breaks, and both sides know it. */
  cut(seat: number): void;
  /** Nothing passes for this time, for anyone. What was sent meanwhile arrives after it. */
  silence(ms: number): void;
}

/** Gives the service to the other windows. */
export function serveWindows(channel: Channel, service: Service, clock: Clock = pageClock): Referee {
  interface Open { guest: Guest; seat?: number; dead(): void }
  const links = new Map<string, Open>();
  let held: (() => void)[] | null = null; // during a silence
  const pass = (run: () => void) => {
    if (held) held.push(run);
    else run();
  };
  const post = (message: Down) => pass(() => channel.postMessage(message));

  const forget = (name: string) => {
    const link = links.get(name);
    link?.dead();
    links.delete(name);
    return link;
  };
  const breakLink = (name: string) => {
    const link = forget(name);
    post({ to: name, kind: 'ended', code: BROKEN, reason: '' });
    link?.guest.ended();
  };
  const watch = (name: string) => clock.after(DEAD, () => breakLink(name));

  const receive = (message: Up) => {
    const { link: name } = message;
    if (message.kind === 'open') {
      const link: Open = {
        dead: watch(name),
        guest: service.attach({
          send(data) {
            if (typeof data === 'string' && data.startsWith('{')) link.seat ??= (JSON.parse(data) as { seat: number }).seat;
            post({ to: name, kind: 'data', data });
          },
          close(code, reason) {
            forget(name);
            post({ to: name, kind: 'ended', code, reason });
          },
        }),
      };
      links.set(name, link);
      post({ to: name, kind: 'opened' });
      return;
    }
    const link = links.get(name);
    if (!link) {
      if (message.kind === 'beat') post({ to: name, kind: 'ended', code: BROKEN, reason: '' });
      return;
    }
    link.dead();
    link.dead = watch(name);
    if (message.kind === 'data') link.guest.message(message.data);
    if (message.kind === 'close') forget(name)?.guest.ended();
  };
  channel.addEventListener('message', ({ data }: MessageEvent<Up | Down>) => {
    if (data.to === 'service') pass(() => receive(data as Up));
  });

  return {
    cut(seat) {
      for (const [name, link] of [...links]) if (link.seat === seat) breakLink(name);
    },
    silence(ms) {
      if (held) return;
      held = [];
      clock.after(ms, () => {
        const waiting = held ?? [];
        held = null;
        for (const run of waiting) run();
      });
    },
  };
}

/** `connect` for a window that is a device. */
export function connectWindows(channel: Channel, clock: Clock = pageClock, bytes = randomBytes): Connect {
  return createConnect({
    clock, bytes,
    random: Math.random,
    open(events) {
      const link = base64url(bytes(9));
      let stopBeat = () => {};
      const beat = () => {
        stopBeat = clock.after(BEAT, () => {
          channel.postMessage({ to: 'service', link, kind: 'beat' } satisfies Up);
          beat();
        });
      };
      const stop = () => {
        stopBeat();
        channel.removeEventListener('message', listen as EventListener);
      };
      const listen = ({ data }: MessageEvent<Up | Down>) => {
        if (data.to !== link) return;
        const message = data as Down;
        if (message.kind === 'opened') events.opened();
        else if (message.kind === 'data') events.message(message.data);
        else {
          stop();
          events.ended(message.code, message.reason);
        }
      };
      channel.addEventListener('message', listen as EventListener);
      channel.postMessage({ to: 'service', link, kind: 'open' } satisfies Up);
      beat();
      return {
        send: (data) => channel.postMessage({ to: 'service', link, kind: 'data', data } satisfies Up),
        close() {
          stop();
          channel.postMessage({ to: 'service', link, kind: 'close' } satisfies Up);
        },
      };
    },
  });
}
