// Accounts that do not exist, for the tests and the trial page: a few people, and an adult who can say yes, no, nothing or late, and change their mind
// in the middle of a round. It runs beside the simulated service of the rooms. The site never reaches it: src/duo/closed.test.ts.
import type { Service } from '../../core/net/service';
import type { Tickets } from '../../core/net/tickets';
import type { Clock } from '../../core/net/wire';
import type { Connection } from '../../core/net/contract';
import type { Contact, Person } from '../accounts';
import type { Place, Players } from '../players';

/** « Renard bleu », « Panda vert », « Lapin rouge ». */
export const PEOPLE: readonly Person[] = [
  { id: 'p1', nickname: [0, 0], kind: 'child' },
  { id: 'p2', nickname: [1, 1], kind: 'child' },
  { id: 'p3', nickname: [2, 2], kind: 'adult' },
];

export type Mood = 'yes' | 'no' | 'nothing' | 'late';
type Method = 'me' | 'ask' | 'cancel' | 'mayPlay' | 'open' | 'renew' | 'leave';

interface Link { readonly from: string; readonly to: string; state: Contact['state']; allowed: boolean }

interface WorldInit {
  people: readonly Person[];
  tickets: Pick<Tickets, 'draw' | 'read'>;
  service(): Pick<Service, 'withdraw'>;
  clock: Clock;
  /** How long a right lasts, and how long a late answer takes. */
  lasts?: number;
  late?: number;
}

export type World = ReturnType<typeof createWorld>;

export function createWorld({ people, tickets, service, clock, lasts = 60_000, late = 20_000 }: WorldInit) {
  const links: Link[] = [];
  const listeners = new Map<string, Set<(friends: readonly Contact[]) => void>>();
  const seats = new Map<string, readonly string[]>(); // by pair and game: one ticket for each
  const until = new Map<string, number>(); // by name of a seat
  /** As the cookie does for the real service, `me` says whose seat it is. The ticket itself stays in this world. */
  const nameOf = (me: string, room: string) => `${me}@${room}`;
  const ticketOf = (name: string) => {
    const [me, room] = name.split('@');
    for (const [key, drawn] of seats) {
      const ticket = drawn[key.split('|').slice(0, 2).indexOf(me)];
      if (ticket !== undefined && tickets.read(ticket)?.room === room) return ticket;
    }
    return null;
  };
  const calls = new Set<string>(); // `<from>|<to>|<game>`
  let mood: Mood = 'yes';

  const between = (one: string, two: string) => links.find(({ from, to }) => (from === one && to === two) || (from === two && to === one));
  const friendsOf = (id: string): Contact[] => links
    .filter(({ from, to, state }) => from === id || (to === id && state === 'yes')) // a request that waits is seen by whoever sent it
    .map(({ from, to, state }) => {
      const other = from === id ? to : from;
      const call = [...calls].find((one) => one.startsWith(`${other}|${id}|`));
      return { ...people.find((one) => one.id === other)!, state, ...(call && { calls: call.split('|')[2] }) };
    });
  const tellAll = () => {
    for (const [id, tells] of listeners) for (const tell of tells) tell(friendsOf(id));
  };
  /** What the adult answers now to a question that is right by itself. */
  const answer = async <T>(yes: () => T, no: T): Promise<T> => {
    if (mood === 'nothing') await new Promise(() => {});
    if (mood === 'late') await new Promise<void>((done) => void clock.after(late, done));
    return mood === 'no' ? no : yes();
  };
  const isAllowed = (one: string, two: string) => between(one, two)?.state === 'yes' && between(one, two)!.allowed;

  const run: Record<Method, (me: string, ...rest: string[]) => unknown> = {
    me: (me) => people.find(({ id }) => id === me) ?? null,
    ask(me, nickname) {
      const to = people.find((one) => one.nickname.join() === nickname)?.id;
      if (to !== undefined && to !== me && !between(me, to)) links.push({ from: me, to, state: 'waiting', allowed: true });
      tellAll();
    },
    cancel(me, friend) {
      const at = links.findIndex(({ from, to, state }) => from === me && to === friend && state !== 'yes');
      if (at >= 0) links.splice(at, 1);
      tellAll();
    },
    mayPlay: (me, friend) => answer(() => (isAllowed(me, friend) ? 'yes' : 'no'), 'no'),
    open(me, friend, game) {
      if (!isAllowed(me, friend)) return null;
      const pair = [me, friend].sort();
      const key = `${pair.join('|')}|${game}`;
      const drawn = seats.get(key) ?? tickets.draw(game, 2);
      seats.set(key, drawn);
      const { room } = tickets.read(drawn[0])!;
      until.set(nameOf(me, room), clock.now() + lasts);
      calls.add(`${me}|${friend}|${game}`);
      tellAll();
      return { room, lasts };
    },
    renew: (me, friend, room) => {
      const asked = clock.now();
      return answer(() => {
        if (!isAllowed(me, friend) || (until.get(nameOf(me, room)) ?? 0) <= clock.now()) return null;
        until.set(nameOf(me, room), asked + lasts);
        return lasts;
      }, null);
    },
    leave(me, friend, game) {
      if (calls.delete(`${me}|${friend}|${game}`)) tellAll();
    },
  };

  return {
    people,
    /** For the service: whose seat this name is, and until when they keep it. */
    read: (name: string) => {
      const ticket = ticketOf(name);
      return ticket === null ? null : tickets.read(ticket);
    },
    right: (name: string) => until.get(name) ?? 0,
    links: (): readonly Readonly<Link>[] => links,
    get mood() { return mood; },
    set mood(next) { mood = next; },
    call: async (method: Method, me: string, ...rest: string[]): Promise<unknown> => run[method](me, ...rest),
    follow(me: string, tell: (friends: readonly Contact[]) => void) {
      const all = listeners.get(me) ?? new Set();
      listeners.set(me, all.add(tell));
      tell(friendsOf(me));
      return () => void all.delete(tell);
    },
    /** An answer to a request, or friends from the start. */
    decide(one: string, two: string, state: Contact['state']) {
      const link = between(one, two);
      if (link) Object.assign(link, { state, allowed: true });
      else links.push({ from: one, to: two, state, allowed: true });
      tellAll();
    },
    /** The adult of `one` changes their mind. The round of the two ends at once. Neither list changes. */
    withdraw(one: string, two: string) {
      const link = between(one, two);
      if (!link) return;
      link.allowed = false;
      const pair = [one, two].sort();
      for (const [key, drawn] of seats) {
        if (!key.startsWith(`${pair.join('|')}|`)) continue;
        const { room } = tickets.read(drawn[0])!;
        for (const id of pair) until.delete(nameOf(id, room));
        service().withdraw(room, pair.indexOf(one) + 1);
      }
    },
  };
}

/** How a page reaches this world: at once in a test, through another window in the trial. */
export interface Line {
  call(method: Method, ...rest: string[]): Promise<unknown>;
  follow(tell: (friends: readonly Contact[]) => void): () => void;
  connect(room: string, life?: string): Connection;
}

export const playersOver = ({ call, follow, connect }: Line): Players => ({
  me: () => call('me'),
  follow,
  ask: async (nickname) => void await call('ask', nickname.join()),
  cancel: async (friend) => void await call('cancel', friend),
  mayPlay: (friend) => call('mayPlay', friend),
  async open(game, friend): Promise<Place | null> {
    const given = await call('open', friend, game) as { room: string; lasts: number } | null;
    return given && {
      lasts: given.lasts,
      connect: (life) => connect(given.room, life),
      renew: () => call('renew', friend, given.room),
      leave: () => void call('leave', friend, game),
    };
  },
});
