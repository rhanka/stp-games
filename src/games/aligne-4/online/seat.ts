// The device of a player in a round on two devices: what it knows of the room, the move that the room has not confirmed yet, and what it says again
// after a cut. It draws nothing and has no clock.
import { batch, computed, signal, type ReadonlySignal } from '@preact/signals';
import { closingOf, type Closing } from '../../../core/net/closing';
import type { Connection, State } from '../../../core/net/contract';
import { play, type Refusal, type Round } from '../rules';
import { bit, readTable, writeCommand, type Command, type Table } from './messages';

/** What the browser keeps beside the ticket: src/shell/room/link.ts. */
export interface SeatMemory {
  /** The same for all the tabs of the device: another one may have changed it. */
  life(): string | undefined;
  keepLife(life: string): void;
  /** This room has gone. */
  dropLife(life: string): void;
  /** Another tab or another device has the seat. */
  keepReplaced(): void;
  /** The ticket has no use any more on this device: refused, or its player has left. */
  forget(): void;
}

export interface SeatInit {
  /** Gives the ticket and the rules of this app to the `Connect` of the service. `take`: the player has just asked for this seat. */
  connect(options: { readonly life?: string; readonly take: boolean }): Connection;
  /** The player has just opened the link. */
  take: boolean;
  /** This tab had lost the seat when its page was loaded again: it waits for `here`. */
  replaced?: boolean;
  memory: SeatMemory;
}

export interface Seat {
  readonly state: ReadonlySignal<State>;
  /** Why it is `closed`. Null when this device has left. */
  readonly closing: ReadonlySignal<Closing | null>;
  /** The last state of the room, kept when the connection is lost. */
  readonly table: ReadonlySignal<Table | null>;
  /** What the screen should show: the table, with the move that waits for its answer. */
  readonly round: ReadonlySignal<Round | null>;
  /** Grows by one for each round, in this room or in another one. 0 before the first. */
  readonly rounds: ReadonlySignal<number>;
  /** Grows by one each time that the room takes a move back. */
  readonly takenBack: ReadonlySignal<number>;
  /** Plays at once, even while the connection is lost. */
  play(column: number): Refusal | null;
  /** The screen shows this many moves of the present round. */
  shown(count: number): void;
  /** Another round: in this room, or in another one with the same ticket when this one has gone. */
  again(): void;
  /** Another room with the same ticket. */
  fresh(): void;
  /** Takes the seat back from another device. */
  here(): void;
  /** Comes back after an update. */
  update(): void;
  /** The page is visible again, or the network is back. */
  retry(): void;
  /** For the player, at once. The connection stays until the room knows it, or until `close`. */
  leave(): void;
  /** The page goes, its player does not leave. */
  close(): void;
}

export function createSeat({ connect, take, replaced = false, memory }: SeatInit): Seat {
  const state = signal<State>(replaced ? 'closed' : 'opening');
  const closing = signal<Closing | null>(replaced ? 'replaced' : null);
  const table = signal<Table | null>(null);
  const pending = signal<{ readonly count: number; readonly column: number } | null>(null);
  const rounds = signal(0);
  const takenBack = signal(0);
  const round = computed(() => {
    if (!table.value) return null;
    const { seat, round: known } = table.value;
    const next = pending.value ? play(known, seat, pending.value.column) : known;
    return typeof next === 'string' ? known : next;
  });

  let life: string | undefined; // of the last connection
  let connection: Connection | null = null;
  let ready = false; // the room has spoken on this connection: nothing is said before
  let wants = false; // another round
  let leaving = false; // the player has left, and the room may not know it yet
  let onScreen = -1;
  let said = false; // that the screen shows all the moves

  const say = (command: Command) => {
    if (ready) connection?.send(writeCommand(command));
  };
  const sayShown = () => {
    const { value } = table;
    if (!ready || said || !value || onScreen !== value.round.moves.length) return;
    said = true;
    say({ type: 'here', round: value.number, count: onScreen });
  };

  /** The room shows who has left. Until then, what was said may be lost, with a connection or when the rules start again. */
  const readLeaving = ({ left, seat, number }: Table) => {
    ready = true;
    if (left & bit(seat)) connection?.close();
    else say({ type: 'leave', round: number });
  };

  const read = (next: Table) => batch(() => {
    const before = table.value;
    table.value = next;
    ready = true;
    said &&= before?.round.moves.length === next.round.moves.length;
    if (before?.number !== next.number) {
      pending.value = null;
      wants = false;
      onScreen = -1;
      said = false;
      rounds.value++;
    }
    const waiting = pending.value;
    const { moves } = next.round;
    if (waiting) {
      if (moves.length === waiting.count && !next.refusal) {
        say({ type: 'play', round: next.number, ...waiting }); // lost with a connection
      } else {
        pending.value = null;
        if (moves[waiting.count] !== waiting.column) takenBack.value++;
      }
    }
    if (wants && !(next.again & bit(next.seat))) say({ type: 'again', round: next.number });
    sayShown();
  });

  /** `fromLink`: the player opens the link, perhaps that of a room which has ended, for another round. */
  const enter = (taking: boolean, fromLink = false) => {
    connection?.close();
    life = memory.life();
    const own = connect({ ...(life !== undefined && { life }), take: taking });
    connection = own;
    ready = false;
    leaving = false;
    batch(() => {
      state.value = 'opening';
      closing.value = null;
    });
    own.onState((next, end) => {
      if (own !== connection) return;
      ready = false;
      said = false;
      if (leaving) return;
      const why = next === 'closed' ? closingOf(end?.code ?? 0) : null;
      if (why === 'over' && life !== undefined) {
        const known = own.place !== undefined;
        memory.dropLife(life);
        if (fromLink && !known) {
          enter(false); // not `take` again: the player may have opened the link long ago
          return;
        }
      }
      batch(() => {
        if (next === 'open' && own.place) {
          ({ life } = own.place);
          memory.keepLife(life);
        }
        if (next === 'closed') {
          closing.value = why;
          wants = false;
          if (why === 'replaced') memory.keepReplaced();
          if (why === 'refused') memory.forget();
        }
        state.value = next;
      });
    });
    own.receive((message) => {
      const next = own === connection ? readTable(message) : null;
      if (next) (leaving ? readLeaving : read)(next);
    });
  };

  const fresh = () => batch(() => {
    if (state.peek() !== 'closed') return;
    if (life !== undefined) memory.dropLife(life);
    table.value = null;
    pending.value = null;
    enter(false);
  });

  if (!replaced) enter(take, take);
  return {
    state, closing, table, round, rounds, takenBack,
    play(column) {
      const { value } = table;
      if (!value || pending.value || state.value === 'closed') return 'turn';
      const next = play(value.round, value.seat, column);
      if (typeof next === 'string') return next;
      const { length: count } = value.round.moves;
      pending.value = { count, column };
      say({ type: 'play', round: value.number, count, column });
      return null;
    },
    shown(count) {
      onScreen = count;
      sayShown();
    },
    again() {
      if (closing.value === 'over') {
        fresh();
        return;
      }
      if (!table.value?.round.end || state.value === 'closed') return;
      wants = true;
      say({ type: 'again', round: table.value.number });
    },
    fresh,
    here() {
      if (closing.value === 'replaced') enter(true);
    },
    update() {
      if (closing.value === 'version') enter(false);
    },
    retry() {
      if (leaving || state.value !== 'closed') connection?.retry();
    },
    leave() {
      if (closing.value === 'replaced') return; // another tab of this device may play with the same ticket
      memory.forget();
      if (state.value === 'closed') return;
      if (table.value) {
        say({ type: 'leave', round: table.value.number });
        leaving = true;
      } else {
        connection?.close();
      }
      state.value = 'closed';
    },
    close: () => connection?.close(),
  };
}
