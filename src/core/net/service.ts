// A stand-in for the service of the rooms, for the tests and the trial page. It keeps the promises of the contract, and checks those of the app.
// It carries the messages of a game without reading them.
import { ends, type Hello, type Place, type Room, type RoomCode, type RoomPort, type Start, type Ticket } from './contract';
import { base64url, LARGEST, type Clock, type Data, type Guest, type Link } from './wire';

const LIMITS = {
  hello: 4096, messages: 60, bytes: 16_384, // the last two in one second
  slowMs: 5000, emptyMs: 600_000, idleMs: 3_600_000, wholeMs: 43_200_000,
};
const ROOM = 12; // characters at the start of `life`: the name of the room, before that of the device

export interface ServiceInit {
  codes: Readonly<Record<string, RoomCode>>;
  /** SHA-256 of their script. */
  rules: string;
  read(ticket: string): Ticket | null;
  /** Until when this ticket keeps its seat, in milliseconds of the clock. It is read again at that moment: it can have been put off. Without it: to the end of the room. */
  right?(ticket: string): number;
  clock: Clock;
  bytes(length: number): Uint8Array;
}

interface Seat { serial: number; connection: number; newest: number; device?: string; link?: Held }
type Held = Link & { release(): void };
interface OpenRoom {
  readonly ticket: Ticket;
  readonly start: Start;
  readonly life: string;
  readonly seats: Map<number, Seat>;
  rules: Room | null;
  /** What the rules send during a call. It leaves after the save. */
  readonly out: ([number | 'all', Uint8Array] | [number | undefined])[];
  saved?: Uint8Array;
  readonly cancel: { whole(): void; idle(): void; empty(): void };
}

/** What a test or the referee of the trial page may look at. */
export interface RoomView { readonly name: string; readonly life: string; readonly saved?: Uint8Array; readonly here: readonly number[] }

export interface Service {
  attach(link: Link): Guest;
  rooms(): RoomView[];
  /** Ends the connection of a seat for this reason, as the service would do. */
  endSeat(room: string, seat: number, code: number): void;
  /** The tickets of this seat up to this serial are over: the device that has it by one of them is cut and comes back by itself, with a later one or not at all. */
  endTickets(room: string, seat: number, serial: number): void;
  /** The right of this seat is over. Its device is refused; the other ones see the end of the room, as when a player leaves: nothing tells them apart. */
  withdraw(room: string, seat: number): void;
  /** The process of the rules stops: what it had not saved is lost, and commands too until `startRules`. The connections stay. */
  stopRules(): void;
  startRules(): void;
  /** The service itself starts again, and has forgotten every room. */
  forget(): void;
}

export function createService({ codes, rules, read, right = () => Infinity, clock, bytes }: ServiceInit): Service {
  const rooms = new Map<string, OpenRoom>();
  let running = true;
  let arrivals = 0;

  const linksOf = (room: OpenRoom) => [...room.seats].flatMap(([seat, { link }]) => (link ? [{ seat, link }] : []));

  const end = (room: OpenRoom, code: number, reason: string) => {
    if (rooms.get(room.ticket.room) !== room) return;
    rooms.delete(room.ticket.room);
    for (const cancel of Object.values(room.cancel)) cancel();
    for (const { link } of linksOf(room)) link.close(code, reason);
  };

  /** One call of the rules, then its save, then what it sends. Whatever they do wrong ends the room. */
  const call = (room: OpenRoom, run: (rules: Room) => unknown) => {
    if (!room.rules) return;
    try {
      const result = run(room.rules);
      if (typeof (result as PromiseLike<unknown> | undefined)?.then === 'function') throw new TypeError('A promise');
      const saved = room.rules.save();
      if (!(saved instanceof Uint8Array) || saved.length > LARGEST) throw new RangeError('Save');
      room.saved = saved.slice();
    } catch {
      end(room, ends.failed, 'failed');
      return;
    }
    for (const order of room.out.splice(0)) {
      const [to, message] = order;
      if (to === undefined) {
        end(room, ends.done, 'done');
        return;
      }
      for (const { seat, link } of linksOf(room)) {
        if (to !== 'all' && to !== seat) continue;
        if (message) {
          link.send(message);
        } else {
          link.close(ends.dismissed, 'dismissed');
          link.release();
        }
      }
    }
  };

  /** Gives the room to the rules: a new one, or the same one from its save. */
  const begin = (room: OpenRoom) => {
    if (!running) return;
    const { out } = room;
    out.length = 0;
    const port: RoomPort = {
      send(seat, message) {
        if (!(message instanceof Uint8Array) || message.length < 1 || message.length > LARGEST) throw new RangeError(`1 to ${LARGEST} bytes`);
        out.push([seat, message.slice()]);
      },
      close: (seat) => void out.push([seat]),
    };
    try {
      room.rules = codes[room.ticket.game].open(port, room.start, room.saved?.slice());
      if (room.rules.step) throw new TypeError('No step before delivery 4');
    } catch {
      end(room, ends.failed, 'failed');
      return;
    }
    for (const { seat } of linksOf(room)) call(room, (own) => own.present(seat, true));
  };

  const openRoom = (ticket: Ticket): OpenRoom => {
    const life = base64url(bytes(ROOM * 3 / 4));
    const seed = bytes(16);
    const over = (reason: string) => () => end(room, ends.over, reason);
    const room: OpenRoom = {
      ticket, life, seats: new Map(), rules: null, out: [],
      start: { seats: ticket.seats, seed, options: new Uint8Array() },
      cancel: { whole: clock.after(LIMITS.wholeMs, over('time')), idle: clock.after(LIMITS.idleMs, over('idle')), empty: () => {} },
    };
    rooms.set(ticket.room, room);
    begin(room);
    return room;
  };

  const withdraw = (room: OpenRoom, number: number) => {
    if (rooms.get(room.ticket.room) !== room) return;
    room.seats.get(number)?.link?.close(ends.refused, '');
    end(room, ends.done, 'done');
  };
  /** Also while the seat has no device. */
  const watchRight = (room: OpenRoom, number: number, ticket: string) => {
    const left = right(ticket) - clock.now();
    if (left <= 0) withdraw(room, number);
    else if (left < Infinity) clock.after(left, () => { if (rooms.get(room.ticket.room) === room) watchRight(room, number, ticket); });
  };

  const readHello = (text: string): Hello | null => {
    try {
      const hello = JSON.parse(text) as Hello;
      return typeof hello.ticket === 'string' && /^[\w-]{16}$/.test(hello.device) ? hello : null;
    } catch {
      return null;
    }
  };

  return {
    attach(link) {
      const arrived = arrivals++;
      let closed = false;
      let place: { room: OpenRoom; number: number; seat: Seat } | null = null;
      let asked = false;
      let second = -1;
      let messages = 0;
      let size = 0;

      const held: Held = {
        send: (data) => { if (!closed) link.send(data); },
        close(code, reason) {
          if (closed) return;
          closed = true;
          cancelSlow();
          link.close(code, reason);
        },
        /** The seat has nobody any more, unless another connection has it. */
        release() {
          if (!place || place.seat.link !== held) return;
          const { room, number, seat } = place;
          seat.link = undefined;
          if (rooms.get(room.ticket.room) !== room) return;
          if (linksOf(room).length === 0) {
            room.cancel.empty();
            room.cancel.empty = clock.after(LIMITS.emptyMs, () => end(room, ends.over, 'empty'));
          }
          call(room, (own) => own.present(number, false));
        },
      };
      const refuse = (code: number, reason: string) => {
        held.close(code, reason);
        held.release();
      };
      const cancelSlow = clock.after(LIMITS.slowMs, () => refuse(ends.slow, 'slow'));

      const enter = (text: string) => {
        const hello = readHello(text);
        const ticket = hello && read(hello.ticket);
        if (!hello || !ticket || !(ticket.game in codes)) return refuse(ends.refused, 'ticket');
        if (right(hello.ticket) <= clock.now()) return refuse(ends.refused, '');
        if (hello.rules !== rules) return refuse(ends.version, rules);
        const known = rooms.get(ticket.room);
        // Nobody opens a room by coming back to one that has ended.
        if (hello.life !== undefined && (!known || hello.life.slice(0, ROOM) !== known.life)) return refuse(ends.over, 'over');
        if (!known && ticket.until <= clock.now()) return refuse(ends.refused, 'late');
        const room = known ?? openRoom(ticket);
        if (rooms.get(ticket.room) !== room) return refuse(ends.failed, 'failed');
        const seat = room.seats.get(ticket.seat) ?? { serial: 0, connection: 0, newest: -1 };
        if (seat.serial === 0 && ticket.until <= clock.now()) return refuse(ends.refused, 'late');
        if (ticket.serial < seat.serial) return refuse(ends.refused, 'serial');
        // The seat belongs to the device on which its player asked for it last. An attempt that a device gave up can speak after its next one.
        const taken = seat.device !== undefined && seat.device !== hello.device && hello.take !== true;
        if (taken || arrived < seat.newest) return refuse(ends.replaced, 'replaced');
        const before = seat.link;
        Object.assign(seat, { serial: ticket.serial, connection: seat.connection + 1, newest: arrived, device: hello.device, link: held });
        room.seats.set(ticket.seat, seat);
        if (seat.connection === 1) watchRight(room, ticket.seat, hello.ticket);
        room.cancel.empty();
        place = { room, number: ticket.seat, seat };
        before?.close(ends.replaced, 'replaced');
        const answer: Place = { seat: ticket.seat, life: room.life + hello.device, connection: seat.connection };
        held.send(JSON.stringify(answer));
        call(room, (own) => own.present(ticket.seat, true));
      };

      return {
        message(data: Data) {
          if (closed) return;
          const now = Math.floor(clock.now() / 1000);
          if (now !== second) [second, messages, size] = [now, 0, 0];
          messages++;
          size += data.length;
          if (messages > LIMITS.messages || size > LIMITS.bytes) return refuse(ends.limit, 'limit');
          if (!asked) {
            asked = true;
            cancelSlow();
            if (typeof data !== 'string' || data.length > LIMITS.hello) return refuse(ends.refused, 'ticket');
            enter(data);
          } else if (typeof data === 'string') {
            held.send(data === '?' ? '!' : 'unknown'); // text belongs to the service
          } else if (place && data.length > 0) {
            const { room, number } = place;
            room.cancel.idle();
            room.cancel.idle = clock.after(LIMITS.idleMs, () => end(room, ends.over, 'idle'));
            call(room, (own) => own.receive(number, data.slice()));
          }
        },
        ended() {
          closed = true;
          cancelSlow();
          held.release();
        },
      };
    },
    rooms: () => [...rooms.values()].map((room) => ({ name: room.ticket.room, life: room.life, saved: room.saved, here: linksOf(room).map(({ seat }) => seat).sort() })),
    endSeat(name, number, code) {
      const link = rooms.get(name)?.seats.get(number)?.link;
      link?.close(code, 'asked for');
      link?.release();
    },
    endTickets(name, number, serial) {
      const seat = rooms.get(name)?.seats.get(number);
      if (!seat || seat.serial > serial) return; // nobody has had it yet, or a later ticket has it
      seat.serial = serial + 1;
      const { link } = seat;
      link?.close(ends.slow, 'serial');
      link?.release();
    },
    withdraw(name, number) {
      const room = rooms.get(name);
      if (room) withdraw(room, number);
    },
    stopRules() {
      running = false;
      for (const room of rooms.values()) room.rules = null;
    },
    startRules() {
      if (running) return;
      running = true;
      for (const room of [...rooms.values()]) begin(room);
    },
    forget() {
      for (const room of [...rooms.values()]) end(room, ends.moved, 'moved');
    },
  };
}
