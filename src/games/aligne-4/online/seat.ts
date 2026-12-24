// The device of a player in a round on two devices: what it knows of the room, the move that the room has not confirmed yet, and what it says again
// after a cut. It draws nothing and has no clock.
import { batch, computed, signal, type ReadonlySignal } from '@preact/signals';
import { closingOf, type Closing } from '../../../core/net/closing';
import type { Connection, State } from '../../../core/net/contract';
import { play, type Refusal, type Round } from '../rules';
import { bit, readTable, writeCommand, type Command, type Table } from './messages';

export interface SeatInit {
  /** Opens the seat that this player has just asked for. Who gives it alone knows by what right: src/duo/players.ts. */
  connect(life?: string): Connection;
}

export interface Seat {
  readonly state: ReadonlySignal<State>;
  /** Why it is `closed`. Null when this device has left. */
  readonly closing: ReadonlySignal<Closing | null>;
  /** The last state of the room, kept when the connection is lost. */
  readonly table: ReadonlySignal<Table | null>;
  /** What the screen should show: the table, with the move that waits for its answer. */
  readonly round: ReadonlySignal<Round | null>;
  /** Grows by one for each round. 0 before the first. */
  readonly rounds: ReadonlySignal<number>;
  /** Grows by one each time that the room takes a move back. */
  readonly takenBack: ReadonlySignal<number>;
  /** Plays at once, even while the connection is lost. */
  play(column: number): Refusal | null;
  /** The screen shows this many moves of the present round. */
  shown(count: number): void;
  /** Another round in this room, once its end is known. */
  again(): void;
  /** Takes the seat back from another device. */
  here(): void;
  /** The page is visible again, or the network is back. */
  retry(): void;
  /** For the player, at once, and it ends the round for both. The connection stays until the room knows it, or until `close`. */
  leave(): void;
  /** The page goes, its player does not leave. */
  close(): void;
}

export function createSeat({ connect }: SeatInit): Seat {
  const state = signal<State>('opening');
  const closing = signal<Closing | null>(null);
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

  let life: string | undefined; // the name of the room, from the first connection: another room never takes its place unseen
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

  const enter = () => {
    const own = connect(life);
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
      batch(() => {
        if (next === 'open' && own.place) ({ life } = own.place);
        if (next === 'closed') {
          closing.value = closingOf(end?.code ?? 0);
          wants = false;
        }
        state.value = next;
      });
    });
    own.receive((message) => {
      const next = own === connection ? readTable(message) : null;
      if (!next) return;
      if (!leaving) return read(next);
      // The room is still there: what was said was lost, with a connection or when the rules started again.
      ready = true;
      say({ type: 'leave', round: next.number });
    });
  };

  enter();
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
      if (!table.value?.round.end || state.value === 'closed') return;
      wants = true;
      say({ type: 'again', round: table.value.number });
    },
    here() {
      if (closing.value === 'replaced') enter();
    },
    retry() {
      if (leaving || state.value !== 'closed') connection?.retry();
    },
    leave() {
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
