// The rounds between two people: who holds which seat, and the check that keeps a round open. A seat belongs to a person and the session with which they asked
// for it. The page knows the name of the room, which opens nothing: the ticket is signed here, for this connection, and goes to the rooms alone.
import type { IncomingMessage } from 'node:http';
import { ends, type Hello, type Place, type Ticket } from '../../src/core/net/contract';
import { base64url, type Clock, type Data, type Guest, type Link } from '../../src/core/net/wire';
import type { Accounts } from './accounts';
import type { Rooms } from './rooms';

/** Milliseconds. */
export const TIMES = {
  check: 4000,
  retry: 1000, // after the first error of the accounts; after the next ones, as long as between two checks
  silent: 60_000, // of accounts that have not answered since: the round is over
  fresh: 6000, // since the start of the last good check: nothing passes after it, even when the process was held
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
  /** Milliseconds that never go back. On Linux they stand still while the machine sleeps, so the clock of the day is asked too. */
  mono?(): number;
  bytes(length: number): Uint8Array;
}

/** `connection`: the one that has the seat now, by the number that the rooms give it. `serial`: that of its last ticket. No two sessions of a round ever have the same one. */
interface Hold { readonly session: string; serial: number; connection: number | null; hasCome?: true }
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
  /** When the last good check began, on both clocks. */
  good: Moment;
  /** Since when the accounts have failed. Null: their last answer was one. */
  failed: Moment | null;
  /** Since when nobody is connected. */
  empty: Moment;
  cancel(): void;
}

interface Moment { readonly day: number; readonly mono: number }

export type Rounds = ReturnType<typeof createRounds>;

/** An end of the whole room. The page never learns which. */
const OVER: readonly number[] = [ends.done, ends.failed, ends.refused, ends.over, ends.dismissed];

const isThere = (hold: Hold | null): boolean => typeof hold?.connection === 'number';

/** The accounts answer at once. Whatever is not one of their answers, a promise too, is a failure like an exception: nobody knows, and it is never a no. */
function known<T>(value: T, isAnswer: boolean): T {
  if (isAnswer) return value;
  void Promise.resolve(value).catch(() => {}); // a refusal of its own that nobody waits for would end the program
  throw new Error('The accounts do not answer');
}

export function createRounds({ accounts, rooms, games, sign, clock, mono = () => performance.now(), bytes }: RoundsInit) {
  const rounds = new Map<string, Round>(); // by room
  const seats = new Map<string, { readonly round: Round; readonly at: 0 | 1 }>(); // by session: one seat at most

  const whoIs = (request: IncomingMessage) => {
    const who = accounts.who(request);
    return known(who, who === undefined || (typeof who?.person === 'string' && typeof who.session === 'string'));
  };
  const agreementOf = (one: string, two: string) => {
    const agreement = accounts.agreement(one, two);
    return known(agreement, agreement === undefined || typeof agreement === 'string');
  };
  const isLive = (session: string) => {
    const live = accounts.isLive(session);
    return known(live, typeof live === 'boolean');
  };

  const nowOnBoth = (): Moment => ({ day: clock.now(), mono: mono() });
  /** The longer of the two: one clock can have stood still during a sleep, the other one can have gone back. */
  const since = ({ day, mono: from }: Moment) => Math.max(clock.now() - day, mono() - from);
  const isOld = (moment: Moment) => since(moment) > TIMES.fresh;

  /** All who have had this seat: its player's device now, and those from which it went away. */
  const holdsOf = (round: Round, seat: number): Hold[] => [round.holds[seat - 1], ...[...round.lost.values()].filter(({ at }) => at === seat - 1).map(({ hold }) => hold)].filter((hold) => !!hold);

  /** While the rooms ask for a ticket, they must hear of no end (their README): it is told in the next turn. */
  let isAsked = false;
  const tell = (act: () => void) => {
    if (isAsked) clock.after(0, act);
    else act();
  };

  /** The ordinary end, the same for both whatever the reason. Nothing brings the room back. */
  const end = (round: Round) => {
    if (!rounds.delete(round.room)) return;
    round.cancel();
    for (const hold of round.holds) if (hold) seats.delete(hold.session);
    tell(() => {
      rooms.endRoom(APP, round.room); // first: a connection that closes before it would tell the other player that this one is gone
      for (const link of [...round.inside]) link.close(ends.done, 'done');
    });
  };

  /**
   * Asks the accounts now. A no ends the round at once. An error is not a no: nothing passes, and they are asked again a second later, then every four seconds, until they answer or have
   * failed for a minute, which ends the round at the second. In between, whatever else comes reads a no, and asks nothing. `why`: only a change in the accounts asks all the same.
   */
  const check = (round: Round, why: 'now' | 'change' | 'again' = 'now'): boolean => {
    if (rounds.get(round.room) !== round || (round.failed && why === 'now')) return false;
    const start = nowOnBoth(); // the accounts can take their time
    if ([1, 2].some((seat) => holdsOf(round, seat).some(isThere))) round.empty = start; // a device that keeps the place of the next one of its player is there too
    if (since(round.empty) > TIMES.empty) { // whatever the accounts do
      end(round);
      return false;
    }
    let good: boolean | null = null;
    try {
      // A device without its seat first: it goes alone.
      for (const one of round.lost.values()) {
        if (one.isCut || isLive(one.hold.session)) continue;
        one.isCut = true;
        const { at, hold: { serial } } = one; // the next ticket of this device has another serial
        tell(() => rooms.endSeat(APP, round.room, at + 1, serial));
      }
      good = agreementOf(...round.pair) === round.agreement && round.holds.every((hold) => !hold || isLive(hold.session));
    } catch { /* null: nobody knows */ }
    if (good === false || (!good && round.failed && since(round.failed) >= TIMES.silent)) {
      end(round);
      return false;
    }
    if (!good && why === 'change' && round.failed) return false; // the next question is on its way
    const usual = good || round.failed ? TIMES.check : TIMES.retry;
    round.failed = good ? null : round.failed ?? start;
    if (good) round.good = start;
    // Earlier when the minute, or the ten minutes, end before that.
    const wait = Math.max(1, Math.min(usual, TIMES.empty + 1 - since(round.empty), round.failed ? TIMES.silent - since(round.failed) : Infinity));
    round.cancel();
    round.cancel = clock.after(wait, () => void check(round, good ? 'now' : 'again'));
    return good === true;
  };
  /** For a request, which can say more than yes and no: an error, when nobody knows, or when the answer has taken too long. The page then asks again, and never says that it is over. */
  const isRight = (round: Round): boolean => {
    if (check(round) && !isOld(round.good)) return true;
    if (rounds.has(round.room)) throw new Error('The accounts do not answer');
    return false;
  };
  /** For each message, in both directions: a process that was held does not pass what waited, and nothing passes from the first question without an answer until a good one. */
  const passes = (round: Round) => rounds.get(round.room) === round && !round.failed && (!isOld(round.good) || (check(round) && !isOld(round.good)));

  const seatOf = (request: IncomingMessage, room: string) => {
    const who = whoIs(request);
    const seat = who && seats.get(who.session);
    if (!seat || seat.round.room !== room || seat.round.pair[seat.at] !== who.person) return null;
    return { ...seat, hold: seat.round.holds[seat.at]! };
  };

  /** A device whose seat another one has asked for. It keeps the place, also after a cut, as long as the other one has never come in. */
  const waitingOf = (request: IncomingMessage, room: string) => {
    const who = whoIs(request);
    const round = rounds.get(room);
    const lost = who && round?.lost.get(who.session);
    if (!lost || round!.pair[lost.at] !== who!.person || round!.holds[lost.at]?.hasCome || !isLive(who!.session)) return null;
    return { round: round!, at: lost.at, hold: lost.hold };
  };

  /** The ticket of one connection. The page sends the name of a room, which gives no right. Undefined is a no, for good; an error is not: nobody knows, and the page asks
      again by itself. The rooms of cluster-mesh ask with these same words. */
  const ticketOf = (request: IncomingMessage, asked: string): string | undefined => {
    const seat = seatOf(request, asked) ?? waitingOf(request, asked);
    if (!seat) return undefined;
    const { round, hold, at } = seat;
    isAsked = true;
    try {
      if (!isRight(round)) return undefined;
    } finally {
      isAsked = false;
    }
    // Above every ticket of this seat that is over, or that the other device has had: the rooms would refuse this one for good.
    const cut = round.lost.get(hold.session);
    if (cut || [...round.lost.values()].some((one) => one.at === at && one.hold.serial > hold.serial)) hold.serial = ++round.serial;
    if (cut) cut.isCut = false;
    const from = clock.now();
    return sign({ v: 1, app: APP, game: round.game, room: round.room, seats: 2, seat: at + 1, serial: hold.serial, from, until: from + TIMES.ticket });
  };

  // What the rooms tell and ask, with the name of the room, the number of the seat, the serial of the ticket and the number of the connection: never a person. Nothing here waits, and the
  // same word twice changes nothing. The names are those of cluster-mesh.
  /** This seat goes to this connection. Whoever had it has it no more: the rooms do not say that they leave. */
  const take = (room: string, seat: number, serial: number, connection: number): void => {
    const round = rounds.get(room);
    const all = round ? holdsOf(round, seat) : [];
    const hold = all.find((one) => one.serial === serial);
    if (!hold) return;
    for (const one of all) one.connection = null;
    hold.connection = connection;
    hold.hasCome = true;
  };
  /** This connection had the seat, and has ended. A later one, of the same tablet or not, keeps it. */
  const leave = (room: string, seat: number, _serial: number, connection: number): void => {
    const round = rounds.get(room);
    const hold = round && holdsOf(round, seat).find((one) => one.connection === connection);
    if (!hold) return;
    hold.connection = null;
    round.empty = nowOnBoth();
  };
  /** The room is over, whatever the reason. */
  const close = (room: string): void => {
    const round = rounds.get(room);
    if (round) end(round);
  };
  /** Whether a message may be played or sent in this room now. A no can have ended the room in the same turn; if not, the device is cut, comes back by itself, and gets the whole round. */
  const mayPass = (app: string, room: string): boolean => {
    const round = app === APP ? rounds.get(room) : undefined;
    return round !== undefined && passes(round);
  };

  return {
    ticketOf, mayPass, presence: { take, leave, close },

    /** The player of this request wants to play with this friend. Null: no, whatever the reason. An error: nobody knows. */
    open(request: IncomingMessage, game: string, friend: string): { room: string; lasts: number } | null {
      const who = whoIs(request);
      if (!who || who.person === friend || !games.includes(game)) return null;
      const agreement = agreementOf(who.person, friend);
      if (!agreement) return null;
      const pair = [who.person, friend].sort() as [string, string];
      let round = [...rounds.values()].find((one) => one.game === game && one.pair.join() === pair.join());
      if (round && !isRight(round)) round = undefined;
      const before = seats.get(who.session);
      if (before && before.round !== round) end(before.round); // one seat for a session: its player has left the other one
      if (!round) {
        round = { game, room: base64url(bytes(16)), agreement, pair, holds: [null, null], inside: new Set(), lost: new Map(), serial: 0, good: nowOnBoth(), failed: null, empty: nowOnBoth(), cancel() {} };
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
        round.holds[at] = { session: who.session, serial: ++round.serial, connection: null };
        seats.set(who.session, { round, at });
      }
      return isRight(round) ? { room: round.room, lasts: TIMES.lasts } : null;
    },

    /** How long the page may go on without asking again. Null: it is over. An error: nobody knows. */
    renew(request: IncomingMessage, room: string): number | null {
      const seat = seatOf(request, room) ?? waitingOf(request, room);
      return seat && isRight(seat.round) ? TIMES.lasts : null;
    },

    /** The player has left: the round is over for both. */
    end(request: IncomingMessage, room: string): void {
      const seat = seatOf(request, room);
      if (seat) end(seat.round);
    },

    /** The friends who wait for this person now, and in which game. Nobody whose agreement is not known to hold at this moment. */
    calls(person: string): Record<string, string> {
      const waiting = [...rounds.values()].filter(({ pair, holds }) => pair.includes(person) && !isThere(holds[pair.indexOf(person)]) && isThere(holds[1 - pair.indexOf(person)])).filter(passes);
      return Object.fromEntries(waiting.map(({ game, pair }) => [pair[1 - pair.indexOf(person)], game]));
    },

    /** The accounts have written something. */
    changed: () => rounds.forEach((round) => void check(round, 'change')),

    /** One connection of a page, opened by this request. Every entry, also a return after a cut, asks the accounts before any seat. */
    attach(request: IncomingMessage, link: Link): Guest {
      let closed = false;
      let asked = false;
      let inner: Guest | null = null;
      let place: { readonly round: Round; readonly seat: number; readonly serial: number; connection: number | null } | null = null;

      const release = () => {
        closed = true;
        cancelSlow();
        place?.round.inside.delete(outer);
        if (place && place.connection !== null) leave(place.round.room, place.seat, place.serial, place.connection);
        inner?.ended();
      };
      /** As the rooms of cluster-mesh do it: a device that misses something is cut. It comes back by itself, and gets the whole round. */
      const mayGo = (): boolean => {
        if (closed || !place) return false;
        const may = passes(place.round);
        if (!may && rounds.get(place.round.room) === place.round) outer.close(ends.slow, 'held');
        else if (!may) outer.close(ends.done, 'done'); // it has ended, and the rooms are told in the next turn
        return may && !closed;
      };
      /** Whether it has left. */
      const pass = (data: Data): boolean => {
        if (!mayGo()) return false;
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
        const { round, hold, at } = seat;
        const own: NonNullable<typeof place> = place = { round, seat: at + 1, serial: hold.serial, connection: null };
        round.inside.add(outer);
        inner = rooms.attach({
          send(data) {
            // The first text: the room has given the seat. A return that it has refused has taken nothing.
            if (own.connection !== null || typeof data !== 'string') return void pass(data);
            const connection = connectionIn(data);
            if (connection !== null && pass(data) && !closed) {
              own.connection = connection;
              take(round.room, own.seat, own.serial, connection);
            } else outer.close(ends.slow, 'held'); // its place is not told, or the rooms have said something else: it comes back by itself
          },
          close(code, reason) {
            // The end of the room comes to the device that has the seat; when nobody has it any more, to one that is still on its way out.
            const last = holdsOf(round, own.seat).find(isThere);
            if (own.connection !== null && OVER.includes(code) && (last ? last.connection === own.connection : code !== ends.refused)) close(round.room);
            else outer.close(OVER.includes(code) ? ends.refused : code, OVER.includes(code) ? '' : reason);
          },
        });
        inner.message(JSON.stringify({ ...hello, ticket } satisfies Hello));
      };

      return {
        message(data: Data) {
          if (closed) return;
          if (asked) {
            if (inner && mayGo()) inner.message(data);
            return;
          }
          asked = true;
          cancelSlow();
          const hello = typeof data === 'string' && data.length <= HELLO ? readHello(data) : null;
          try {
            if (hello) enter(hello);
            else outer.close(ends.refused, '');
          } catch {
            outer.close(ends.slow, 'held'); // the accounts have failed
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

/** The number of the connection, in the first text of the rooms. Null: it is something else, which must not stop the program. */
function connectionIn(text: string): number | null {
  try {
    const { connection } = JSON.parse(text) as Partial<Place>;
    return typeof connection === 'number' ? connection : null;
  } catch {
    return null;
  }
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
