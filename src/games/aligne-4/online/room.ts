// The referee of Aligne 4. It runs in the process of the service, in a script of its own: the language only, no clock, no chance, nothing later.
import type { RoomCode } from '../../../core/net/contract';
import { newRound, opponent, play, roundOf, type Player, type Refusal } from '../rules';
import { bit, isPlayer, readCommand, SEATS, writeTable, type Table } from './messages';

const BOTH = 3;

/** The seat is the player of the rules: 1 always has the Ronds, 2 the Croix. */
export const room: RoomCode = {
  open(port, start, saved) {
    if (start.seats !== 2) throw new Error('Two seats');
    let number = 0;
    let first: Player = start.seed[0] & 1 ? 2 : 1;
    let round = newRound(first);
    // One bit for each seat.
    let here = 0;
    let left = 0;
    let again = 0;
    let known = 0; // this seat has said that its screen shows the end

    if (saved) {
      const [version, savedNumber, savedFirst, savedLeft, savedAgain, savedKnown] = saved;
      const savedRound = isPlayer(savedFirst) && roundOf(savedFirst, saved.subarray(6));
      if (version !== 1 || !savedRound) throw new Error('Unknown save');
      [number, first, left, again, known, round] = [savedNumber, savedFirst, savedLeft, savedAgain, savedKnown, savedRound];
    }

    const tell = (seat: Player, refusal: Refusal | null = null) => {
      const table: Table = { seat, number, first, here, left, again, refusal, round };
      port.send(seat, writeTable(table));
    };
    const tellAll = () => {
      for (const seat of SEATS) if (here & bit(seat)) tell(seat);
    };
    /**
     * Nobody needs the room any more: each seat has left, or knows the end and is cut. A seat that nobody has taken yet still counts: its player
     * then learns that the other one has left. The service ends a room where nobody is.
     */
    const closeIfDone = () => {
      if (SEATS.every((seat) => left & bit(seat) || (round.end && known & bit(seat) && !(here & bit(seat))))) port.close();
    };

    return {
      present(seat, isHere) {
        if (!isPlayer(seat)) return;
        const before = here + 4 * left;
        if (isHere) {
          here |= bit(seat);
          left &= ~bit(seat);
        } else {
          here &= ~bit(seat);
        }
        if (here + 4 * left !== before) tellAll();
        else if (isHere) tell(seat);
        closeIfDone();
      },

      receive(seat, message) {
        const command = readCommand(message);
        if (!command || !isPlayer(seat)) return;
        if (command.round !== number) {
          tell(seat);
          return;
        }
        const count = round.moves.length;
        switch (command.type) {
          case 'here':
            if (round.end && command.count === count) known |= bit(seat);
            return;
          case 'play': {
            const { column } = command;
            // The device repeats a move until a table shows it.
            if (command.count === count - 1 && round.moves[count - 1] === column && opponent(round.turn) === seat) return;
            const next = command.count === count ? play(round, seat, column) : null;
            if (next === null || typeof next === 'string') {
              tell(seat, next);
              return;
            }
            round = next;
            tellAll();
            return;
          }
          case 'again':
            if (!round.end) {
              tell(seat);
              return;
            }
            again |= bit(seat);
            if (again === BOTH) {
              number = (number + 1) & 255;
              first = opponent(first);
              round = newRound(first);
              again = 0;
              known = 0;
            }
            tellAll();
            return;
          case 'leave':
            left |= bit(seat);
            tellAll();
            closeIfDone();
        }
      },

      save: () => Uint8Array.of(1, number, first, left, again, known, ...round.moves),
    };
  },
};
