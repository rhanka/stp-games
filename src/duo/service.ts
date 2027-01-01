/** The accounts and the rounds as the service of the games gives them. The cookie of this device says who plays: nothing here names anyone, or knows a ticket. */
import { createConnect } from '../core/net/connection';
import { type Clock, type OpenWire, pageClock, type Wire } from '../core/net/wire';
import type { Contact } from './accounts';
import type { Place, Players } from './players';

/** Milliseconds between two looks at the friends. */
const LOOK = 3000;

export interface ServiceInit {
  /** SHA-256 of the rules that this version of the site plays by. */
  rules: string;
  /** Without them, those of this page. */
  fetch?: typeof fetch;
  open?(): WebSocket;
  clock?: Clock;
}

const isJson = (response: Response) => response.headers.get('content-type')?.startsWith('application/json') === true;

export function playersOn({ rules, fetch: load = (...of) => fetch(...of), open = () => new WebSocket(new URL('/rooms/ws', location.href.replace(/^http/, 'ws'))), clock = pageClock }: ServiceInit): Players {
  const get = async (path: string): Promise<unknown> => {
    const response = await load(`/api/games/${path}`, { cache: 'no-store' });
    // Where the service is not there, the site answers with its own page, and 200.
    return response.ok && isJson(response) ? response.json() : null;
  };
  const post = async (path: string, body: object): Promise<unknown> => {
    const response = await load(`/api/games/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
    if (!response.ok) throw new Error(String(response.status));
    if (response.status === 204) return null;
    if (!isJson(response)) throw new TypeError('Not the service');
    return response.json();
  };
  const people = async (): Promise<Contact[]> => {
    const [list, calls] = await Promise.all([get('v1/friends'), get('play')]) as [unknown, Record<string, string> | null];
    return (Array.isArray(list) ? list as Contact[] : []).map((one) => ({ ...one, ...(typeof calls?.[one?.id] === 'string' && { calls: calls[one.id] }) }));
  };
  const looks = new Set<() => void>();
  const lookNow = () => looks.forEach((look) => look());

  return {
    me: () => get('v1/me'),
    follow(tell) {
      let over = false;
      let cancel = () => {};
      let last = 0;
      const look = () => {
        cancel();
        const own = ++last;
        people().then((list) => { if (!over && own === last) tell(list); }, () => {}).finally(() => { if (!over && own === last) cancel = clock.after(LOOK, look); });
      };
      looks.add(look);
      look();
      return () => {
        over = true;
        cancel();
        looks.delete(look);
      };
    },
    async ask(nickname) {
      await post('v1/connections', { nickname });
      lookNow();
    },
    async cancel(id) {
      await post('v1/connections/cancel', { id });
      lookNow();
    },
    mayPlay: async (friend) => ((await people()).some(({ id, state }) => id === friend && state === 'yes') ? 'yes' : 'no'),
    async open(game, friend): Promise<Place | null> {
      const enter = () => post('play', { game, friend }) as Promise<{ room: string; lasts: number } | null>;
      let given = await enter();
      if (typeof given?.room !== 'string') return null;
      let used = false;
      return {
        lasts: given.lasts,
        connect(life) {
          // The seat went to another device: this one asks to play again before it comes back.
          let ready: Promise<unknown> | null = used ? enter().then((next) => { given = next ?? given; }) : null;
          used = true;
          const wire: OpenWire = (events) => {
            let socket: WebSocket | null = null;
            let gone = false;
            const start = () => {
              ready = null;
              if (gone) return;
              socket = open();
              socket.binaryType = 'arraybuffer';
              socket.onopen = () => events.opened();
              socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => events.message(typeof data === 'string' ? data : new Uint8Array(data));
              socket.onclose = ({ code, reason }) => events.ended(code, reason);
            };
            if (ready) ready.then(start, start);
            else start();
            return {
              // The first text names the room in the place of a ticket. It opens nothing without the cookie.
              send(data) {
                if (socket?.readyState === 1) socket.send(typeof data === 'string' ? data.replace('"ticket":""', `"ticket":"${given!.room}"`) : new Uint8Array(data));
              },
              close() {
                gone = true;
                socket?.close();
              },
            } satisfies Wire;
          };
          const connect = createConnect({ clock, open: wire, random: Math.random, bytes: (length) => crypto.getRandomValues(new Uint8Array(length)) });
          return connect('', { rules, take: true, ...(life !== undefined && { life }) });
        },
        renew: () => post('play/renew', { room: given!.room }),
        leave: () => void post('play/leave', { room: given!.room }).catch(() => {}),
      };
    },
  };
}
