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
    let again = 0;
    let known = 0; // this seat has said that its screen shows the end

    if (saved) {
      const [version, savedNumber, savedFirst, savedAgain, savedKnown] = saved;
      const savedRound = isPlayer(savedFirst) && roundOf(savedFirst, saved.subarray(5));
      if (version !== 1 || !savedRound) throw new Error('Unknown save');
      [number, first, again, known, round] = [savedNumber, savedFirst, savedAgain, savedKnown, savedRound];
    }

    const tell = (seat: Player, refusal: Refusal | null = null) => {
      const table: Table = { seat, number, first, here, again, refusal, round };
      port.send(seat, writeTable(table));
    };
    const tellAll = () => {
      for (const seat of SEATS) if (here & bit(seat)) tell(seat);
    };
    /** Nobody needs the room any more: each seat knows the end and is cut. The service ends a room where nobody is. */
    const closeIfDone = () => {
      if (round.end && known === BOTH && here === 0) port.close();
    };

    return {
      present(seat, isHere) {
        if (!isPlayer(seat)) return;
        const before = here;
        if (isHere) here |= bit(seat);
        else here &= ~bit(seat);
        if (here !== before) tellAll();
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
            // The round is over for both, in the same way as when the service ends it: nobody can tell why.
            port.close();
        }
      },

      save: () => Uint8Array.of(1, number, first, again, known, ...round.moves),
    };
  },
};
