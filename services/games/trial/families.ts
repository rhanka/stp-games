/** Two families of made-up people, the service of the games and its rooms, on a clock of their own: no test waits. */
import type { IncomingMessage } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createConnect } from '../../../src/core/net/connection';
import { createService } from '../../../src/core/net/service';
import { createSimulator, RULES } from '../../../src/core/net/simulator';
import { BROKEN, type Data, type Guest, type Link, type OpenWire } from '../../../src/core/net/wire';
import { room } from '../../../src/games/aligne-4/online/room';
import { createSeat, type Seat } from '../../../src/games/aligne-4/online/seat';
import type { Accounts } from '../accounts';
import { simulatedRooms } from '../rooms';
import { createRounds } from '../rounds';
import { createSigner } from '../tickets';
import { createPeople } from './people';

export const GAME = 'aligne-4';
export const requestOf = (cookie: string) => ({ headers: { cookie } }) as IncomingMessage;

/** What a device hears: the state of its connection, and the bytes of the room. */
export type Heard = (string | readonly number[])[];

/** `told`: the accounts tell the service of each write. Without it, the check alone finds them. `late`: the rooms answer after this time, not in the same turn. */
export function createFamilies({ told = false, late = 0 } = {}) {
  const { clock, run: turn, random } = createSimulator({ codes: {} });
  const bytes = (length: number) => Uint8Array.from({ length }, () => Math.floor(random() * 256));
  let tell = () => {};
  const people = createPeople(new DatabaseSync(':memory:'), () => { if (told) tell(); });
  const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
  const [lea, noe] = [people.addPerson('child', [0, 0], ann), people.addPerson('child', [1, 1], bob)];
  const answer = (adult: string, yes: boolean) => people.asked(adult).forEach(({ request, child }) => people.say(adult, request, child.id, yes));
  /** One request, and a yes from each adult. */
  const agree = (one = lea, two = noe) => {
    people.ask(one, two);
    for (const adult of [ann, bob]) answer(adult, true);
  };
  /** How many of the next questions fail. */
  const errors = { left: 0 };
  const orFail = <T>(give: () => T): T => {
    if (errors.left-- > 0) throw new Error('The accounts have failed');
    return give();
  };
  /** The base that answers: a test can put another one in its place. */
  const now: { people: Accounts } = { people };
  const accounts: Accounts = { router: people.router, who: (request) => now.people.who(request), agreement: (one, two) => orFail(() => now.people.agreement(one, two)), isLive: (session) => now.people.isLive(session) };
  const signer = createSigner();
  const tickets: string[] = [];
  const service = createService({ codes: { [GAME]: room }, rules: RULES, read: signer.read, clock, bytes });
  const { attach, ...others } = simulatedRooms(service);
  const slow = (link: Link): Guest => attach({ send: (data) => void clock.after(late, () => link.send(data)), close: (code, reason) => void clock.after(late, () => link.close(code, reason)) });
  const rounds = createRounds({
    accounts, rooms: { ...others, attach: late > 0 ? slow : attach }, games: [GAME], clock, mono: clock.now, bytes,
    sign: (ticket) => {
      tickets.push(signer.sign(ticket));
      return tickets.at(-1)!;
    },
  });
  tell = rounds.changed;
  const run = async (ms: number) => {
    for (let left = ms; left > 0; left -= 50) {
      turn(Math.min(left, 50));
      for (let i = 0; i < 10; i++) await Promise.resolve();
    }
  };

  /** A page of this device. `name` is the room that it names; its cookie goes with it, as in a browser. */
  const page = (cookie: string, name: string, { take = true } = {}) => {
    const heard: Heard = [];
    const cuts = new Set<() => void>();
    const open: OpenWire = (events) => {
      let over = false;
      const later = (arrive: () => void) => void clock.after(20, () => { if (!over) arrive(); });
      const stop = (code: number, reason: string) => {
        over = true;
        cuts.delete(cut);
        events.ended(code, reason);
      };
      const guest: Guest = rounds.attach(requestOf(cookie), { send: (data) => later(() => events.message(data)), close: (code, reason) => later(() => stop(code, reason)) });
      const cut = () => {
        guest.ended();
        stop(BROKEN, '');
      };
      cuts.add(cut);
      later(events.opened);
      return {
        send: (data: Data) => later(() => guest.message(data)),
        close() {
          over = true;
          cuts.delete(cut);
          guest.ended();
        },
      };
    };
    const connect = createConnect({ clock, open, random, bytes });
    const seat: Seat = createSeat({
      connect: (life) => {
        const connection = connect(name, { rules: RULES, take, ...(life !== undefined && { life }) });
        connection.receive((message) => heard.push([...message]));
        connection.onState((state, end) => heard.push(end ? `${state} ${end.code} ${end.reason}` : state));
        return connection;
      },
    });
    return { seat, heard, cut: () => [...cuts].forEach((cut) => cut()) };
  };
  const ask = (cookie: string, friend: string) => rounds.open(requestOf(cookie), GAME, friend)?.room ?? null;

  /** Both play. */
  const start = async () => {
    agree();
    const cookies = [people.open(lea), people.open(noe)] as const;
    const names = [ask(cookies[0], noe)!, ask(cookies[1], lea)!] as const;
    const pages = [page(cookies[0], names[0]), page(cookies[1], names[1])] as const;
    await run(500);
    return { cookies, room: names[0], names, pages };
  };
  return { people, now, rounds, service, tickets, clock, errors, run, page, ask, start, agree, answer, ann, bob, lea, noe };
}
