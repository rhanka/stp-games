// The rounds between two people: who holds which seat, and the check that keeps a round open. A seat belongs to a person and the session with which they asked
// for it. The page knows the name of the room, which opens nothing: the ticket is signed here, for this connection, and goes to the rooms alone.
import type { IncomingMessage } from 'node:http';
import { ends, type Hello, type Ticket } from '../../src/core/net/contract';
import { base64url, type Clock, type Data, type Guest, type Link } from '../../src/core/net/wire';
import type { Accounts } from './accounts';
import type { Rooms } from './rooms';

/** Milliseconds. */
export const TIMES = {
  check: 4000,
  retry: 1000, // after an error of the accounts. The second one is a no
  fresh: 6000, // since the last good check: nothing passes after it, even when the process was held
  ticket: 120_000,
  lasts: 60_000, // how long a page goes on without news of its right
  empty: 600_000, // without any connection, as in the rooms
  hello: 5000,
};
const HELLO = 4096;
const APP = 'games';

export interface RoundsInit {
  accounts: Accounts;
  rooms: Rooms;
  /** The games that two devices can play. */
  games: readonly string[];
  sign(ticket: Ticket): string;
  clock: Clock;
  bytes(length: number): Uint8Array;
}

/** `serial`: that of its last ticket. No two sessions of a round ever have the same one. */
interface Hold { readonly session: string; serial: number; link: Link | null; hasCome?: true }
interface Round {
  readonly game: string;
  readonly room: string;
  /** The agreement with which it began. */
  readonly agreement: string;
  /** The people in the order of their seats. */
  readonly pair: readonly [string, string];
  readonly holds: [Hold | null, Hold | null];
  /** Every connection that has asked for a seat and is not closed. */
  readonly inside: Set<Link>;
  /** By session, a seat that went to another device of its player. The rooms leave it to this one until the other one has come in. `isCut`: its tickets are over. */
  readonly lost: Map<string, { readonly at: 0 | 1; readonly hold: Hold; isCut: boolean }>;
  serial: number;
  /** The last good check. */
  good: number;
  /** The accounts have failed since. */
  failed: boolean;
  /** Since when nobody is connected. */
  empty: number;
  cancel(): void;
}

export type Rounds = ReturnType<typeof createRounds>;

/** An end of the whole room. The page never learns which. */
const OVER: readonly number[] = [ends.done, ends.failed, ends.refused, ends.over, ends.dismissed];

export function createRounds({ accounts, rooms, games, sign, clock, bytes }: RoundsInit) {
  const rounds = new Map<string, Round>(); // by room
  const seats = new Map<string, { readonly round: Round; readonly at: 0 | 1 }>(); // by session: one seat at most

  /** The ordinary end, the same for both whatever the reason. Nothing brings the room back. */
  const end = (round: Round) => {
    if (!rounds.delete(round.room)) return;
    round.cancel();
    rooms.endRoom(APP, round.room); // first: a connection that closes before it would tell the other player that this one is gone
    for (const hold of round.holds) {
      if (!hold) continue;
      seats.delete(hold.session);
    }
    for (const link of [...round.inside]) link.close(ends.done, 'done');
  };

  /** Asks the accounts now. A no ends the round at once, an error is asked again a second later. */
  const check = (round: Round): boolean => {
    if (rounds.get(round.room) !== round) return false;
    round.cancel();
    const now = clock.now();
    if (round.holds.some((hold) => hold?.link)) round.empty = now;
    let good: boolean | null = null;
    try {
      // A device without its seat first: it goes alone.
      for (const one of round.lost.values()) {
        if (one.isCut || accounts.isLive(one.hold.session)) continue;
        one.isCut = true;
        rooms.endSeat(APP, round.room, one.at + 1, one.hold.serial);
      }
      good = now - round.empty <= TIMES.empty && agreementOf(...round.pair) === round.agreement && round.holds.every((hold) => !hold || accounts.isLive(hold.session));
    } catch { /* null: nobody knows */ }
    if (good === false || (good === null && round.failed)) {
      end(round);
      return false;
    }
    round.failed = good === null;
    if (good) round.good = now;
    round.cancel = clock.after(good ? TIMES.check : TIMES.retry, () => void check(round));
    return good === true;
  };
  const agreementOf = (one: string, two: string): string | undefined => {
    const pair = accounts.pair?.(one, two);
    if (one === two || pair?.allowed !== true || typeof pair.agreement !== 'string' || !pair.agreement || typeof pair.sameFamily !== 'boolean') return undefined;
    if (!Array.isArray(pair.kinds) || pair.kinds.length !== 2) return undefined;
    const [first, second] = pair.kinds;
    if (first === 'child' && second === 'child') return pair.agreement;
    if (pair.sameFamily && ((first === 'adult' && second === 'child') || (first === 'child' && second === 'adult'))) return pair.agreement;
    return undefined;
  };
  /** For each message, in both directions: a process that was held does not pass what waited. */
  const mayPass = (round: Round) => clock.now() - round.good <= TIMES.fresh || check(round);

  const seatOf = (request: IncomingMessage, room: string) => {
    const who = accounts.who(request);
    const seat = who && seats.get(who.session);
    if (!seat || seat.round.room !== room || seat.round.pair[seat.at] !== who.person) return null;
    return { ...seat, hold: seat.round.holds[seat.at]! };
  };

  /** A device whose seat another one has asked for. It keeps the place, also after a cut, as long as the other one has never come in. */
  const waitingOf = (request: IncomingMessage, room: string) => {
    const who = accounts.who(request);
    const round = rounds.get(room);
    const lost = who && round?.lost.get(who.session);
    if (!lost || round!.pair[lost.at] !== who!.person || round!.holds[lost.at]?.hasCome || !accounts.isLive(who!.session)) return null;
    return { round: round!, at: lost.at, hold: lost.hold };
  };

  /** The ticket of one connection. The page sends the name of a room, which gives no right. Undefined is a no, for good; an error is not: nobody knows, and the page asks
      again by itself. The rooms of cluster-mesh ask with these same words. */
  const ticketOf = (request: IncomingMessage, asked: string): string | undefined => {
    const seat = seatOf(request, asked) ?? waitingOf(request, asked);
    if (!seat) return undefined;
    const { round, hold, at } = seat;
    if (!check(round)) {
      if (rounds.has(round.room)) throw new Error('The accounts do not answer');
      return undefined;
    }
    // Above every ticket of this seat that is over, or that the other device has had: the rooms would refuse this one for good.
    const cut = round.lost.get(hold.session);
    if (cut || [...round.lost.values()].some((one) => one.at === at && one.hold.serial > hold.serial)) hold.serial = ++round.serial;
    if (cut) cut.isCut = false;
    const from = clock.now();
    return sign({ v: 1, app: APP, game: round.game, room: round.room, seats: 2, seat: at + 1, serial: hold.serial, from, until: from + TIMES.ticket });
  };

  return {
    ticketOf,
    mayPass(request: IncomingMessage, room: string): boolean {
      const seat = seatOf(request, room);
      return seat !== null && mayPass(seat.round);
    },

    /** The player of this request wants to play with this friend. Null: no, whatever the reason. */
    open(request: IncomingMessage, game: string, friend: string): { room: string; lasts: number } | null {
      const who = accounts.who(request);
      if (!who || who.person === friend || !games.includes(game)) return null;
      const agreement = agreementOf(who.person, friend);
      if (!agreement) return null;
      const pair = [who.person, friend].sort() as [string, string];
      let round = [...rounds.values()].find((one) => one.game === game && one.pair[0] === pair[0] && one.pair[1] === pair[1]);
      if (round && !check(round)) {
        if (rounds.has(round.room)) return null; // the accounts have failed: nobody knows
        round = undefined;
      }
      const before = seats.get(who.session);
      if (before && before.round !== round) end(before.round); // one seat for a session: its player has left the other one
      if (!round) {
        const now = clock.now();
        round = { game, room: base64url(bytes(16)), agreement, pair, holds: [null, null], inside: new Set(), lost: new Map(), serial: 0, good: now, failed: false, empty: now, cancel() {} };
        rounds.set(round.room, round);
      }
      const at = pair[0] === who.person ? 0 : 1;
      const old = round.holds[at];
      if (old?.session !== who.session) {
        // The person asks on another device: the seat goes there, with a higher number than any ticket of before.
        if (old) {
          seats.delete(old.session);
          round.lost.set(old.session, { at, hold: old, isCut: false });
        }
        round.lost.delete(who.session);
        round.holds[at] = { session: who.session, serial: ++round.serial, link: null };
        seats.set(who.session, { round, at });
      }
      return check(round) ? { room: round.room, lasts: TIMES.lasts } : null;
    },

    /** How long the page may go on without asking again. Null: it is over. */
    renew(request: IncomingMessage, room: string): number | null {
      const seat = seatOf(request, room) ?? waitingOf(request, room);
      return seat && check(seat.round) ? TIMES.lasts : null;
    },

    /** The player has left: the round is over for both. */
    leave(request: IncomingMessage, room: string): void {
      const seat = seatOf(request, room);
      if (seat) end(seat.round);
    },

    /** The friends who wait for this person now, and in which game. */
    calls(person: string): Record<string, string> {
      const waiting = [...rounds.values()].filter(({ pair, holds }) => pair.includes(person) && !holds[pair.indexOf(person)]?.link && holds[1 - pair.indexOf(person)]?.link);
      return Object.fromEntries(waiting.map(({ game, pair }) => [pair[1 - pair.indexOf(person)], game]));
    },

    /** The accounts have written something. */
    changed: () => rounds.forEach((round) => void check(round)),

    /** One connection of a page, opened by this request. Every entry, also a return after a cut, asks the accounts before any seat. */
    attach(request: IncomingMessage, link: Link): Guest {
      let closed = false;
      let asked = false;
      let inner: Guest | null = null;
      let place: { readonly round: Round; readonly hold: Hold } | null = null;

      const release = () => {
        closed = true;
        cancelSlow();
        place?.round.inside.delete(outer);
        if (place?.hold.link === outer) {
          place.hold.link = null;
          place.round.empty = clock.now();
        }
        inner?.ended();
      };
      /** Whether it has left. */
      const pass = (data: Data): boolean => {
        if (closed || !place || !mayPass(place.round) || closed) return false;
        link.send(data);
        return true;
      };
      const outer: Link = {
        send: (data) => void pass(data),
        close(code, reason) {
          if (closed) return;
          release();
          link.close(code, reason);
        },
      };
      const cancelSlow = clock.after(TIMES.hello, () => outer.close(ends.slow, 'slow'));

      const enter = (hello: Hello) => {
        const seat = seatOf(request, hello.ticket) ?? waitingOf(request, hello.ticket);
        const ticket = ticketOf(request, hello.ticket);
        if (!seat || ticket === undefined) return outer.close(ends.refused, '');
        const { round, hold } = seat;
        place = { round, hold };
        round.inside.add(outer);
        inner = rooms.attach({
          send(data) {
            // The first text: the room has given the seat. A return that it has refused has taken nothing.
            const passed = pass(data);
            if (hold.link === outer || typeof data !== 'string') return;
            if (passed && !closed) {
              hold.link = outer;
              hold.hasCome = true;
            } else outer.close(1011, ''); // its place is not told: it comes back by itself
          },
          close(code, reason) {
            if (hold.link === outer && OVER.includes(code)) end(round);
            else outer.close(OVER.includes(code) ? ends.refused : code, OVER.includes(code) ? '' : reason);
          },
        });
        inner.message(JSON.stringify({ ...hello, ticket } satisfies Hello));
      };

      return {
        message(data: Data) {
          if (closed) return;
          if (asked) {
            if (inner && place && mayPass(place.round)) inner.message(data);
            return;
          }
          asked = true;
          cancelSlow();
          const hello = typeof data === 'string' && data.length <= HELLO ? readHello(data) : null;
          try {
            if (hello) enter(hello);
            else outer.close(ends.refused, '');
          } catch {
            outer.close(1011, ''); // the accounts have failed
          }
        },
        ended() {
          if (!closed) release();
        },
      };
    },

    count: () => ({ rounds: rounds.size, seats: seats.size }),
    stop: () => rounds.forEach(end),
  };
}

function readHello(text: string): Hello | null {
  try {
    const { ticket, rules, device, take, life } = JSON.parse(text) as Partial<Hello>;
    if (typeof ticket !== 'string' || typeof rules !== 'string' || typeof device !== 'string') return null;
    return { ticket, rules, device, ...(take === true && { take }), ...(typeof life === 'string' && { life }) };
  } catch {
    return null;
  }
}
